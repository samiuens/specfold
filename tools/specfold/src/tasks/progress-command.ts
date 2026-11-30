import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkChangeReady } from "../change/command.ts";
import { activeChangeNames, dependsOn, readChangeMeta } from "../change/ready.ts";
import { register } from "../cli.ts";
import { EnvError, UsageError } from "../errors.ts";
import { type OpenQuestions, openQuestions } from "../questions/files.ts";
import { type Config, requireConfig, resolveBundleRoot } from "../repo.ts";
import { changeDir } from "./command.ts";
import { readCommits, taskIdsFor } from "./git.ts";
import { parseTasks, type TasksFile } from "./parse.ts";
import { type Progress, progressOf } from "./progress.ts";

function readTasks(config: Config, change: string): TasksFile | undefined {
  const path = join(changeDir(config, change), "tasks.md");
  return existsSync(path) ? parseTasks(readFileSync(path, "utf8")) : undefined;
}

type ChangeState = "parked" | "done" | "in-progress" | "needs-refresh" | "ready" | "planning";

interface ChangeRow {
  change: string;
  progress: Progress | undefined;
  state: ChangeState;
  /** Failing ready rule ids of a change marked `x-ready`, unique and sorted; empty otherwise. */
  readyFails: string[];
  /** The open questions of a parked change; unset otherwise. */
  questions?: OpenQuestions;
}

/**
 * The state of each active change; a parked change (an open question or a malformed `questions.md`) is
 * `parked` ahead of every other state, and only unparked changes marked `x-ready` run the ready check.
 * A marked, unstarted change with an `R7` error needs a refresh, whatever else fails.
 */
function changeRows(config: Config, cwd: string): ChangeRow[] {
  let bundleRoot: string | undefined;
  return activeChangeNames(config).map((name) => {
    const tasks = readTasks(config, name);
    const progress = tasks && progressOf(tasks);
    const questions = openQuestions(config, name);
    if (questions.open.length > 0 || questions.problems.length > 0)
      return { change: name, progress, state: "parked", readyFails: [], questions };
    if (progress && progress.total > 0 && progress.done === progress.total)
      return { change: name, progress, state: "done", readyFails: [] };
    if (progress && progress.done > 0)
      return { change: name, progress, state: "in-progress", readyFails: [] };
    if (readChangeMeta(config, name).ready === undefined)
      return { change: name, progress, state: "planning", readyFails: [] };
    bundleRoot ??= resolveBundleRoot(cwd, undefined, config);
    const fails = [
      ...new Set(
        checkChangeReady(config, bundleRoot, name)
          .filter((f) => f.severity === "error")
          .map((f) => f.rule),
      ),
    ].sort();
    const state = fails.includes("R7") ? "needs-refresh" : fails.length > 0 ? "planning" : "ready";
    return { change: name, progress, state, readyFails: fails };
  });
}

/** Ready changes, each after every listed change it depends on, ties by name (Kahn's algorithm). */
function readyOrder(config: Config, rows: ChangeRow[]): { change: string; dependsOn: string[] }[] {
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

/** Short sha of the commit carrying each task's trailer on HEAD; empty outside a git repository. */
function commitsByTask(config: Config, change: string): Map<string, string> {
  const out = new Map<string, string>();
  try {
    for (const commit of readCommits(config.root, "HEAD", false)) {
      for (const id of taskIdsFor(commit, change)) out.set(id, commit.sha.slice(0, 7));
    }
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
  }
  return out;
}

const nextJson = (p: Progress) => (p.next ? { task: p.next.task.id, text: p.next.task.text } : null);

function nextLine(p: Progress): string {
  if (p.next) return `next: ${p.next.task.id} ${p.next.task.text}`;
  return p.done === p.total ? "next: none, all tasks done" : "next: none, every open group is blocked";
}

/** A parked change's note: its number of open questions, or that its `questions.md` is malformed. */
function questionsNote(q: OpenQuestions): string {
  if (q.problems.length > 0) return "questions.md malformed";
  return `${q.open.length} open question${q.open.length === 1 ? "" : "s"}`;
}

register({
  name: "status",
  summary: "show task progress per group and the next open task",
  usage: "specfold status [<change>] [--ready] [--json]",
  options: { json: { type: "boolean" }, ready: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    if (positionals.length > 1) throw new UsageError(`unexpected argument '${positionals[1]}'`);
    const [change] = positionals;
    if (values.ready && change !== undefined)
      throw new UsageError("--ready lists every ready change and takes no change");
    const config = requireConfig(io.cwd);

    if (values.ready) {
      const changes = readyOrder(config, changeRows(config, io.cwd));
      if (values.json) io.stdout(`${JSON.stringify({ changes }, null, 2)}\n`);
      else if (changes.length === 0) io.stdout("no ready changes\n");
      else {
        const width = Math.max(0, ...changes.map((c) => c.change.length));
        const lines = changes.map((c) =>
          c.dependsOn.length > 0 ? `${c.change.padEnd(width)}  after ${c.dependsOn.join(", ")}` : c.change,
        );
        io.stdout(`${lines.join("\n")}\n`);
      }
      return 0;
    }

    if (change === undefined) {
      const rows = changeRows(config, io.cwd);
      if (values.json) {
        const changes = rows.map(({ change: name, progress: p, state, readyFails, questions }) => ({
          ...(p
            ? { change: name, state, done: p.done, total: p.total, next: nextJson(p), readyFails }
            : { change: name, state, done: 0, total: 0, next: null, tasksFile: false, readyFails }),
          ...(questions
            ? { openQuestions: questions.problems.length > 0 ? null : questions.open.length }
            : {}),
        }));
        io.stdout(`${JSON.stringify({ changes }, null, 2)}\n`);
      } else {
        const width = Math.max(0, ...rows.map((r) => r.change.length));
        const stateWidth = Math.max(0, ...rows.map((r) => r.state.length));
        const lines = rows.map(({ change: name, progress: p, state, readyFails, questions }) =>
          [
            name.padEnd(width),
            state.padEnd(stateWidth),
            ...(p ? [`${p.done}/${p.total}`, nextLine(p)] : ["no tasks.md"]),
            ...(readyFails.length > 0 ? [`ready marker fails: ${readyFails.join(", ")}`] : []),
            ...(questions ? [questionsNote(questions)] : []),
          ].join("  "),
        );
        io.stdout(lines.length > 0 ? `${lines.join("\n")}\n` : "no active changes\n");
      }
      return 0;
    }

    const tasks = readTasks(config, change);
    if (!tasks) throw new EnvError(`change '${change}' has no tasks.md`);
    const p = progressOf(tasks);
    if (values.json) {
      const commits = commitsByTask(config, change);
      const groups = p.groups.map((g) => ({
        group: g.group.number,
        name: g.group.name,
        done: g.done,
        total: g.total,
        state: g.state,
        blockedBy: g.blockedBy,
        tasks: g.group.tasks.map((t) => ({
          task: t.id,
          text: t.text,
          done: t.done,
          commit: commits.get(t.id) ?? null,
        })),
      }));
      io.stdout(
        `${JSON.stringify({ change, done: p.done, total: p.total, groups, next: nextJson(p) }, null, 2)}\n`,
      );
      return 0;
    }
    const label = (g: Progress["groups"][number]) => `${g.group.number}. ${g.group.name}`;
    const width = Math.max(0, ...p.groups.map((g) => label(g).length));
    const states = p.groups.map((g) =>
      g.state === "blocked" ? `blocked by ${g.blockedBy.join(", ")}` : g.state,
    );
    const stateWidth = Math.max(0, ...states.map((s) => s.length));
    const lines = [
      `${change}: ${p.done}/${p.total} tasks`,
      ...p.groups.map(
        (g, i) =>
          `  ${label(g).padEnd(width)}  ${(states[i] as string).padEnd(stateWidth)}  ${g.done}/${g.total}`,
      ),
      nextLine(p),
    ];
    io.stdout(`${lines.join("\n")}\n`);
    return 0;
  },
});

register({
  name: "resume",
  summary: "print the next open task with its group context",
  usage: "specfold resume <change> [--json]",
  options: { json: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    const [change, ...extra] = positionals;
    if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);
    const config = requireConfig(io.cwd);
    const tasks = readTasks(config, change as string);
    if (!tasks) throw new EnvError(`change '${change}' has no tasks.md`);
    const p = progressOf(tasks);
    const allDone = p.done === p.total;
    const blocked = p.groups
      .filter((g) => g.state === "blocked")
      .map((g) => ({ group: g.group.number, blockedBy: g.blockedBy }));
    const next = p.next;
    const remaining = next ? next.group.tasks.filter((t) => !t.done && t !== next.task) : [];
    const meta = next?.group.meta;
    const trailer = next ? `Task: ${change}#${next.task.id}` : null;

    if (values.json) {
      io.stdout(
        `${JSON.stringify(
          {
            change,
            allDone,
            next: next
              ? { task: next.task.id, text: next.task.text, doneWhen: next.task.doneWhen ?? null }
              : null,
            group: next
              ? {
                  group: next.group.number,
                  name: next.group.name,
                  files: meta?.files ?? [],
                  depends: meta?.depends ?? [],
                  scenarios: meta?.scenarios ?? [],
                  agent: meta?.agent ?? null,
                }
              : null,
            remaining: remaining.map((t) => ({ task: t.id, text: t.text })),
            trailer,
            blocked: next || allDone ? [] : blocked,
          },
          null,
          2,
        )}\n`,
      );
    } else if (next) {
      const list = (xs: (string | number)[]) => (xs.length > 0 ? xs.join(", ") : "none");
      io.stdout(
        `${[
          `Next task: ${next.task.id} ${next.task.text}`,
          `Done when: ${next.task.doneWhen ?? "(missing)"}`,
          `Group: ${next.group.number}. ${next.group.name}`,
          `  files: ${list(meta?.files ?? [])}`,
          `  depends: ${list(meta?.depends ?? [])}`,
          `  scenarios: ${list(meta?.scenarios ?? [])}`,
          `  agent: ${meta?.agent ?? "(missing)"}`,
          `Remaining in group: ${remaining.length > 0 ? remaining.map((t) => `${t.id} ${t.text}`).join("; ") : "none"}`,
          `Trailer: ${trailer}`,
        ].join("\n")}\n`,
      );
    } else if (allDone) {
      io.stdout(`All tasks of ${change} are done.\n`);
    } else {
      io.stdout(
        `No open task can start: ${blocked.map((b) => `group ${b.group} is blocked by ${b.blockedBy.join(", ")}`).join("; ")}\n`,
      );
    }
    return next || allDone ? 0 : 1;
  },
});
