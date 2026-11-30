// A change's assumption log and open questions. see knowledge: /decisions/rather-ask-than-assume.md
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Document, parseDocument } from "yaml";
import { CATEGORIES, type Category } from "../autonomy/frame.ts";
import { EnvError, UsageError } from "../errors.ts";
import type { Config } from "../repo.ts";
import { isRecord } from "../validate/okf.ts";
import { isTimestamp } from "../validate/profile.ts";

/** The reserved category of the generated review question; never valid in `assumptions.md`. */
export const REVIEW_CATEGORY = "assumptions";
export type QuestionCategory = Category | typeof REVIEW_CATEGORY;

export interface Assumption {
  /** `A<n>`. */
  id: string;
  category: Category;
  question: string;
  choice: string;
  reason: string;
  /** A task id `<n>.<m>` or `none`. */
  task: string;
  at: string;
}

export interface Question {
  /** `Q<n>`. */
  id: string;
  category: QuestionCategory;
  question: string;
  options: string[];
  recommendation: string | null;
  owner: string;
  /** A task id `<n>.<m>` or `none`. */
  task: string;
  askedAt: string;
  answer: string | null;
  answeredAt: string | null;
  /** Review questions only: the last assumption id they review. */
  covers?: string;
}

/** An entry with the line of its `## <id>` heading. */
export type Located<T> = T & { line: number };

export interface FileProblem {
  /** Repository-relative path of the file. */
  file: string;
  line: number;
  message: string;
}

export interface LogFile<T> {
  /** Repository-relative path of the file. */
  file: string;
  /** Well-formed entries in file order; a missing file has none. */
  entries: Located<T>[];
  /** Every reason the file is malformed; empty when it is well-formed. */
  problems: FileProblem[];
}

export type Kind = "assumptions" | "questions";

const KINDS = {
  assumptions: { title: "# Assumptions", prefix: "A" },
  questions: { title: "# Questions", prefix: "Q" },
} as const;

const TASK_ID = /^(?:\d+\.\d+|none)$/;
const FENCE_OPEN = /^```ya?ml\s*$/;
const FENCE_CLOSE = /^```\s*$/;

/** Repository-relative path of a change's log file. */
export const logFile = (change: string, kind: Kind) => `openspec/changes/${change}/${kind}.md`;

/** One `## <id>` section: its heading, and the character range of its `yaml` block's content when it has one. */
interface Section {
  heading: string;
  line: number;
  block?: { line: number; start: number; end: number; text: string };
  /** Set when the block is not closed. */
  unclosed?: boolean;
}

interface Scan {
  /** Line of the first non-blank line (1 in an empty file), set only when it is not the title. */
  titleLine?: number;
  sections: Section[];
}

function scan(text: string, title: string): Scan {
  const result: Scan = { sections: [] };
  const lines: { text: string; start: number; end: number }[] = [];
  for (let start = 0; start <= text.length; ) {
    const nl = text.indexOf("\n", start);
    const end = nl === -1 ? text.length : nl + 1;
    if (nl === -1 && start === text.length) break;
    lines.push({ text: text.slice(start, end).replace(/\r?\n$/, ""), start, end });
    start = end;
  }
  const first = lines.findIndex((l) => l.text.trim() !== "");
  if (first === -1) result.titleLine = 1;
  else if ((lines[first]?.text ?? "").trimEnd() !== title) result.titleLine = first + 1;
  for (let i = 0; i < lines.length; i++) {
    const heading = /^## (.*?)\s*$/.exec(lines[i]?.text ?? "");
    if (!heading) continue;
    const section: Section = { heading: heading[1] as string, line: i + 1 };
    result.sections.push(section);
    // The yaml block must follow the heading, with only blank lines between.
    let j = i + 1;
    while (j < lines.length && (lines[j]?.text ?? "").trim() === "") j++;
    if (!FENCE_OPEN.test(lines[j]?.text ?? "")) continue;
    const close = lines.findIndex((l, k) => k > j && FENCE_CLOSE.test(l.text));
    if (close === -1) {
      section.unclosed = true;
      break;
    }
    const start = lines[j + 1]?.start ?? text.length;
    const end = lines[close]?.start ?? text.length;
    section.block = { line: j + 1, start, end, text: text.slice(start, end) };
    i = close;
  }
  return result;
}

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isCategory = (v: unknown): v is Category => CATEGORIES.includes(v as Category);

/** The first problem of an assumption's fields, or the assumption. */
function toAssumption(id: string, data: Record<string, unknown>): Assumption | string {
  for (const key of ["category", "question", "choice", "reason"] as const)
    if (data[key] === undefined || data[key] === null) return `'${key}' is missing`;
  if (!isCategory(data.category))
    return `'category' is '${String(data.category)}'; known: ${CATEGORIES.join(", ")}`;
  for (const key of ["question", "choice", "reason"] as const)
    if (!isText(data[key])) return `'${key}' must be a non-empty text`;
  const common = taskAndTime(data, "at");
  if (typeof common === "string") return common;
  return {
    id,
    category: data.category,
    question: data.question as string,
    choice: data.choice as string,
    reason: data.reason as string,
    task: common.task,
    at: common.at,
  };
}

function taskAndTime(data: Record<string, unknown>, timeKey: string): { task: string; at: string } | string {
  if (data.task === undefined || data.task === null) return "'task' is missing";
  if (typeof data.task !== "string" || !TASK_ID.test(data.task))
    return `'task' is '${String(data.task)}'; it must be a quoted task id '<n>.<m>' or 'none'`;
  if (data[timeKey] === undefined || data[timeKey] === null) return `'${timeKey}' is missing`;
  if (!isTimestamp(data[timeKey])) return `'${timeKey}' must be an ISO 8601 timestamp with offset`;
  return { task: data.task, at: data[timeKey] as string };
}

/** The first problem of a question's fields, or the question. */
function toQuestion(id: string, data: Record<string, unknown>): Question | string {
  for (const key of ["category", "question", "options", "owner"] as const)
    if (data[key] === undefined || data[key] === null) return `'${key}' is missing`;
  for (const key of ["recommendation", "answer", "answered_at"] as const)
    if (!(key in data)) return `'${key}' is missing`;
  const category = data.category;
  if (category !== REVIEW_CATEGORY && !isCategory(category))
    return `'category' is '${String(category)}'; known: ${CATEGORIES.join(", ")}, ${REVIEW_CATEGORY}`;
  if (!isText(data.question)) return "'question' must be a non-empty text";
  const options = data.options;
  if (!Array.isArray(options) || !options.every(isText)) return "'options' must be a list of texts";
  const recommendation = data.recommendation;
  if (recommendation !== null && !(typeof recommendation === "string" && options.includes(recommendation)))
    return `'recommendation' is '${String(recommendation)}'; it must be one of the options or null`;
  if (!isText(data.owner)) return "'owner' must be a non-empty text";
  const common = taskAndTime(data, "asked_at");
  if (typeof common === "string") return common;
  const answer = data.answer;
  const answeredAt = data.answered_at;
  if (answer !== null && !isText(answer)) return "'answer' must be a non-empty text or null";
  if (answeredAt !== null && !isTimestamp(answeredAt))
    return "'answered_at' must be an ISO 8601 timestamp with offset or null";
  if ((answer === null) !== (answeredAt === null))
    return "'answer' and 'answered_at' must both be set or both null";
  const covers = data.covers;
  if (category === REVIEW_CATEGORY) {
    if (covers === undefined || covers === null) return "'covers' is missing";
    if (typeof covers !== "string" || !/^A[1-9]\d*$/.test(covers))
      return `'covers' is '${String(covers)}'; it must be an assumption id 'A<n>'`;
  } else if (covers !== undefined) return `'covers' is only allowed with category '${REVIEW_CATEGORY}'`;
  return {
    id,
    category,
    question: data.question as string,
    options: options as string[],
    recommendation: recommendation as string | null,
    owner: data.owner as string,
    task: common.task,
    askedAt: common.at,
    answer: answer as string | null,
    answeredAt: answeredAt as string | null,
    ...(typeof covers === "string" ? { covers } : {}),
  };
}

/** The entry of one section numbered `id`, or the reason it is malformed. */
function sectionEntry(section: Section, id: string, kind: Kind): Assumption | Question | string {
  if (section.heading !== id) return `section '## ${section.heading}' is not the next id '${id}'`;
  if (section.unclosed) return `${id}: the yaml block is not closed`;
  if (!section.block) return `${id}: no yaml block after the heading`;
  const doc = parseDocument(section.block.text);
  if (doc.errors.length > 0)
    return `${id}: the yaml block is not valid YAML: ${doc.errors[0]?.message.split("\n")[0]}`;
  const data: unknown = doc.toJS();
  if (!isRecord(data)) return `${id}: the yaml block must be a mapping`;
  const entry = kind === "assumptions" ? toAssumption(id, data) : toQuestion(id, data);
  return typeof entry === "string" ? `${id}: ${entry}` : entry;
}

interface Parsed<T> {
  entries: Located<T>[];
  problems: FileProblem[];
  sections: Section[];
}

function parseLog(text: string, kind: Kind, file: string): Parsed<Assumption | Question> {
  const { title, prefix } = KINDS[kind];
  const { titleLine, sections } = scan(text, title);
  const problems: FileProblem[] = [];
  const entries: Located<Assumption | Question>[] = [];
  if (titleLine !== undefined)
    problems.push({ file, line: titleLine, message: `the file must start with '${title}'` });
  sections.forEach((section, i) => {
    const entry = sectionEntry(section, `${prefix}${i + 1}`, kind);
    if (typeof entry === "string") problems.push({ file, line: section.line, message: entry });
    else entries.push({ ...entry, line: section.line });
  });
  return { entries, problems, sections };
}

function readLog(
  config: Config,
  change: string,
  kind: Kind,
): Parsed<Assumption | Question> & { file: string; text?: string } {
  const file = logFile(change, kind);
  const path = join(config.root, file);
  if (!existsSync(path)) return { file, entries: [], problems: [], sections: [] };
  const text = readFileSync(path, "utf8");
  return { file, text, ...parseLog(text, kind, file) };
}

const asLogFile = <T>(p: Parsed<unknown> & { file: string }): LogFile<T> => ({
  file: p.file,
  entries: p.entries as Located<T>[],
  problems: p.problems,
});

/** The change's `assumptions.md`; a missing file has no entries and no problems. */
export const readAssumptions = (config: Config, change: string): LogFile<Assumption> =>
  asLogFile(readLog(config, change, "assumptions"));

/** The change's `questions.md`; a missing file has no entries and no problems. */
export const readQuestions = (config: Config, change: string): LogFile<Question> =>
  asLogFile(readLog(config, change, "questions"));

/** The `yaml` block's content for an entry, keys in file order; `task` is always quoted so `2.10` survives. */
function entryYaml(entry: Assumption | Question): string {
  const data: Record<string, unknown> =
    "choice" in entry
      ? {
          category: entry.category,
          question: entry.question,
          choice: entry.choice,
          reason: entry.reason,
          task: entry.task,
          at: entry.at,
        }
      : {
          category: entry.category,
          question: entry.question,
          options: entry.options,
          recommendation: entry.recommendation,
          owner: entry.owner,
          task: entry.task,
          asked_at: entry.askedAt,
          answer: entry.answer,
          answered_at: entry.answeredAt,
          ...(entry.covers !== undefined ? { covers: entry.covers } : {}),
        };
  const doc = new Document(data);
  const task = doc.get("task", true) as { type?: string } | undefined;
  if (task) task.type = "QUOTE_DOUBLE";
  return doc.toString({ lineWidth: 0 });
}

/** One entry as its Markdown section: the `## <id>` heading, a blank line and the `yaml` block. */
export function renderEntry(entry: Assumption | Question): string {
  return `## ${entry.id}\n\n\`\`\`yaml\n${entryYaml(entry)}\`\`\`\n`;
}

/**
 * Appends the next entry to the change's file, creating it with its title when missing, and returns its id.
 * A malformed file, or an entry that would make it malformed, is an environment error; nothing is written then.
 */
export function appendEntry(
  config: Config,
  change: string,
  kind: "assumptions",
  fields: Omit<Assumption, "id">,
): string;
export function appendEntry(
  config: Config,
  change: string,
  kind: "questions",
  fields: Omit<Question, "id">,
): string;
export function appendEntry(
  config: Config,
  change: string,
  kind: Kind,
  fields: Omit<Assumption, "id"> | Omit<Question, "id">,
): string {
  const log = readLog(config, change, kind);
  const first = log.problems[0];
  if (first) throw new EnvError(`${first.file}:${first.line}: ${first.message}; nothing was written`);
  const id = `${KINDS[kind].prefix}${log.sections.length + 1}`;
  const section = renderEntry({ ...fields, id } as Assumption | Question);
  const source = log.text;
  let text: string;
  if (source === undefined) text = `${KINDS[kind].title}\n\n${section}`;
  else {
    const eol = source.includes("\r\n") ? "\r\n" : "\n";
    const lead = source.endsWith("\n") ? "" : eol;
    text = `${source}${lead}${eol}${eol === "\n" ? section : section.replace(/\n/g, eol)}`;
  }
  const check = parseLog(text, kind, log.file);
  const added = check.entries.find((e) => e.id === id);
  if (check.problems.length > 0 || !added)
    throw new EnvError(
      `${log.file}: ${check.problems[0]?.message ?? `${id} could not be added`}; nothing was written`,
    );
  writeFileSync(join(config.root, log.file), text);
  return id;
}

export interface OpenQuestions {
  /** Repository-relative path of `questions.md`. */
  file: string;
  /** Questions without an answer, in file order. */
  open: Located<Question>[];
  /** Non-empty when `questions.md` is malformed; a malformed file parks the change too. */
  problems: FileProblem[];
}

/** The change's open questions; the change is parked while `open` or `problems` is non-empty. */
export function openQuestions(config: Config, change: string): OpenQuestions {
  const { file, entries, problems } = readQuestions(config, change);
  return { file, open: entries.filter((q) => q.answer === null), problems };
}

/**
 * `questions.md` text with `answer` and `answered_at` set in the open question `id`'s yaml block; every other
 * byte stays as it was. A malformed file or an answered question is an environment error, an unknown id a usage
 * error.
 */
export function answerText(text: string, file: string, id: string, answer: string, at: string): string {
  const parsed = parseLog(text, "questions", file);
  const first = parsed.problems[0];
  if (first) throw new EnvError(`${first.file}:${first.line}: ${first.message}; nothing was written`);
  const index = parsed.entries.findIndex((q) => q.id === id);
  const block = parsed.sections[index]?.block;
  if (index === -1 || !block) throw new UsageError(`${file} has no question '${id}'`);
  if ((parsed.entries[index] as Question).answer !== null)
    throw new EnvError(`${file}: ${id} is already answered`);
  const eol = block.text.includes("\r\n") ? "\r\n" : "\n";
  const doc = parseDocument(block.text);
  doc.set("answer", answer);
  doc.set("answered_at", at);
  const yaml = doc.toString({ lineWidth: 0 });
  const out =
    text.slice(0, block.start) + (eol === "\n" ? yaml : yaml.replace(/\n/g, eol)) + text.slice(block.end);
  const check = parseLog(out, "questions", file);
  const answered = check.entries.find((q) => q.id === id) as Question | undefined;
  if (check.problems.length > 0 || answered?.answer !== answer)
    throw new EnvError(`${file}: the answer to ${id} could not be written safely; nothing was written`);
  return out;
}

/** Stores the answer to the change's open question `id`; see `answerText` for the errors. */
export function answerQuestion(config: Config, change: string, id: string, answer: string, at: string): void {
  const file = logFile(change, "questions");
  const path = join(config.root, file);
  if (!existsSync(path)) throw new UsageError(`${file} has no question '${id}'`);
  writeFileSync(path, answerText(readFileSync(path, "utf8"), file, id, answer, at));
}
