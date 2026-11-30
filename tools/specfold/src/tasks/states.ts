import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkChangeReady } from "../change/command.ts";
import { activeChangeNames, dependsOn, readChangeMeta } from "../change/ready.ts";
import { type OpenQuestions, openQuestions } from "../questions/files.ts";
import { type Config, resolveBundleRoot } from "../repo.ts";
import { changeDir } from "./command.ts";
import { parseTasks, type TasksFile } from "./parse.ts";
import { type Progress, progressOf } from "./progress.ts";

export function readTasks(config: Config, change: string): TasksFile | undefined {
  const path = join(changeDir(config, change), "tasks.md");
  return existsSync(path) ? parseTasks(readFileSync(path, "utf8")) : undefined;
}

export type ChangeState = "parked" | "done" | "in-progress" | "needs-refresh" | "ready" | "planning";

export interface ChangeRow {
  change: string;
  progress: Progress | undefined;
  state: ChangeState;
  /** Failing ready rule ids of a change marked `x-ready`, unique and sorted; empty otherwise. */
  readyFails: string[];
  /** The paths of the `R7` errors of a `needs-refresh` change, in finding order and unique; empty otherwise. */
  refreshPaths: string[];
  /** The open questions of a parked change; unset otherwise. */
  questions?: OpenQuestions;
}

/**
 * The state of each active change; a parked change (an open question or a malformed `questions.md`) is
 * `parked` ahead of every other state, and only unparked changes marked `x-ready` run the ready check.
 * A marked, unstarted change with an `R7` error needs a refresh, whatever else fails.
 */
export function changeRows(config: Config, cwd: string): ChangeRow[] {
  let bundleRoot: string | undefined;
  return activeChangeNames(config).map((name) => {
    const tasks = readTasks(config, name);
    const progress = tasks && progressOf(tasks);
    const questions = openQuestions(config, name);
    if (questions.open.length > 0 || questions.problems.length > 0)
      return { change: name, progress, state: "parked", readyFails: [], refreshPaths: [], questions };
    if (progress && progress.total > 0 && progress.done === progress.total)
      return { change: name, progress, state: "done", readyFails: [], refreshPaths: [] };
    if (progress && progress.done > 0)
      return { change: name, progress, state: "in-progress", readyFails: [], refreshPaths: [] };
    if (readChangeMeta(config, name).ready === undefined)
      return { change: name, progress, state: "planning", readyFails: [], refreshPaths: [] };
    bundleRoot ??= resolveBundleRoot(cwd, undefined, config);
    const errors = checkChangeReady(config, bundleRoot, name).filter((f) => f.severity === "error");
    const fails = [...new Set(errors.map((f) => f.rule))].sort();
    if (fails.includes("R7")) {
      const refreshPaths = [...new Set(errors.filter((f) => f.rule === "R7").map((f) => f.file))];
      return { change: name, progress, state: "needs-refresh", readyFails: fails, refreshPaths };
    }
    const state = fails.length > 0 ? "planning" : "ready";
    return { change: name, progress, state, readyFails: fails, refreshPaths: [] };
  });
}

/** Ready changes, each after every listed change it depends on, ties by name (Kahn's algorithm). */
export function readyOrder(config: Config, rows: ChangeRow[]): { change: string; dependsOn: string[] }[] {
  const active = new Set(rows.map((r) => r.change));
  const ready = rows.filter((r) => r.state === "ready").map((r) => r.change);
  const listed = new Set(ready);
  const deps = new Map(
    ready.map((name) => [name, (dependsOn(readChangeMeta(config, name)) ?? []).filter((d) => active.has(d))]),
  );
  const placed = new Set<string>();
  const out: { change: string; dependsOn: string[] }[] = [];
  while (out.length < ready.length) {
    const open = ready.filter((n) => !placed.has(n));
    const free = open.filter((n) => (deps.get(n) ?? []).every((d) => !listed.has(d) || placed.has(d)));
    // a cycle fails R3, so it is never ready; should one appear, the rest follow by name
    const next = (free.length > 0 ? free : open).sort()[0] as string;
    placed.add(next);
    out.push({ change: next, dependsOn: deps.get(next) ?? [] });
  }
  return out;
}
