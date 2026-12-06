import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { checkReady } from "../src/change/ready.ts";
import { renderEntry } from "../src/questions/files.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, gateRepo, git, linkOpenspec, readyChange, write } from "./gate-helpers.ts";
import { run } from "./helpers.ts";

const META = "openspec/changes/demo/.openspec.yaml";
const TASKS = "openspec/changes/demo/tasks.md";
const QUESTIONS = "openspec/changes/demo/questions.md";
const AT = "2026-11-30T10:00:00+01:00";
const MARKER = "x-ready: { by: human:samiuens, at: 2026-11-30T09:00:00Z }\n";
const ANSWERED = "node fetch";

/** A `questions.md` with one question per `[id, answer]`; a `null` answer leaves it open. */
const questionsFile = (...entries: [string, string | null][]) =>
  `# Questions\n\n${entries
    .map(([id, answer]) =>
      renderEntry({
        id,
        category: "runtime-dependency",
        question: `Which HTTP client for ${id}?`,
        options: ["node fetch", "undici"],
        recommendation: "node fetch",
        owner: "user",
        task: "none",
        askedAt: AT,
        answer,
        answeredAt: answer === null ? null : AT,
      }),
    )
    .join("\n")}`;

/** A git repository holding the ready `demo` change, planned against `main`, with `origin/main` and the kit's OpenSpec. */
function readyRepo(files: Record<string, string> = {}): string {
  const root = gateRepo();
  linkOpenspec(root);
  commit(root, { ...readyChange(), ...files }, "plan demo");
  git(root, "update-ref", "refs/remotes/origin/main", "main");
  return root;
}

const withBase = (root: string) => {
  const base = git(root, "rev-parse", "main").trim();
  write(root, META, `${readFileSync(join(root, META), "utf8")}x-base: ${base}\n`);
  return base;
};

const rules = (root: string) => checkReady(requireConfig(root), "demo").map((f) => f.rule);
const meta = (root: string) => parse(readFileSync(join(root, META), "utf8")) as Record<string, unknown>;
const replaceIn = (root: string, rel: string, from: string, to: string) => {
  const text = readFileSync(join(root, rel), "utf8");
  if (!text.includes(from)) throw new Error(`${rel} does not contain ${from}`);
  write(root, rel, text.replace(from, to));
};

describe("change check --ready", () => {
  // spec: specfold-change-check#ready-change
  it("passes a change that meets every criterion", async () => {
    const root = readyRepo();
    const base = git(root, "rev-parse", "main").trim();
    git(root, "checkout", "-q", "main");
    commit(root, { "src/billing/pay.ts": "export const pay = 1;\n" }, "unrelated merge");
    git(root, "update-ref", "refs/remotes/origin/main", "main");
    git(root, "checkout", "-q", "work");
    write(root, META, `${readFileSync(join(root, META), "utf8")}x-base: ${base}\n${MARKER}`);
    expect(rules(root)).toEqual([]);
    const result = await run(["change", "check", "demo", "--ready"], root);
    expect(result.stdout).toContain("0 errors");
    expect(result.code).toBe(0);
  });

  it("R7: only warns when there is no default branch to compare against", async () => {
    const root = readyRepo();
    withBase(root);
    write(root, META, `${readFileSync(join(root, META), "utf8")}${MARKER}`);
    git(root, "update-ref", "-d", "refs/remotes/origin/main");
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings).toEqual([expect.objectContaining({ rule: "R7", severity: "warning", file: META })]);
    const result = await run(["change", "check", "demo", "--ready"], root);
    expect(result.stdout).toContain("0 errors, 1 warning");
    expect(result.code).toBe(0);
  });

  // spec: specfold-change-check#each-missing-criterion-reported
  it("reports each missing criterion", async () => {
    const root = readyRepo();
    write(root, META, "schema: specfold\n");
    const result = await run(["change", "check", "demo", "--ready", "--json"], root);
    const out = JSON.parse(result.stdout) as { ok: boolean; findings: { rule: string }[] };
    expect(out.ok).toBe(false);
    expect(out.findings.map((f) => f.rule)).toEqual(expect.arrayContaining(["R3", "R4"]));
    expect(result.code).toBe(1);
  });

  // spec: specfold-change-check#strict-validation-fails
  it("R1: reports a failing strict validation", () => {
    const root = readyRepo();
    withBase(root);
    replaceIn(
      root,
      "openspec/changes/demo/specs/guest-checkout/spec.md",
      "#### Scenario: Guest pays without account\n- **WHEN** a guest pays\n- **THEN** no account is created\n",
      "",
    );
    replaceIn(root, TASKS, "scenarios: [guest-checkout#guest-pays-without-account]", "scenarios: []");
    replaceIn(root, TASKS, "scenario guest-checkout#guest-pays-without-account passes", "`npm test` passes");
    expect(rules(root)).toEqual(["R1"]);
  });

  // spec: specfold-change-check#prose-only-done-criterion
  it("R2: reports a done criterion without a command or scenario id", () => {
    const root = readyRepo();
    withBase(root);
    replaceIn(root, TASKS, "`npm test -- mail` passes", "it works");
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings).toEqual([expect.objectContaining({ rule: "R2", task: "2.1", file: TASKS })]);
  });

  // spec: specfold-change-check#scenario-id-as-done-criterion
  it("R2: accepts a known scenario id, but not an unknown one", () => {
    const root = readyRepo();
    withBase(root);
    expect(rules(root)).toEqual([]);
    replaceIn(
      root,
      TASKS,
      "guest-checkout#guest-pays-without-account passes",
      "guest-checkout#guest-pays-twice passes",
    );
    expect(checkReady(requireConfig(root), "demo").map((f) => [f.rule, f.task])).toEqual([["R2", "1.1"]]);
  });

  // spec: specfold-change-check#unknown-dependency
  it("R3: reports a dependency that names no change", () => {
    const root = readyRepo();
    withBase(root);
    replaceIn(root, META, "x-depends-on: []", "x-depends-on: [add-nothing]");
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings.map((f) => f.rule)).toEqual(["R3"]);
    expect(findings[0]?.message).toContain("add-nothing");
  });

  // spec: specfold-change-check#archived-dependency
  it("R3: accepts an archived dependency and reports a cycle", () => {
    const root = readyRepo({
      "openspec/changes/archive/2026-11-01-add-receipts/proposal.md": "# Proposal\n",
      "openspec/changes/other/.openspec.yaml": "schema: specfold\nx-depends-on: [demo]\n",
    });
    withBase(root);
    replaceIn(root, META, "x-depends-on: []", "x-depends-on: [add-receipts]");
    expect(rules(root)).toEqual([]);
    replaceIn(root, META, "x-depends-on: [add-receipts]", "x-depends-on: [add-receipts, other]");
    expect(checkReady(requireConfig(root), "demo").map((f) => f.message)).toEqual([
      "'x-depends-on' leads back to 'demo'",
    ]);
  });

  // spec: specfold-change-check#base-not-in-history
  it("R4: reports a base that HEAD does not contain", () => {
    const root = readyRepo();
    git(root, "checkout", "-q", "-b", "elsewhere", "main");
    commit(root, { "src/other.ts": "export const other = 1;\n" }, "elsewhere");
    const foreign = git(root, "rev-parse", "HEAD").trim();
    git(root, "checkout", "-q", "work");
    write(root, META, `${readFileSync(join(root, META), "utf8")}x-base: ${foreign}\n`);
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings.map((f) => f.rule)).toEqual(["R4"]);
    expect(findings[0]?.message).toContain(foreign);
  });

  // spec: specfold-change-check#loosening-personal-override
  it("R5: reports a personal override that loosens the frame", () => {
    const root = readyRepo();
    withBase(root);
    write(root, ".specfold/local.yaml", "autonomy:\n  level: broad\n");
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings).toEqual([expect.objectContaining({ rule: "R5", file: ".specfold/local.yaml" })]);
  });

  // spec: specfold-change-check#open-question-blocks-ready
  it("R6: reports each open question by id", async () => {
    const root = readyRepo();
    withBase(root);
    write(root, QUESTIONS, questionsFile(["Q1", ANSWERED], ["Q2", null]));
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings).toEqual([
      expect.objectContaining({ rule: "R6", file: QUESTIONS, message: expect.stringContaining("Q2") }),
    ]);
    const result = await run(["change", "check", "demo", "--ready"], root);
    expect(result.stdout).toContain("Q2");
    expect(result.code).toBe(1);
  });

  // spec: specfold-change-check#answered-questions-pass
  it("R6: passes when every question has an answer", () => {
    const root = readyRepo();
    withBase(root);
    write(root, QUESTIONS, questionsFile(["Q1", ANSWERED], ["Q2", "undici"]));
    expect(rules(root)).toEqual([]);
  });

  it("R6: reports a malformed questions.md", () => {
    const root = readyRepo();
    withBase(root);
    write(root, QUESTIONS, "# Questions\n\n## Q1\n\nno block\n");
    const findings = checkReady(requireConfig(root), "demo");
    expect(findings).toEqual([expect.objectContaining({ rule: "R6", file: QUESTIONS, line: 3 })]);
  });

  // spec: specfold-change-check#marking-a-ready-change
  it("--mark records the merge base and the marker", async () => {
    const root = readyRepo();
    const base = git(root, "rev-parse", "main").trim();
    const result = await run(["change", "check", "demo", "--ready", "--mark", "--by", "human:alice"], root);
    expect(result.stdout).toContain("marked demo ready (by human:alice)");
    expect(result.code).toBe(0);
    const written = meta(root);
    expect(written["x-base"]).toBe(base);
    expect(written["x-ready"]).toEqual({
      by: "human:alice",
      at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*[+-]\d{2}:\d{2}$/),
    });
    expect(written.schema).toBe("specfold");
    expect(written["x-depends-on"]).toEqual([]);
  });

  // spec: specfold-change-check#marker-readable-by-yaml-1-1-parsers
  it("--mark quotes the marker's values", async () => {
    const root = readyRepo();
    expect(
      (await run(["change", "check", "demo", "--ready", "--mark", "--by", "human:alice"], root)).code,
    ).toBe(0);
    expect(readFileSync(join(root, META), "utf8")).toMatch(
      /^x-ready: \{ by: "human:alice", at: "\d{4}-\d{2}-\d{2}T[^"]+[+-]\d{2}:\d{2}" \}$/m,
    );
  });

  // spec: specfold-change-check#marking-a-change-that-is-not-ready
  it("--mark writes nothing for a change that is not ready", async () => {
    const root = readyRepo();
    replaceIn(root, TASKS, "`npm test -- mail` passes", "it works");
    const before = readFileSync(join(root, META), "utf8");
    const result = await run(["change", "check", "demo", "--ready", "--mark"], root);
    expect(result.stdout).toContain("not marked");
    expect(result.code).toBe(1);
    expect(readFileSync(join(root, META), "utf8")).toBe(before);
  });
});
