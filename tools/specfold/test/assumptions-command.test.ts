import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
