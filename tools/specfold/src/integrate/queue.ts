// The merge queue's candidates, order and states, read from branches. see knowledge: /capabilities/specfold-parallel.md
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse } from "yaml";
import { EnvError } from "../errors.ts";
import { plural } from "../findings.ts";
import { git, gitSucceeds } from "../git.ts";
import { openQuestions } from "../questions/files.ts";
import type { Config } from "../repo.ts";
import { parseTasks } from "../tasks/parse.ts";
import { progressOf } from "../tasks/progress.ts";

export type QueueState = "ready" | "integrated" | "waits" | "blocked";

export interface QueueEntry {
  change: string;
  branch: string;
  state: QueueState;
  reason: string;
  /** The declared `x-depends-on`, in declared order. */
  depends_on: string[];
  /** Author date of the commit that last changed the active `tasks.md`; null when none is found. */
  finished_at: string | null;
}

const PREFIX = "feat/";
const CHANGES = "openspec/changes";

/** The ref integrate compares with: `origin/HEAD`, else `origin/main`. */
export function integrationBase(root: string): string {
  for (const ref of ["origin/HEAD", "origin/main"])
    if (gitSucceeds(root, ["rev-parse", "--verify", "--quiet", `refs/remotes/${ref}^{commit}`])) return ref;
  throw new EnvError("neither origin/HEAD nor origin/main exists; fetch the remote or set origin/HEAD");
}

/** File content at `ref:path`, undefined when it is missing. */
function show(root: string, ref: string, path: string): string | undefined {
  try {
    return execFileSync("git", ["show", `${ref}:${path}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return undefined;
  }
}

/** Entry names directly inside `ref:dir`; none when the folder is missing. */
function listDir(root: string, ref: string, dir: string): string[] {
  try {
    return execFileSync("git", ["ls-tree", "--name-only", `${ref}:${dir}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\n")
      .filter(Boolean);
  } catch {
    return [];
  }
}

const archiveName = (change: string) =>
  new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${change.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

/** The change's archive folder name on `ref`, one `git ls-tree` call. */
const archiveFolder = (root: string, ref: string, change: string): string | undefined =>
  listDir(root, ref, `${CHANGES}/archive`).find((n) => archiveName(change).test(n));

interface Candidate {
  change: string;
  branch: string;
  /** The folder of the change on the branch: active, else archive. */
  folder: string;
  archived: boolean;
  finishedAt: string | null;
  dependsOn: string[];
}

function declaredDependencies(root: string, branch: string, folder: string): string[] {
  const text = show(root, branch, `${folder}/.openspec.yaml`);
  if (text === undefined) return [];
  try {
    const value = (parse(text) as Record<string, unknown> | null)?.["x-depends-on"];
    return Array.isArray(value) && value.every((v) => typeof v === "string") ? (value as string[]) : [];
  } catch {
    return [];
  }
}

/** The candidate for a `feat/<change>` branch, or undefined when it is unfinished or merged into `base`. */
function candidateOf(root: string, base: string, branch: string): Candidate | undefined {
  const change = branch.slice(PREFIX.length);
  const activeTasks = show(root, branch, `${CHANGES}/${change}/tasks.md`);
  let folder = `${CHANGES}/${change}`;
  let archived = false;
  if (activeTasks !== undefined) {
    const progress = progressOf(parseTasks(activeTasks));
    if (progress.total === 0 || progress.done < progress.total) return undefined;
  } else {
    const name = archiveFolder(root, branch, change);
    if (name === undefined) return undefined;
    folder = `${CHANGES}/archive/${name}`;
    archived = true;
  }
  const unmerged = git(root, ["cherry", base, branch])
    .split("\n")
    .some((l) => l.startsWith("+"));
  if (!unmerged || archiveFolder(root, base, change) !== undefined) return undefined;
  const date = git(root, [
    "log",
    "-1",
    "--diff-filter=AM",
    "--format=%aI",
    branch,
    "--",
    `${CHANGES}/${change}/tasks.md`,
  ]).trim();
  return {
    change,
    branch,
    folder,
    archived,
    finishedAt: date === "" ? null : date,
    dependsOn: declaredDependencies(root, branch, folder),
  };
}

/** The reason open questions block the candidate, from `questions.md` on its branch; undefined when none do. */
function questionBlock(root: string, c: Candidate): string | undefined {
  const text = show(root, c.branch, `${c.folder}/questions.md`);
  if (text === undefined) return undefined;
  const temp = mkdtempSync(join(tmpdir(), "specfold-questions-"));
  try {
    const path = join(temp, "openspec", "changes", c.change, "questions.md");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    const questions = openQuestions({ root: temp } as Config, c.change);
    if (questions.problems.length > 0) return "blocked: malformed questions.md";
    if (questions.open.length > 0) return `blocked: ${plural(questions.open.length, "open question")}`;
    return undefined;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

const time = (c: Candidate) => (c.finishedAt === null ? 0 : Date.parse(c.finishedAt));
const byFinish = (a: Candidate, b: Candidate) =>
  time(a) - time(b) || (a.change < b.change ? -1 : a.change > b.change ? 1 : 0);

/** The cycle through `start` among candidates as `a -> b -> a`, from its smallest name; undefined when none. */
function cycleThrough(start: string, deps: Map<string, string[]>): string | undefined {
  const walk = (name: string, path: string[]): string[] | undefined => {
    for (const dep of [...(deps.get(name) ?? [])].sort()) {
      if (dep === start) return path;
      if (!deps.has(dep) || path.includes(dep)) continue;
      const found = walk(dep, [...path, dep]);
      if (found) return found;
    }
    return undefined;
  };
  const ring = walk(start, [start]);
  if (!ring) return undefined;
  const first = ring.indexOf([...ring].sort()[0] as string);
  const rotated = [...ring.slice(first), ...ring.slice(0, first)];
  return [...rotated, rotated[0]].join(" -> ");
}

/** Candidates in queue order: dependencies first, then the order the changes finished, then the name. */
function orderOf(candidates: Candidate[]): Candidate[] {
  const remaining = [...candidates].sort(byFinish);
  const names = new Set(candidates.map((c) => c.change));
  const placed = new Set<string>();
  const ordered: Candidate[] = [];
  while (remaining.length > 0) {
    let index = remaining.findIndex((c) => c.dependsOn.every((d) => !names.has(d) || placed.has(d)));
    if (index < 0) index = 0; // a cycle: the tie-break alone
    const [next] = remaining.splice(index, 1) as [Candidate];
    placed.add(next.change);
    ordered.push(next);
  }
  return ordered;
}

/** The merge queue in order, with a state and a reason for each candidate. Never checks a branch out. */
export function readQueue(root: string, base: string): QueueEntry[] {
  const branches = git(root, ["for-each-ref", "--format=%(refname:short)", `refs/heads/${PREFIX}`])
    .split("\n")
    .filter((b) => b.startsWith(PREFIX) && b.length > PREFIX.length);
  const candidates = branches
    .map((b) => candidateOf(root, base, b))
    .filter((c): c is Candidate => c !== undefined);
  const deps = new Map(candidates.map((c) => [c.change, c.dependsOn]));
  return orderOf(candidates).map((c): QueueEntry => {
    const entry = (state: QueueState, reason: string): QueueEntry => ({
      change: c.change,
      branch: c.branch,
      state,
      reason,
      depends_on: c.dependsOn,
      finished_at: c.finishedAt,
    });
    const cycle = cycleThrough(c.change, deps);
    if (cycle) return entry("blocked", `blocked: dependency cycle ${cycle}`);
    const blocked = questionBlock(root, c);
    if (blocked) return entry("blocked", blocked);
    const unmet = c.dependsOn.filter((d) => archiveFolder(root, base, d) === undefined);
    if (unmet.length > 0) return entry("waits", `waits for ${unmet.join(", ")}`);
    if (c.archived && gitSucceeds(root, ["merge-base", "--is-ancestor", base, c.branch]))
      return entry("integrated", "integrated, waiting for its merge");
    return entry("ready", "ready to integrate");
  });
}
