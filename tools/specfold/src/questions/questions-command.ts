// `specfold questions`: park a change with an open question, list the inbox and answer it. see knowledge: /decisions/rather-ask-than-assume.md

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CATEGORIES, type Category } from "../autonomy/frame.ts";
import { activeChangeNames } from "../change/ready.ts";
import { type CommandContext, type Io, register } from "../cli.ts";
import { EnvError, UsageError } from "../errors.ts";
import { isoWithOffset } from "../new/command.ts";
import { type Config, requireConfig } from "../repo.ts";
import { changeDir, readableChange } from "../tasks/command.ts";
import { addDecisionRow } from "./brief-row.ts";
import {
  answerText,
  appendEntry,
  type FileProblem,
  logFile,
  openQuestions,
  type Question,
  REVIEW_CATEGORY,
  readQuestions,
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

/** `questions list`: the open questions of every active change, or of `change` (active or archived), oldest first. */
function list(io: Io, values: Values, config: Config, change: string | undefined): number {
  const changes =
    change === undefined
      ? activeChangeNames(config).map((name) => ({ name, folder: name }))
      : [{ name: change, folder: readableChange(config, change) }];
  const questions: InboxEntry[] = [];
  const errors: FileProblem[] = [];
  for (const { name, folder } of changes) {
    const { open, problems } = openQuestions(config, folder);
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

/**
 * `questions answer`: stores the answer in `questions.md` and adds it to the brief's Decisions table with source
 * `user`; an answered question exits with 1 and writes nothing.
 */
function answer(
  io: Io,
  values: Values,
  change: string | undefined,
  id: string | undefined,
  text: string | undefined,
): number {
  const reply = cell(text, "answer");
  if (id === undefined) throw new UsageError("missing question id");
  const config = requireConfig(io.cwd);
  const dir = changeDir(config, change);
  const name = change as string;
  const { file, entries, problems } = readQuestions(config, name);
  const first = problems[0];
  if (first) throw new EnvError(`${first.file}:${first.line}: ${first.message}; nothing was written`);
  const question = entries.find((q) => q.id === id);
  if (!question) throw new UsageError(`${file} has no question '${id}'`);
  if (question.answer !== null) {
    const message = `${id} of '${name}' is already answered: ${question.answer}; nothing was written`;
    if (values.json) io.stdout(`${JSON.stringify({ ok: false, change: name, id, message }, null, 2)}\n`);
    else io.stdout(`${message}\n`);
    return 1;
  }
  if (question.question.includes("|"))
    throw new EnvError(`${file}:${question.line}: the question of ${id} contains '|'; nothing was written`);
  const brief = `openspec/changes/${name}/brief.md`;
  const briefPath = join(dir, "brief.md");
  if (!existsSync(briefPath)) throw new UsageError(`${brief} has no Decisions table`);
  const decision = addDecisionRow(readFileSync(briefPath, "utf8"), brief, question.question, reply);
  const path = join(config.root, file);
  const answered = answerText(readFileSync(path, "utf8"), file, id, reply, isoWithOffset(new Date()));
  writeFileSync(path, answered);
  writeFileSync(briefPath, decision.text);
  const open = openQuestions(config, name).open.length;
  if (values.json)
    io.stdout(
      `${JSON.stringify({ ok: true, change: name, id, decision: decision.id, parked: open > 0, open }, null, 2)}\n`,
    );
  else
    io.stdout(
      `answered ${id} in ${file} and added ${decision.id} to ${brief}; ${open > 0 ? `'${name}' still has ${open} open question${open === 1 ? "" : "s"}` : `'${name}' is no longer parked`}\n`,
    );
  return 0;
}

register({
  name: "questions",
  summary:
    "park a change with an open question, list the open questions of the active changes, or answer one",
  usage:
    "specfold questions add <change> --category <id> --question <text> [--option <text>]... [--recommendation <text>] [--owner <actor>] [--task <n>.<m>] [--json] | list [<change>] [--json] | answer <change> <id> <answer> [--json]",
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
    if (sub !== "add" && sub !== "list" && sub !== "answer")
      throw new UsageError("missing or unknown subcommand: add, list or answer");
    if (sub === "answer") {
      if (rest.length > 2) throw new UsageError(`unexpected argument '${rest[2]}'`);
    } else if (rest.length > 0) throw new UsageError(`unexpected argument '${rest[0]}'`);
    if (sub === "add") return add(io, values, change);
    const extra = ADD_OPTIONS.find((key) => values[key] !== undefined);
    if (extra) throw new UsageError(`questions ${sub} does not take --${extra}`);
    if (sub === "answer") return answer(io, values, change, rest[0], rest[1]);
    const config = requireConfig(io.cwd);
    return list(io, values, config, change);
  },
});
