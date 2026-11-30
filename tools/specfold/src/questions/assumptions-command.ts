// `specfold assumptions`: log a decision taken inside the change's autonomy frame. see knowledge: /decisions/rather-ask-than-assume.md

import { effectiveFrame } from "../autonomy/effective.ts";
import { CATEGORIES, type Category } from "../autonomy/frame.ts";
import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { isoWithOffset } from "../new/command.ts";
import { requireConfig } from "../repo.ts";
import { changeDir } from "../tasks/command.ts";
import { appendEntry, logFile } from "./files.ts";

const TASK = /^\d+\.\d+$/;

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
