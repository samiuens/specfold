import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EnvError, UsageError } from "../src/errors.ts";
import {
  type Assumption,
  answerQuestion,
  appendEntry,
  openQuestions,
  type Question,
  readAssumptions,
  readQuestions,
  renderEntry,
} from "../src/questions/files.ts";
import { type Config, requireConfig } from "../src/repo.ts";
import { tempDir } from "./helpers.ts";

const AT = "2026-11-30T10:00:00+01:00";
const DIR = "openspec/changes/demo";

/** A repository with the change `demo` and the given files in its folder. */
function repo(files: Record<string, string> = {}): Config {
  const root = tempDir();
  writeFileSync(join(root, "specfold.yaml"), "types: [Decision]\n");
  mkdirSync(join(root, DIR), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, DIR, name), text);
  return requireConfig(root);
}

const fileText = (config: Config, name: string) => readFileSync(join(config.root, DIR, name), "utf8");

const assumption: Omit<Assumption, "id"> = {
  category: "naming",
  question: "Name of the new flag?",
  choice: "dry-run",
  reason: "matches gate",
  task: "2.10",
  at: AT,
};

const question: Omit<Question, "id"> = {
  category: "runtime-dependency",
  question: "Which HTTP client?",
  options: ["node fetch", "undici"],
  recommendation: "node fetch",
  owner: "user",
  task: "none",
  askedAt: AT,
  answer: null,
  answeredAt: null,
};

/** A question section with the given yaml lines. */
const qSection = (id: string, yaml: string[]) => `## ${id}\n\n\`\`\`yaml\n${yaml.join("\n")}\n\`\`\`\n`;
const Q_YAML = [
  "category: naming",
  "question: Flag name?",
  "options: []",
  "recommendation: null",
  "owner: user",
  'task: "none"',
  `asked_at: ${AT}`,
  "answer: null",
  "answered_at: null",
];
const A_YAML = [
  "category: naming",
  "question: Flag name?",
  "choice: dry-run",
  "reason: matches gate",
  'task: "1.1"',
  `at: ${AT}`,
];

describe("assumption and question files", () => {
  it("round-trips both files through appendEntry and the readers", () => {
    const config = repo();
    expect(appendEntry(config, "demo", "assumptions", assumption)).toBe("A1");
    expect(appendEntry(config, "demo", "assumptions", { ...assumption, task: "none" })).toBe("A2");
    expect(appendEntry(config, "demo", "questions", question)).toBe("Q1");
    const review = {
      ...question,
      category: "assumptions" as const,
      options: ["continue", "revise"],
      recommendation: null,
      covers: "A2",
    };
    expect(appendEntry(config, "demo", "questions", review)).toBe("Q2");

    const assumptions = readAssumptions(config, "demo");
    expect(assumptions.problems).toEqual([]);
    expect(assumptions.file).toBe(`${DIR}/assumptions.md`);
    expect(assumptions.entries).toEqual([
      { ...assumption, id: "A1", line: 3 },
      { ...assumption, task: "none", id: "A2", line: 14 },
    ]);
    const questions = readQuestions(config, "demo");
    expect(questions.problems).toEqual([]);
    expect(questions.entries.map(({ line, ...q }) => q)).toEqual([
      { ...question, id: "Q1" },
      { ...review, id: "Q2" },
    ]);

    const text = fileText(config, "assumptions.md");
    expect(text.startsWith("# Assumptions\n\n## A1\n\n```yaml\ncategory: naming\n")).toBe(true);
    expect(text).toContain('task: "2.10"\n');
    expect(fileText(config, "questions.md")).toContain("answer: null\nanswered_at: null\n");
    expect(fileText(config, "questions.md")).toContain("covers: A2\n");
  });

  it("renders an entry as its heading and yaml block", () => {
    expect(renderEntry({ ...assumption, id: "A3" })).toBe(
      [
        "## A3",
        "",
        "```yaml",
        "category: naming",
        "question: Name of the new flag?",
        "choice: dry-run",
        "reason: matches gate",
        'task: "2.10"',
        `at: ${AT}`,
        "```",
        "",
      ].join("\n"),
    );
  });

  it("reads a missing file as empty", () => {
    const config = repo();
    expect(readQuestions(config, "demo")).toEqual({ file: `${DIR}/questions.md`, entries: [], problems: [] });
    expect(readAssumptions(config, "demo").entries).toEqual([]);
  });

  it("reports a gap in ids with the heading's line and refuses to append", () => {
    const text = `# Questions\n\n${qSection("Q1", Q_YAML)}\n${qSection("Q3", Q_YAML)}`;
    const config = repo({ "questions.md": text });
    const { problems, entries } = readQuestions(config, "demo");
    expect(entries.map((e) => e.id)).toEqual(["Q1"]);
    expect(problems).toEqual([
      { file: `${DIR}/questions.md`, line: 17, message: "section '## Q3' is not the next id 'Q2'" },
    ]);
    expect(() => appendEntry(config, "demo", "questions", question)).toThrow(EnvError);
    expect(() => appendEntry(config, "demo", "questions", question)).toThrow(`${DIR}/questions.md:17`);
    expect(fileText(config, "questions.md")).toBe(text);
  });

  it("reports a section without a yaml block at its heading", () => {
    const text = `# Assumptions\n\n${qSection("A1", A_YAML)}\n## A2\n\nsome text\n`;
    const config = repo({ "assumptions.md": text });
    expect(readAssumptions(config, "demo").problems).toEqual([
      { file: `${DIR}/assumptions.md`, line: 14, message: "A2: no yaml block after the heading" },
    ]);
  });

  it("reports a missing key", () => {
    const yaml = Q_YAML.filter((l) => !l.startsWith("owner"));
    const config = repo({ "questions.md": `# Questions\n\n${qSection("Q1", yaml)}` });
    expect(readQuestions(config, "demo").problems).toEqual([
      { file: `${DIR}/questions.md`, line: 3, message: "Q1: 'owner' is missing" },
    ]);
    const noAnswer = Q_YAML.filter((l) => !l.startsWith("answer:"));
    const other = repo({ "questions.md": `# Questions\n\n${qSection("Q1", noAnswer)}` });
    expect(readQuestions(other, "demo").problems[0]?.message).toBe("Q1: 'answer' is missing");
  });

  it("reports an unknown category", () => {
    const yaml = A_YAML.map((l) => (l.startsWith("category") ? "category: colours" : l));
    const config = repo({ "assumptions.md": `# Assumptions\n\n${qSection("A1", yaml)}` });
    const [problem] = readAssumptions(config, "demo").problems;
    expect(problem?.line).toBe(3);
    expect(problem?.message).toMatch(/^A1: 'category' is 'colours'; known: naming, /);
  });

  it("allows the category assumptions only in questions.md", () => {
    const review = Q_YAML.map((l) => (l.startsWith("category") ? "category: assumptions" : l));
    const questions = repo({ "questions.md": `# Questions\n\n${qSection("Q1", [...review, "covers: A2"])}` });
    expect(readQuestions(questions, "demo").problems).toEqual([]);
    expect(readQuestions(questions, "demo").entries[0]?.covers).toBe("A2");

    const yaml = A_YAML.map((l) => (l.startsWith("category") ? "category: assumptions" : l));
    const assumptions = repo({ "assumptions.md": `# Assumptions\n\n${qSection("A1", yaml)}` });
    expect(readAssumptions(assumptions, "demo").problems[0]?.message).toMatch(
      /^A1: 'category' is 'assumptions'/,
    );
    expect(() => appendEntry(assumptions, "demo", "assumptions", assumption)).toThrow(EnvError);
  });

  it("reports a missing title, invalid YAML and a task written as a number", () => {
    const yaml = A_YAML.map((l) => (l.startsWith("task") ? "task: 2.10" : l));
    const config = repo({
      "assumptions.md": `# Notes\n\n${qSection("A1", yaml)}\n${qSection("A2", ["category: [naming"])}`,
    });
    const messages = readAssumptions(config, "demo").problems.map((p) => `${p.line}: ${p.message}`);
    expect(messages[0]).toBe("1: the file must start with '# Assumptions'");
    expect(messages[1]).toMatch(/^3: A1: 'task' is '2.1'/);
    expect(messages[2]).toMatch(/^14: A2: the yaml block is not valid YAML/);
  });
});

describe("open questions and answers", () => {
  const LATER = "2026-11-30T12:00:00+01:00";
  const answered = Q_YAML.map((l) =>
    l.startsWith("answer:") ? "answer: dry-run" : l.startsWith("answered_at") ? `answered_at: ${LATER}` : l,
  );

  it("lists the open questions of a change", () => {
    const config = repo({
      "questions.md": `# Questions\n\n${qSection("Q1", answered)}\n${qSection("Q2", Q_YAML)}`,
    });
    const result = openQuestions(config, "demo");
    expect(result.problems).toEqual([]);
    expect(result.file).toBe(`${DIR}/questions.md`);
    expect(result.open.map((q) => [q.id, q.line])).toEqual([["Q2", 17]]);
  });

  it("has no open question when every question is answered or the file is missing", () => {
    const config = repo({ "questions.md": `# Questions\n\n${qSection("Q1", answered)}` });
    expect(openQuestions(config, "demo")).toEqual({ file: `${DIR}/questions.md`, open: [], problems: [] });
    expect(openQuestions(repo(), "demo").open).toEqual([]);
  });

  it("reports a malformed file", () => {
    const config = repo({ "questions.md": "# Questions\n\n## Q1\n\nno block\n" });
    const result = openQuestions(config, "demo");
    expect(result.open).toEqual([]);
    expect(result.problems).toEqual([
      { file: `${DIR}/questions.md`, line: 3, message: "Q1: no yaml block after the heading" },
    ]);
    expect(() => answerQuestion(config, "demo", "Q1", "yes", LATER)).toThrow(EnvError);
  });

  it("answers one question and leaves the other sections byte-identical", () => {
    const neighbour = `## Q1\n\n\`\`\`yaml\n${Q_YAML.join("\n")}  # hand-written\n\`\`\`\n\nA note kept as written.\n`;
    const before = `# Questions\n\n${neighbour}\n## Q2\n\n\`\`\`yaml\n`;
    const after = "```\n\nTrailing notes stay.\n";
    const text = `${before}${Q_YAML.join("\n")}\n${after}`;
    const config = repo({ "questions.md": text });
    answerQuestion(config, "demo", "Q2", "true", LATER);
    const out = fileText(config, "questions.md");
    expect(out.startsWith(before)).toBe(true);
    expect(out.endsWith(after)).toBe(true);
    expect(out).toContain(`answer: "true"\nanswered_at: ${LATER}\n`);
    const { open, problems } = openQuestions(config, "demo");
    expect(problems).toEqual([]);
    expect(open.map((q) => q.id)).toEqual(["Q1"]);
    expect(readQuestions(config, "demo").entries[1]).toMatchObject({ answer: "true", answeredAt: LATER });
  });

  it("refuses an unknown id and an answered question without writing", () => {
    const text = `# Questions\n\n${qSection("Q1", answered)}`;
    const config = repo({ "questions.md": text });
    expect(() => answerQuestion(config, "demo", "Q9", "yes", LATER)).toThrow(UsageError);
    expect(() => answerQuestion(config, "demo", "Q1", "yes", LATER)).toThrow("Q1 is already answered");
    expect(fileText(config, "questions.md")).toBe(text);
    expect(() => answerQuestion(repo(), "demo", "Q1", "yes", LATER)).toThrow(UsageError);
  });
});
