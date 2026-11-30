// `specfold assumptions`: log a decision taken inside the change's autonomy frame. see knowledge: /decisions/rather-ask-than-assume.md

import { effectiveFrame } from "../autonomy/effective.ts";
import { CATEGORIES, type Category } from "../autonomy/frame.ts";
import { register } from "../cli.ts";
import { EnvError, UsageError } from "../errors.ts";
import { isoWithOffset } from "../new/command.ts";
import { type Config, requireConfig } from "../repo.ts";
import { changeDir } from "../tasks/command.ts";
import {
  appendEntry,
  type FileProblem,
  logFile,
  REVIEW_CATEGORY,
  readAssumptions,
  readQuestions,
} from "./files.ts";

const TASK = /^\d+\.\d+$/;

const failOn = (problems: FileProblem[]) => {
  const first = problems[0];
  if (first) throw new EnvError(`${first.file}:${first.line}: ${first.message}; nothing was written`);
};

/**
 * When the assumptions logged since the latest answered review question number `max`, the refusal message and
 * the id of the review question it added (none while one is open); otherwise undefined.
 */
function limitReached(
  config: Config,
  change: string,
  max: number,
): { message: string; review: string | null } | undefined {
  const assumptions = readAssumptions(config, change);
  const questions = readQuestions(config, change);
  failOn(assumptions.problems);
  failOn(questions.problems);
  const reviews = questions.entries.filter((q) => q.category === REVIEW_CATEGORY);
  const reviewed = reviews.filter((q) => q.answer !== null).at(-1)?.covers;
  const since = assumptions.entries.slice(reviewed === undefined ? 0 : Number(reviewed.slice(1)));
  if (since.length < max) return undefined;
  const ids = since.map((a) => a.id);
  const last = ids[ids.length - 1] as string;
  const open = reviews.find((q) => q.answer === null);
  const review = open
    ? null
    : appendEntry(config, change, "questions", {
        category: REVIEW_CATEGORY,
        question: `Review the ${ids.length} assumptions logged ${reviewed === undefined ? "so far" : `since the review of ${reviewed}`} (${ids.join(", ")}): continue or revise?`,
        options: ["continue", "revise"],
        recommendation: null,
        owner: "user",
        task: "none",
        askedAt: isoWithOffset(new Date()),
        answer: null,
        answeredAt: null,
        covers: last,
      });
  const message = `'${change}' reached max_assumptions (${max}) with ${ids.join(", ")}; nothing was logged. The change is parked until the user answers ${open ? `the open review question ${open.id}` : `the review question ${review}`} in ${logFile(change, "questions")}`;
  return { message, review };
}

/** The option's value as one non-empty line; a missing, empty or multi-line text is a usage error. */
function line(values: Record<string, string | boolean | undefined>, key: string): string {
  const value = values[key];
  if (typeof value !== "string" || value.trim() === "") throw new UsageError(`missing --${key}`);
  if (/[\r\n]/.test(value)) throw new UsageError(`--${key} must be one line`);
  return value;
}

register({
  name: "assumptions",
  summary: "log a decision taken inside the change's autonomy frame",
  usage:
    "specfold assumptions add <change> --category <id> --question <text> --choice <text> --reason <text> [--task <n>.<m>] [--json]",
  options: {
    category: { type: "string" },
    question: { type: "string" },
    choice: { type: "string" },
    reason: { type: "string" },
    task: { type: "string" },
    json: { type: "boolean" },
  },
  run: ({ io, values, positionals }) => {
    const [sub, change, ...rest] = positionals;
    if (sub !== "add") throw new UsageError("missing or unknown subcommand: add");
    if (rest.length > 0) throw new UsageError(`unexpected argument '${rest[0]}'`);
    const category = line(values, "category");
    if (!CATEGORIES.includes(category as Category))
      throw new UsageError(`unknown category '${category}'; known: ${CATEGORIES.join(", ")}`);
    const question = line(values, "question");
    const choice = line(values, "choice");
    const reason = line(values, "reason");
    const task = values.task === undefined ? "none" : String(values.task);
    if (task !== "none" && !TASK.test(task))
      throw new UsageError(`--task '${task}' is not a task id <n>.<m>`);
    const config = requireConfig(io.cwd);
    changeDir(config, change);
    const name = change as string;
    const report = (ok: boolean, data: Record<string, unknown>, text: string) => {
      if (values.json) io.stdout(`${JSON.stringify({ ok, change: name, ...data }, null, 2)}\n`);
      else io.stdout(text);
      return ok ? 0 : 1;
    };

    const { frame, errors } = effectiveFrame(config, name);
    if (!frame)
      return report(
        false,
        { errors },
        errors.map((e) => `${e.file}${e.line === null ? "" : `:${e.line}`} ${e.message}\n`).join(""),
      );
    const effect = frame.categories.find((c) => c.id === category)?.effect;
    if (effect === "park") {
      const message = `category '${category}' is parked in the frame of '${name}'; nothing was logged. Park the change with 'specfold questions add ${name} --category ${category} --question <text>'`;
      return report(false, { effect, message }, `${message}\n`);
    }
    if (effect === "ask") {
      const message = `category '${category}' is asked in the frame of '${name}'; nothing was logged. Ask the user live before deciding`;
      return report(false, { effect, message }, `${message}\n`);
    }
    const limit = limitReached(config, name, frame.maxAssumptions);
    if (limit) return report(false, limit, `${limit.message}\n`);

    const id = appendEntry(config, name, "assumptions", {
      category: category as Category,
      question,
      choice,
      reason,
      task,
      at: isoWithOffset(new Date()),
    });
    const file = logFile(name, "assumptions");
    return report(true, { id, file }, `logged ${id} in ${file}\n`);
  },
});
