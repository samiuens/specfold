import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { checkBrief } from "../src/change/brief.ts";
import { run, tempDir } from "./helpers.ts";

const BASE = 'types: [Term, Decision]\nsource_globs: ["src/**"]\n';
const CHANGE = "openspec/changes/my-change";
const QUESTIONS = `${CHANGE}/questions.md`;
const META = "schema: spec-driven\ncreated: 2026-11-30\n";

function repo(...changes: string[]): string {
  const dir = tempDir();
  writeFileSync(join(dir, "specfold.yaml"), BASE);
  for (const change of changes.length > 0 ? changes : ["my-change"]) {
    mkdirSync(join(dir, "openspec/changes", change), { recursive: true });
    writeFileSync(join(dir, "openspec/changes", change, ".openspec.yaml"), META);
  }
  return dir;
}

const read = (dir: string, file: string) =>
  existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : undefined;

/** The parsed `yaml` block of section `## <id>` in a log file. */
function block(text: string, id: string): Record<string, unknown> {
  const match = new RegExp(`^## ${id}\\n\\n\`\`\`yaml\\n([\\s\\S]*?)\`\`\`$`, "m").exec(text);
  if (!match?.[1]) throw new Error(`no section ${id}`);
  return parse(match[1]) as Record<string, unknown>;
}

/** A `## <id>` section with an open (or, given `answer`, answered) question asked at `at`. */
function section(id: string, at: string, answer?: string): string {
  const answered =
    answer === undefined ? "answer: null\nanswered_at: null" : `answer: ${answer}\nanswered_at: ${at}`;
  return `## ${id}\n\n\`\`\`yaml\ncategory: naming\nquestion: Name ${id}?\noptions: [a, b]\nrecommendation: a\nowner: user\ntask: "1.1"\nasked_at: ${at}\n${answered}\n\`\`\`\n`;
}

const add = (dir: string, extra: string[] = [], category = "runtime-dependency") =>
  run(
    ["questions", "add", "my-change", "--category", category, "--question", "Which HTTP client?", ...extra],
    dir,
  );

describe("specfold questions add", () => {
  it("writes the first question into a new file", async () => {
    // spec: specfold-questions#open-question-written
    const dir = repo();
    const r = await add(dir);
    expect(r.code).toBe(0);
    const text = read(dir, QUESTIONS) ?? "";
    expect(text.startsWith("# Questions\n")).toBe(true);
    expect(block(text, "Q1")).toMatchObject({
      options: [],
      recommendation: null,
      owner: "user",
      task: "none",
      answer: null,
      answered_at: null,
    });
  });

  it("refuses to add to a file with a gap in its ids", async () => {
    // spec: specfold-questions#gap-in-question-ids
    const dir = repo();
    const before = `# Questions\n\n${section("Q1", "2026-11-30T10:00:00+01:00")}\n${section("Q3", "2026-11-30T10:00:00+01:00")}`;
    writeFileSync(join(dir, QUESTIONS), before);
    const line = before.split("\n").indexOf("## Q3") + 1;
    const r = await add(dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain(`${QUESTIONS}:${line}`);
    expect(read(dir, QUESTIONS)).toBe(before);
  });

  it("parks the change with a question, its options and recommendation", async () => {
    // spec: specfold-questions#question-parks-the-change
    const dir = repo();
    const r = await add(dir, [
      "--option",
      "node fetch",
      "--option",
      "undici",
      "--recommendation",
      "node fetch",
      "--task",
      "3.2",
    ]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Q1");
    expect(block(read(dir, QUESTIONS) ?? "", "Q1")).toMatchObject({
      category: "runtime-dependency",
      question: "Which HTTP client?",
      options: ["node fetch", "undici"],
      recommendation: "node fetch",
      task: "3.2",
      answer: null,
    });
    const json = await add(dir, ["--json", "--owner", "human:smi"]);
    expect(json.code).toBe(0);
    expect(JSON.parse(json.stdout)).toMatchObject({
      ok: true,
      change: "my-change",
      id: "Q2",
      file: QUESTIONS,
    });
    expect(block(read(dir, QUESTIONS) ?? "", "Q2").owner).toBe("human:smi");
  });

  it("refuses the reserved and unknown categories", async () => {
    // spec: specfold-questions#reserved-category-refused
    const dir = repo();
    const reserved = await run(
      ["questions", "add", "my-change", "--category", "assumptions", "--question", "Review?"],
      dir,
    );
    expect(reserved.code).toBe(2);
    expect(reserved.stderr).toContain("reserved");
    expect((await add(dir, [], "colours")).code).toBe(2);
    expect(read(dir, QUESTIONS)).toBeUndefined();
  });

  it("refuses a recommendation outside the options and texts with a pipe or line break", async () => {
    // spec: specfold-questions#recommendation-outside-the-options
    const dir = repo();
    const r = await add(dir, ["--option", "a", "--option", "b", "--recommendation", "c"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("--recommendation 'c'");
    expect((await add(dir, ["--option", "a | b"])).code).toBe(2);
    expect((await add(dir, ["--option", "a\nb"])).code).toBe(2);
    expect((await add(dir, ["--task", "x"])).code).toBe(2);
    expect((await run(["questions", "add", "my-change", "--category", "naming"], dir)).code).toBe(2);
    expect(read(dir, QUESTIONS)).toBeUndefined();
    expect(
      (await run(["questions", "add", "no-such", "--category", "naming", "--question", "Q?"], dir)).code,
    ).toBe(2);
  });

  it("parks the change without touching .openspec.yaml", async () => {
    // spec: specfold-questions#parking-writes-no-marker
    const dir = repo();
    expect((await add(dir)).code).toBe(0);
    expect(read(dir, `${CHANGE}/.openspec.yaml`)).toBe(META);
    const status = JSON.parse((await run(["status", "--json"], dir)).stdout) as {
      changes: { change: string; state: string }[];
    };
    expect(status.changes.find((c) => c.change === "my-change")?.state).toBe("parked");
  });
});

describe("specfold questions list", () => {
  it("lists the open questions of all active changes, oldest first", async () => {
    // spec: specfold-questions#inbox-across-changes
    const dir = repo("a-first", "b-second");
    writeFileSync(
      join(dir, "openspec/changes/a-first/questions.md"),
      `# Questions\n\n${section("Q1", "2026-11-30T11:00:00+01:00")}`,
    );
    writeFileSync(
      join(dir, "openspec/changes/b-second/questions.md"),
      `# Questions\n\n${section("Q1", "2026-11-30T10:00:00+01:00")}`,
    );
    const r = await run(["questions", "list"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout.indexOf("b-second Q1")).toBeGreaterThanOrEqual(0);
    expect(r.stdout.indexOf("b-second Q1")).toBeLessThan(r.stdout.indexOf("a-first Q1"));
    expect(r.stdout).toContain("a (recommended) | b");
    const json = JSON.parse((await run(["questions", "list", "--json"], dir)).stdout) as {
      questions: { change: string; id: string }[];
    };
    expect(json.questions.map((q) => q.change)).toEqual(["b-second", "a-first"]);
    expect(json.questions[0]).toEqual({
      change: "b-second",
      id: "Q1",
      category: "naming",
      question: "Name Q1?",
      options: ["a", "b"],
      recommendation: "a",
      owner: "user",
      task: "1.1",
      askedAt: "2026-11-30T10:00:00+01:00",
    });
    const one = await run(["questions", "list", "a-first"], dir);
    expect(one.stdout).toContain("a-first Q1");
    expect(one.stdout).not.toContain("b-second");
  });

  it("leaves answered questions out", async () => {
    // spec: specfold-questions#answered-questions-left-out
    const dir = repo();
    writeFileSync(join(dir, QUESTIONS), `# Questions\n\n${section("Q1", "2026-11-30T10:00:00+01:00", "a")}`);
    const r = await run(["questions", "list"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("no open questions\n");
  });

  it("reports a malformed file and still lists the other changes", async () => {
    // spec: specfold-questions#malformed-file-in-the-inbox
    const dir = repo("a", "b");
    writeFileSync(join(dir, "openspec/changes/a/questions.md"), "# Questions\n\n## Q2\n");
    writeFileSync(
      join(dir, "openspec/changes/b/questions.md"),
      `# Questions\n\n${section("Q1", "2026-11-30T10:00:00+01:00")}`,
    );
    const r = await run(["questions", "list", "--json"], dir);
    expect(r.code).toBe(1);
    const json = JSON.parse(r.stdout) as {
      ok: boolean;
      errors: { file: string; line: number }[];
      questions: { change: string }[];
    };
    expect(json.ok).toBe(false);
    expect(json.errors[0]).toMatchObject({ file: "openspec/changes/a/questions.md", line: 3 });
    expect(json.questions.map((q) => q.change)).toEqual(["b"]);
    const text = await run(["questions", "list"], dir);
    expect(text.code).toBe(1);
    expect(text.stdout).toContain("openspec/changes/a/questions.md:3");
  });

  it("lists the open questions of an archived change", async () => {
    // spec: specfold-questions#questions-of-an-archived-change
    const dir = repo("other");
    const archived = join(dir, "openspec/changes/archive/2026-12-02-my-change");
    mkdirSync(archived, { recursive: true });
    writeFileSync(
      join(archived, "questions.md"),
      `# Questions\n\n${section("Q1", "2026-11-30T10:00:00+01:00")}`,
    );
    const r = await run(["questions", "list", "my-change", "--json"], dir);
    expect(r.code).toBe(0);
    const json = JSON.parse(r.stdout) as { questions: { change: string; id: string }[] };
    expect(json.questions.map((q) => [q.change, q.id])).toEqual([["my-change", "Q1"]]);
    expect((await run(["questions", "list"], dir)).stdout).toBe("no open questions\n");
  });
});

const BRIEF = `${CHANGE}/brief.md`;

/** A brief whose Decisions table runs from Q1 to Q17, followed by another section. */
function brief(): string {
  const rows = Array.from(
    { length: 17 },
    (_, i) => `| Q${i + 1} | Question ${i + 1}? | Answer ${i + 1} | user |`,
  );
  return `# Brief\n\n## Wish\n\nA wish.\n\n## Decisions\n\n| # | Question | Answer | Source |\n| --- | --- | --- | --- |\n${rows.join("\n")}\n\n## Out of scope\n\nNothing.\n`;
}

/** A change with the brief above and the question `Q1`, answered when `answer` is given. */
function answerRepo(answer?: string): string {
  const dir = repo();
  writeFileSync(join(dir, BRIEF), brief());
  writeFileSync(join(dir, QUESTIONS), `# Questions\n\n${section("Q1", "2026-11-30T10:00:00+01:00", answer)}`);
  return dir;
}

describe("specfold questions answer", () => {
  it("refuses an answer with a pipe or a line break", async () => {
    // spec: specfold-questions#pipe-in-an-answer
    const dir = answerRepo();
    const before = [read(dir, QUESTIONS), read(dir, BRIEF)];
    const r = await run(["questions", "answer", "my-change", "Q1", "undici | fetch"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("'|'");
    expect((await run(["questions", "answer", "my-change", "Q1", "a\nb"], dir)).code).toBe(2);
    expect([read(dir, QUESTIONS), read(dir, BRIEF)]).toEqual(before);
  });

  it("stores the answer, adds the next Decisions row and un-parks the change", async () => {
    // spec: specfold-questions#answer-un-parks-the-change
    const dir = answerRepo();
    const r = await run(["questions", "answer", "my-change", "Q1", "node fetch"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Q18");
    expect(r.stdout).toContain("no longer parked");
    const q1 = block(read(dir, QUESTIONS) ?? "", "Q1");
    expect(q1.answer).toBe("node fetch");
    expect(typeof q1.answered_at).toBe("string");
    const lines = (read(dir, BRIEF) ?? "").split("\n");
    const at = lines.indexOf("| Q18 | Name Q1? | node fetch | user |");
    expect(at).toBe(lines.indexOf("| Q17 | Question 17? | Answer 17 | user |") + 1);
    expect(lines[at + 1]).toBe("");
    const status = JSON.parse((await run(["status", "--json"], dir)).stdout) as {
      changes: { change: string; state: string }[];
    };
    expect(status.changes.find((c) => c.change === "my-change")?.state).not.toBe("parked");
    const findings = checkBrief(dir, join(dir, CHANGE), "my-change", false);
    expect(findings.filter((f) => f.rule === "B4")).toEqual([]);
  });

  it("refuses a question that is already answered", async () => {
    // spec: specfold-questions#question-answered-twice
    const dir = answerRepo("node fetch");
    const before = [read(dir, QUESTIONS), read(dir, BRIEF)];
    const r = await run(["questions", "answer", "my-change", "Q1", "undici"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("already answered");
    expect([read(dir, QUESTIONS), read(dir, BRIEF)]).toEqual(before);
  });

  it("refuses an unknown question id and a brief without a Decisions table", async () => {
    // spec: specfold-questions#unknown-question-id
    const dir = answerRepo();
    const r = await run(["questions", "answer", "my-change", "Q9", "yes"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Q9");
    writeFileSync(join(dir, BRIEF), "# Brief\n\n## Wish\n\nA wish.\n");
    const before = read(dir, QUESTIONS);
    expect((await run(["questions", "answer", "my-change", "Q1", "yes"], dir)).code).toBe(2);
    expect(read(dir, QUESTIONS)).toBe(before);
  });
});
