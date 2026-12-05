import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { git } from "../git.ts";
import { inFlight } from "../queue/next.ts";
import type { Config } from "../repo.ts";
import { sharedFiles } from "../tasks/overlap.ts";
import { parseTasks } from "../tasks/parse.ts";
import { KNOWLEDGE_GROUP } from "../tasks/rules.ts";
import { changeRows, readyOrder } from "../tasks/states.ts";

export interface ActiveChange {
  name: string;
  capabilities: string[];
  /** Owned globs of every group except "Knowledge"; undefined without `tasks.md`. */
  files: string[] | undefined;
}

export interface Conflict {
  first: string;
  second: string;
  reason: string;
}

const CHANGES = "openspec/changes";
const dirs = (path: string) =>
  existsSync(path)
    ? readdirSync(path)
        .filter((d) => !d.startsWith(".") && statSync(join(path, d)).isDirectory())
        .sort()
    : [];

/** The active changes with the capabilities their delta specs touch and the files their groups own. */
export function activeChanges(root: string): ActiveChange[] {
  return dirs(join(root, CHANGES))
    .filter((d) => d !== "archive")
    .map((name) => {
      const tasks = join(root, CHANGES, name, "tasks.md");
      const files = existsSync(tasks)
        ? parseTasks(readFileSync(tasks, "utf8"))
            .groups.filter((g) => g.name !== KNOWLEDGE_GROUP)
            .flatMap((g) => g.meta?.files ?? [])
        : undefined;
      return { name, capabilities: dirs(join(root, CHANGES, name, "specs")), files };
    });
}

/** Why two changes must not run at the same time, or undefined when they may. */
function conflictOf(a: ActiveChange, b: ActiveChange, repoFiles: () => string[]): string | undefined {
  const shared = a.capabilities.find((c) => b.capabilities.includes(c));
  if (shared) return `both change capability ${shared}`;
  if (a.files === undefined || b.files === undefined)
    return `${a.files === undefined ? a.name : b.name} has no tasks.md yet`;
  const files = sharedFiles(a.files, b.files, repoFiles);
  return files ? `both own ${files}` : undefined;
}

/** `git ls-files`, read once on first use. */
function lazyRepoFiles(root: string): () => string[] {
  let files: string[] | undefined;
  return () => {
    files ??= git(root, ["ls-files"]).split("\n").filter(Boolean);
    return files;
  };
}

/** Conflicting pairs among `changes`, and batches in their order, each at most `size` (at least 1) long. */
function batchChanges(
  changes: ActiveChange[],
  size: number,
  repoFiles: () => string[],
): { conflicts: Conflict[]; batches: string[][] } {
  const conflicts: Conflict[] = [];
  for (let i = 0; i < changes.length; i++)
    for (let j = i + 1; j < changes.length; j++) {
      const reason = conflictOf(changes[i] as ActiveChange, changes[j] as ActiveChange, repoFiles);
      if (reason)
        conflicts.push({
          first: (changes[i] as ActiveChange).name,
          second: (changes[j] as ActiveChange).name,
          reason,
        });
    }
  const clash = (a: string, b: string) =>
    conflicts.some((c) => (c.first === a && c.second === b) || (c.first === b && c.second === a));
  const batches: string[][] = [];
  for (const { name } of changes) {
    const batch = batches.find(
      (b) => b.length < Math.max(1, size) && b.every((other) => !clash(name, other)),
    );
    if (batch) batch.push(name);
    else batches.push([name]);
  }
  return { conflicts, batches };
}

/** Conflicting pairs, and batches of changes that may run in parallel, each at most `size` (at least 1) long. */
export function planBatches(root: string, size: number): { conflicts: Conflict[]; batches: string[][] } {
  return batchChanges(activeChanges(root), size, lazyRepoFiles(root));
}

export interface Skipped {
  change: string;
  reason: string;
}

/**
 * The plan of `status --ready`'s changes, in ready order, leaving out each change that waits for an active
 * dependency, is in flight (`inFlight` of `flightRoot`) or conflicts with one in flight, with the reason.
 */
export function planReady(
  config: Config,
  cwd: string,
  size: number,
  flightRoot: string,
): { conflicts: Conflict[]; batches: string[][]; skipped: Skipped[] } {
  const all = activeChanges(config.root);
  const repoFiles = lazyRepoFiles(config.root);
  const held = new Map(all.map((c) => [c.name, inFlight(flightRoot, c.name)]));
  const running = all.filter((c) => held.get(c.name) !== undefined);
  const byName = new Map(all.map((c) => [c.name, c]));
  const picked: ActiveChange[] = [];
  const skipped: Skipped[] = [];
  for (const { change, dependsOn } of readyOrder(config, changeRows(config, cwd))) {
    const entry = byName.get(change) as ActiveChange;
    const flight = held.get(change);
    const clash = running
      .filter((other) => other.name !== change)
      .map((other) => ({ other, reason: conflictOf(entry, other, repoFiles) }))
      .find((c) => c.reason !== undefined);
    if (dependsOn.length > 0) skipped.push({ change, reason: `waits for ${dependsOn.join(", ")}` });
    else if (flight) skipped.push({ change, reason: `has ${flight}` });
    else if (clash) skipped.push({ change, reason: `conflicts with ${clash.other.name}: ${clash.reason}` });
    else picked.push(entry);
  }
  return { ...batchChanges(picked, size, repoFiles), skipped };
}
