import { register } from "../cli.ts";
import { EnvError, UsageError } from "../errors.ts";
import type { OpenQuestions } from "../questions/files.ts";
import { hintLine, queueSummary } from "../queue/hint.ts";
import { type Config, requireConfig } from "../repo.ts";
import { readCommits, taskIdsFor } from "./git.ts";
import { type Progress, progressOf } from "./progress.ts";
import { changeRows, readTasks, readyOrder } from "./states.ts";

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

    if (values.ready || change === undefined) {
      const rows = changeRows(config, io.cwd);
      const order = readyOrder(config, rows);
      const queue = queueSummary(config, order.length);
      const hint = hintLine(queue);
      const print = (lines: string[]) =>
        io.stdout(`${[...lines, ...(hint === undefined ? [] : [hint])].join("\n")}\n`);

      if (values.ready) {
        if (values.json) {
          const out = { changes: order, queue, planCritic: config.planCritic };
          io.stdout(`${JSON.stringify(out, null, 2)}\n`);
        } else if (order.length === 0) print(["no ready changes"]);
        else {
          const width = Math.max(0, ...order.map((c) => c.change.length));
          print(
            order.map((c) =>
              c.dependsOn.length > 0
                ? `${c.change.padEnd(width)}  after ${c.dependsOn.join(", ")}`
                : c.change,
            ),
          );
        }
        return 0;
      }

      if (values.json) {
        const changes = rows.map(({ change: name, progress: p, state, readyFails, questions }) => ({
          ...(p
            ? { change: name, state, done: p.done, total: p.total, next: nextJson(p), readyFails }
            : { change: name, state, done: 0, total: 0, next: null, tasksFile: false, readyFails }),
          ...(questions
            ? { openQuestions: questions.problems.length > 0 ? null : questions.open.length }
            : {}),
        }));
        io.stdout(`${JSON.stringify({ changes, queue, planCritic: config.planCritic }, null, 2)}\n`);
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
        print(lines.length > 0 ? lines : ["no active changes"]);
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
