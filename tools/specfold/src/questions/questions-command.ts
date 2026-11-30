// `specfold questions`: park a change with an open question. see knowledge: /decisions/rather-ask-than-assume.md

import { CATEGORIES, type Category } from "../autonomy/frame.ts";
import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { isoWithOffset } from "../new/command.ts";
import { requireConfig } from "../repo.ts";
import { changeDir } from "../tasks/command.ts";
import { appendEntry, logFile, REVIEW_CATEGORY } from "./files.ts";

const TASK = /^\d+\.\d+$/;

/** `text` as one non-empty line without `|`, or a usage error naming `what`. */
function cell(text: string | undefined, what: string): string {
  if (text === undefined || text.trim() === "") throw new UsageError(`missing ${what}`);
  if (/[\r\n]/.test(text)) throw new UsageError(`${what} must be one line`);
  if (text.includes("|")) throw new UsageError(`${what} must not contain '|'`);
  return text;
}

const ADD_OPTIONS = ["category", "question", "option", "recommendation", "owner", "task"] as const;

register({
  name: "questions",
  summary: "park a change with an open question",
  usage:
    "specfold questions add <change> --category <id> --question <text> [--option <text>]... [--recommendation <text>] [--owner <actor>] [--task <n>.<m>] [--json]",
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
    if (sub !== "add") throw new UsageError("missing or unknown subcommand: add");
    if (rest.length > 0) throw new UsageError(`unexpected argument '${rest[0]}'`);
    const text = (key: (typeof ADD_OPTIONS)[number]) => values[key] as string | undefined;
    const category = cell(text("category"), "--category");
    if (category === REVIEW_CATEGORY)
      throw new UsageError(`category '${REVIEW_CATEGORY}' is reserved for the review question`);
    if (!CATEGORIES.includes(category as Category))
      throw new UsageError(`unknown category '${category}'; known: ${CATEGORIES.join(", ")}`);
    const question = cell(text("question"), "--question");
    const options = ((values.option as unknown as string[] | undefined) ?? []).map((o) =>
      cell(o, "--option"),
    );
    const recommendation =
      values.recommendation === undefined ? null : cell(text("recommendation"), "--recommendation");
    if (recommendation !== null && !options.includes(recommendation))
      throw new UsageError(`--recommendation '${recommendation}' is not one of the --option values`);
    const owner = values.owner === undefined ? "user" : cell(text("owner"), "--owner");
    const task = values.task === undefined ? "none" : String(values.task);
    if (task !== "none" && !TASK.test(task))
      throw new UsageError(`--task '${task}' is not a task id <n>.<m>`);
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
  },
});
