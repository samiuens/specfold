// `specfold questions`: park a change with an open question, and list the inbox. see knowledge: /decisions/rather-ask-than-assume.md

import { CATEGORIES, type Category } from "../autonomy/frame.ts";
import { activeChangeNames } from "../change/ready.ts";
import { type CommandContext, type Io, register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { isoWithOffset } from "../new/command.ts";
import { type Config, requireConfig } from "../repo.ts";
import { changeDir } from "../tasks/command.ts";
import {
  appendEntry,
  type FileProblem,
  logFile,
  openQuestions,
  type Question,
  REVIEW_CATEGORY,
} from "./files.ts";

const TASK = /^\d+\.\d+$/;

/** `text` as one non-empty line without `|`, or a usage error naming `what`. */
function cell(text: string | undefined, what: string): string {
  if (text === undefined || text.trim() === "") throw new UsageError(`missing ${what}`);
  if (/[\r\n]/.test(text)) throw new UsageError(`${what} must be one line`);
  if (text.includes("|")) throw new UsageError(`${what} must not contain '|'`);
  return text;
}

const ADD_OPTIONS = ["category", "question", "option", "recommendation", "owner", "task"] as const;

type Values = CommandContext["values"];

/** `questions add`: appends the next open question, which parks the change. */
function add(io: Io, values: Values, change: string | undefined): number {
  const text = (key: (typeof ADD_OPTIONS)[number]) => values[key] as string | undefined;
  const category = cell(text("category"), "--category");
  if (category === REVIEW_CATEGORY)
    throw new UsageError(`category '${REVIEW_CATEGORY}' is reserved for the review question`);
  if (!CATEGORIES.includes(category as Category))
    throw new UsageError(`unknown category '${category}'; known: ${CATEGORIES.join(", ")}`);
  const question = cell(text("question"), "--question");
  const options = ((values.option as unknown as string[] | undefined) ?? []).map((o) => cell(o, "--option"));
  const recommendation =
    values.recommendation === undefined ? null : cell(text("recommendation"), "--recommendation");
  if (recommendation !== null && !options.includes(recommendation))
    throw new UsageError(`--recommendation '${recommendation}' is not one of the --option values`);
  const owner = values.owner === undefined ? "user" : cell(text("owner"), "--owner");
  const task = values.task === undefined ? "none" : String(values.task);
  if (task !== "none" && !TASK.test(task)) throw new UsageError(`--task '${task}' is not a task id <n>.<m>`);
  const config = requireConfig(io.cwd);
  changeDir(config, change);
  const name = change as string;
  const id = appendEntry(config, name, "questions", {
    category: category as Category,
    question,
    options,
    recommendation,
    owner,
    task,
    askedAt: isoWithOffset(new Date()),
    answer: null,
    answeredAt: null,
  });
  const file = logFile(name, "questions");
  if (values.json) io.stdout(`${JSON.stringify({ ok: true, change: name, id, file }, null, 2)}\n`);
  else io.stdout(`parked ${name} with ${id} in ${file}\n`);
  return 0;
}

type InboxEntry = { change: string } & Omit<Question, "answer" | "answeredAt" | "covers">;

/** `questions list`: the open questions of every active change, or of `change`, oldest first. */
function list(io: Io, values: Values, config: Config, change: string | undefined): number {
  const changes = change === undefined ? activeChangeNames(config) : [change];
  const questions: InboxEntry[] = [];
  const errors: FileProblem[] = [];
  for (const name of changes) {
    const { open, problems } = openQuestions(config, name);
    errors.push(...problems);
    for (const q of open)
      questions.push({
        change: name,
        id: q.id,
        category: q.category,
        question: q.question,
        options: q.options,
        recommendation: q.recommendation,
        owner: q.owner,
        task: q.task,
        askedAt: q.askedAt,
      });
  }
  questions.sort(
    (a, b) =>
      Date.parse(a.askedAt) - Date.parse(b.askedAt) ||
      a.change.localeCompare(b.change) ||
      Number(a.id.slice(1)) - Number(b.id.slice(1)),
  );
  if (values.json) io.stdout(`${JSON.stringify({ ok: errors.length === 0, questions, errors }, null, 2)}\n`);
  else {
    const lines = errors.map((e) => `${e.file}:${e.line} ${e.message}`);
    for (const q of questions) {
      lines.push(`${q.change} ${q.id}  ${q.category}  ${q.question}`);
      if (q.options.length > 0)
        lines.push(
          `  options: ${q.options.map((o) => (o === q.recommendation ? `${o} (recommended)` : o)).join(" | ")}`,
        );
      lines.push(`  owner: ${q.owner}, task: ${q.task}, asked: ${q.askedAt}`);
    }
    io.stdout(lines.length > 0 ? `${lines.join("\n")}\n` : "no open questions\n");
  }
  return errors.length > 0 ? 1 : 0;
}

register({
  name: "questions",
  summary: "park a change with an open question, or list the open questions of the active changes",
  usage:
    "specfold questions add <change> --category <id> --question <text> [--option <text>]... [--recommendation <text>] [--owner <actor>] [--task <n>.<m>] [--json] | list [<change>] [--json]",
  options: {
    category: { type: "string" },
    question: { type: "string" },
    option: { type: "string", multiple: true },
    recommendation: { type: "string" },
    owner: { type: "string" },
    task: { type: "string" },
    json: { type: "boolean" },
  },
  run: ({ io, values, positionals }) => {
    const [sub, change, ...rest] = positionals;
    if (sub !== "add" && sub !== "list") throw new UsageError("missing or unknown subcommand: add or list");
    if (rest.length > 0) throw new UsageError(`unexpected argument '${rest[0]}'`);
    if (sub === "add") return add(io, values, change);
    const extra = ADD_OPTIONS.find((key) => values[key] !== undefined);
    if (extra) throw new UsageError(`questions list does not take --${extra}`);
    const config = requireConfig(io.cwd);
    if (change !== undefined) changeDir(config, change);
    return list(io, values, config, change);
  },
});
