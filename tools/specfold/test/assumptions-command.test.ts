import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { run, tempDir } from "./helpers.ts";

const BASE = 'types: [Term, Decision]\nsource_globs: ["src/**"]\n';
const CHANGE = "openspec/changes/my-change";
const LOG = `${CHANGE}/assumptions.md`;

function repo(autonomy = "autonomy:\n  level: balanced\n"): string {
  const dir = tempDir();
  writeFileSync(join(dir, "specfold.yaml"), BASE + autonomy);
  mkdirSync(join(dir, CHANGE), { recursive: true });
  return dir;
}

const read = (dir: string, file: string) =>
  existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : undefined;

const add = (dir: string, category = "naming", extra: string[] = []) =>
  run(
    [
      "assumptions",
      "add",
      "my-change",
      "--category",
      category,
      "--question",
      "Name of the new flag?",
      "--choice",
      "dry-run",
      "--reason",
      "matches gate",
      ...extra,
    ],
    dir,
  );

/** The parsed `yaml` block of section `## <id>` in a log file. */
function block(text: string, id: string): Record<string, unknown> {
  const match = new RegExp(`^## ${id}\\n\\n\`\`\`yaml\\n([\\s\\S]*?)\`\`\`$`, "m").exec(text);
  if (!match?.[1]) throw new Error(`no section ${id}`);
  return parse(match[1]) as Record<string, unknown>;
}

describe("specfold assumptions add", () => {
  it("writes the first assumption into a new file", async () => {
    // spec: specfold-questions#first-assumption-written
    const dir = repo();
    const r = await add(dir);
    expect(r.code).toBe(0);
    const text = read(dir, LOG) ?? "";
    expect(text.startsWith("# Assumptions\n")).toBe(true);
    expect(Object.keys(block(text, "A1"))).toEqual([
      "category",
      "question",
      "choice",
      "reason",
      "task",
      "at",
    ]);
    expect(block(text, "A1").task).toBe("none");
  });

  it("logs a decided assumption with its task", async () => {
    // spec: specfold-questions#decided-assumption-logged
    const dir = repo();
    const r = await add(dir, "naming", ["--task", "2.1"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("A1");
    expect(block(read(dir, LOG) ?? "", "A1")).toMatchObject({
      category: "naming",
      question: "Name of the new flag?",
      choice: "dry-run",
      reason: "matches gate",
      task: "2.1",
    });
    const json = await add(dir, "naming", ["--json"]);
    expect(json.code).toBe(0);
    expect(JSON.parse(json.stdout)).toMatchObject({ ok: true, change: "my-change", id: "A2" });
  });

  it("refuses an unknown category", async () => {
    // spec: specfold-questions#unknown-category-in-an-assumption
    const dir = repo();
    await add(dir);
    const before = read(dir, LOG);
    const r = await add(dir, "colours");
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("colours");
    expect(read(dir, LOG)).toBe(before);
  });

  it("refuses a parked category and names questions add", async () => {
    // spec: specfold-questions#parked-category-refused
    const dir = repo();
    const r = await add(dir, "runtime-dependency");
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("specfold questions add");
    expect(read(dir, LOG)).toBeUndefined();
  });

  it("refuses a category the frame asks live", async () => {
    // spec: specfold-questions#ask-category-refused
    const dir = repo("autonomy:\n  level: off\n");
    const r = await add(dir, "naming", ["--json"]);
    expect(r.code).toBe(1);
    const out = JSON.parse(r.stdout);
    expect(out).toMatchObject({ ok: false, effect: "ask" });
    expect(out.message).toMatch(/ask the user live/i);
    expect(read(dir, LOG)).toBeUndefined();
  });

  it("refuses multi-line texts, a missing option, a bad task and an unknown change", async () => {
    const dir = repo();
    const multi = await run(
      [
        "assumptions",
        "add",
        "my-change",
        "--category",
        "naming",
        "--question",
        "a\nb",
        "--choice",
        "c",
        "--reason",
        "d",
      ],
      dir,
    );
    expect(multi.code).toBe(2);
    const missing = await run(
      ["assumptions", "add", "my-change", "--category", "naming", "--question", "q"],
      dir,
    );
    expect(missing.code).toBe(2);
    expect(missing.stderr).toContain("--choice");
    expect((await add(dir, "naming", ["--task", "2"])).code).toBe(2);
    const unknown = await run(
      [
        "assumptions",
        "add",
        "other",
        "--category",
        "naming",
        "--question",
        "q",
        "--choice",
        "c",
        "--reason",
        "r",
      ],
      dir,
    );
    expect(unknown.code).toBe(2);
    expect(read(dir, LOG)).toBeUndefined();
  });

  it("exits with 1 naming the errors of the change's frame", async () => {
    const dir = repo();
    writeFileSync(join(dir, CHANGE, "brief.md"), "## Wish\n\nx\n\n## Agent latitude\n\ndecide: [security]\n");
    const r = await add(dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain(`${CHANGE}/brief.md`);
    expect(read(dir, LOG)).toBeUndefined();
  });
});

describe("assumption limit", () => {
  const QUESTIONS = `${CHANGE}/questions.md`;
  const limited = () => repo("autonomy:\n  level: balanced\n  max_assumptions: 2\n");

  it("refuses the assumption past the limit and parks the change with a review question", async () => {
    // spec: specfold-questions#limit-reached
    const dir = limited();
    expect((await add(dir)).code).toBe(0);
    expect((await add(dir)).code).toBe(0);
    const before = read(dir, LOG);
    const r = await add(dir, "naming", ["--json"]);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false, review: "Q1" });
    expect(read(dir, LOG)).toBe(before);
    expect(before).not.toContain("## A3");
    const q = block(read(dir, QUESTIONS) ?? "", "Q1");
    expect(q).toMatchObject({
      category: "assumptions",
      owner: "user",
      task: "none",
      covers: "A2",
      options: ["continue", "revise"],
      recommendation: null,
      answer: null,
      answered_at: null,
    });
    expect(q.question).toContain("A1");
    expect(q.question).toContain("A2");
  });

  it("adds no second review question while one is open", async () => {
    // spec: specfold-questions#review-question-already-open
    const dir = limited();
    await add(dir);
    await add(dir);
    await add(dir);
    const before = read(dir, QUESTIONS);
    const r = await add(dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("Q1");
    expect(read(dir, QUESTIONS)).toBe(before);
  });

  it("restarts the count once the review question is answered", async () => {
    // spec: specfold-questions#count-restarts-after-the-review
    const dir = limited();
    await add(dir);
    await add(dir);
    await add(dir);
    const path = join(dir, QUESTIONS);
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace(
        "answer: null\nanswered_at: null",
        "answer: continue\nanswered_at: 2026-11-30T10:00:00+01:00",
      ),
    );
    const r = await add(dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("A3");
    const text = read(dir, LOG) ?? "";
    for (const id of ["A1", "A2", "A3"]) expect(text).toContain(`## ${id}\n`);
    expect((await add(dir)).code).toBe(0);
    const again = await add(dir);
    expect(again.code).toBe(1);
    const q2 = block(read(dir, QUESTIONS) ?? "", "Q2");
    expect(q2).toMatchObject({ category: "assumptions", covers: "A4" });
    expect(q2.question).toContain("A3, A4");
    expect(q2.question).not.toContain("A1");
  });

  it("stops with an environment error when questions.md is malformed", async () => {
    const dir = limited();
    writeFileSync(join(dir, QUESTIONS), "# Questions\n\n## Q2\n");
    const r = await add(dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain(`${QUESTIONS}:3`);
    expect(read(dir, LOG)).toBeUndefined();
  });
});

describe("specfold assumptions list", () => {
  it("prints the assumptions as JSON in file order", async () => {
    // spec: specfold-questions#assumptions-as-json
    const dir = repo();
    await add(dir);
    await add(dir, "refactor");
    const r = await run(["assumptions", "list", "my-change", "--json"], dir);
    expect(r.code).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out).toMatchObject({ ok: true, change: "my-change" });
    expect(out.assumptions.map((a: { id: string }) => a.id)).toEqual(["A1", "A2"]);
    expect(Object.keys(out.assumptions[0]).sort()).toEqual(
      ["at", "category", "choice", "id", "question", "reason", "task"].sort(),
    );
  });

  it("prints the PR section with one item per assumption", async () => {
    // spec: specfold-questions#pr-section-with-assumptions
    const dir = repo();
    await add(dir, "naming", ["--task", "2.1"]);
    const r = await run(["assumptions", "list", "my-change", "--markdown"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout.startsWith("## Assumptions\n")).toBe(true);
    const items = r.stdout.split("\n").filter((l) => l.startsWith("- "));
    expect(items).toHaveLength(1);
    for (const part of ["A1", "naming", "2.1", "Name of the new flag?", "dry-run", "matches gate"])
      expect(items[0]).toContain(part);
  });

  it("prints none in the PR section without assumptions", async () => {
    // spec: specfold-questions#pr-section-without-assumptions
    const r = await run(["assumptions", "list", "my-change", "--markdown"], repo());
    expect(r.code).toBe(0);
    expect(r.stdout.split("\n").filter((l) => l !== "")).toEqual(["## Assumptions", "none"]);
  });

  it("prints one text line per assumption, or no assumptions", async () => {
    const dir = repo();
    expect((await run(["assumptions", "list", "my-change"], dir)).stdout).toBe("no assumptions\n");
    await add(dir, "naming", ["--task", "2.1"]);
    const r = await run(["assumptions", "list", "my-change"], dir);
    expect(r.stdout).toMatch(/^A1 +naming +2\.1 +Name of the new flag\? -> dry-run$/m);
  });

  it("refuses --json with --markdown and reports a malformed file", async () => {
    const dir = repo();
    expect((await run(["assumptions", "list", "my-change", "--json", "--markdown"], dir)).code).toBe(2);
    writeFileSync(join(dir, LOG), "# Assumptions\n\n## A2\n");
    const r = await run(["assumptions", "list", "my-change", "--json"], dir);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false, errors: [{ file: LOG, line: 3 }] });
  });
  it("reads the assumptions of an archived change", async () => {
    // spec: specfold-questions#assumptions-after-the-archive
    const dir = repo();
    await add(dir);
    mkdirSync(join(dir, "openspec/changes/archive"));
    renameSync(join(dir, CHANGE), join(dir, "openspec/changes/archive/2026-12-02-my-change"));
    const r = await run(["assumptions", "list", "my-change", "--markdown"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout.startsWith("## Assumptions\n")).toBe(true);
    expect(r.stdout).toContain("**A1**");
    const json = JSON.parse((await run(["assumptions", "list", "my-change", "--json"], dir)).stdout);
    expect(json).toMatchObject({ ok: true, change: "my-change" });
  });

  it("never writes into an archived change", async () => {
    // spec: specfold-questions#no-writing-into-the-archive
    const dir = repo();
    const archived = "openspec/changes/archive/2026-12-02-my-change";
    mkdirSync(join(dir, "openspec/changes/archive"));
    renameSync(join(dir, CHANGE), join(dir, archived));
    const r = await add(dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("unknown change 'my-change'");
    expect(read(dir, `${archived}/assumptions.md`)).toBeUndefined();
  });

  it("names every folder of a change archived twice", async () => {
    // spec: specfold-questions#archived-twice
    const dir = repo();
    mkdirSync(join(dir, "openspec/changes/archive/2026-12-01-my-change"), { recursive: true });
    renameSync(join(dir, CHANGE), join(dir, "openspec/changes/archive/2026-12-02-my-change"));
    const r = await run(["assumptions", "list", "my-change"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("openspec/changes/archive/2026-12-01-my-change/");
    expect(r.stderr).toContain("openspec/changes/archive/2026-12-02-my-change/");
  });
});
