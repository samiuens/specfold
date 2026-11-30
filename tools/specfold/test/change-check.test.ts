import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPlannedChange } from "../src/change/command.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, gateRepo, git, linkOpenspec, readyChange } from "./gate-helpers.ts";
import { run, tempDir } from "./helpers.ts";

const META = "openspec/changes/demo/.openspec.yaml";
const MARKER = "x-ready: { by: human:samiuens, at: 2026-11-30T09:00:00Z }\n";

/** A repository on `work` with the ready `demo` change planned against `main`, with `origin/main`; returns the base. */
function plannedRepo(marked: boolean): { root: string; base: string } {
  const root = gateRepo();
  linkOpenspec(root);
  const base = git(root, "rev-parse", "main").trim();
  const plan = readyChange();
  plan[META] += `x-base: ${base}\n${marked ? MARKER : ""}`;
  commit(root, plan, "plan demo");
  git(root, "update-ref", "refs/remotes/origin/main", "main");
  return { root, base };
}

/** Commits `files` on `main` as a merge would bring them and points `origin/main` at it. */
function mergeOnMain(root: string, files: Record<string, string>): void {
  git(root, "checkout", "-q", "main");
  commit(root, files, "merged");
  git(root, "update-ref", "refs/remotes/origin/main", "main");
  git(root, "checkout", "-q", "work");
}

const CHANGE = "openspec/changes/demo";

function mutate(repo: string, file: string, from: string, to: string): void {
  const path = join(repo, CHANGE, file);
  const text = readFileSync(path, "utf8");
  if (!text.includes(from)) throw new Error(`${file} does not contain ${from}`);
  writeFileSync(path, text.replace(from, to));
}

describe("change check: command", () => {
  // spec: specfold-change-check#clean-change
  it("exits with 0 for a valid change", async () => {
    const result = await run(["change", "check", "demo"], tempDir("change"));
    expect(result).toMatchObject({ code: 0, stdout: "change check demo: 0 errors, 0 warnings\n" });
  });

  // spec: specfold-change-check#unknown-change
  it("exits with 2 for an unknown change", async () => {
    const result = await run(["change", "check", "missing-change"], tempDir("change"));
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("unknown change 'missing-change'");
  });

  it("rejects missing or malformed arguments", async () => {
    const repo = tempDir("change");
    for (const argv of [
      ["change"],
      ["change", "lint", "demo"],
      ["change", "check"],
      ["change", "check", "a", "b"],
    ])
      expect((await run(argv, repo)).code, argv.join(" ")).toBe(2);
  });

  // spec: specfold-change-check#mark-without-ready
  it("refuses --mark without --ready, and --by without --mark", async () => {
    const repo = tempDir("change");
    for (const argv of [
      ["change", "check", "demo", "--mark"],
      ["change", "check", "demo", "--ready", "--by", "human:alice"],
    ]) {
      const result = await run(argv, repo);
      expect(result.code, argv.join(" ")).toBe(2);
      expect(result.stderr).toContain("--");
    }
  });

  // spec: specfold-change-check#json-output
  it("prints findings as JSON with the file relative to the repository", async () => {
    const repo = tempDir("change");
    mutate(
      repo,
      "brief.md",
      "## Confirmation\n\nconfirmed_by: human:samiuens\nconfirmed_at: 2026-10-26T10:00:00+01:00\n",
      "",
    );
    const result = await run(["change", "check", "demo", "--json"], repo);
    expect(result.code).toBe(1);
    const out = JSON.parse(result.stdout);
    expect(out).toMatchObject({ ok: false, change: "demo", errors: 1, warnings: 0 });
    expect(out.findings).toEqual([
      expect.objectContaining({
        rule: "B1",
        severity: "error",
        file: `${CHANGE}/brief.md`,
        group: null,
        task: null,
      }),
    ]);
  });

  // spec: specfold-change-check#tasks-error-fails-change-check
  it("includes tasks findings and fails on a tasks error", async () => {
    const repo = tempDir("change");
    mutate(repo, "tasks.md", "files: [src/mail/**]", "files: [src/mail/**]\ndepends: [3]");
    const result = await run(["change", "check", "demo"], repo);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe(
      `${CHANGE}/tasks.md:15 T4 groups 2, 3 depend on each other in a cycle\nchange check demo: 1 error, 0 warnings\n`,
    );
  });

  it("orders findings by file and accepts the short brief of a skip_specs change", async () => {
    const repo = tempDir("change");
    writeFileSync(join(repo, CHANGE, ".openspec.yaml"), "schema: specfold\nskip_specs: true\n");
    mutate(repo, "brief.md", "## Out of scope\n\n- Refunds\n\n", "");
    mutate(repo, "knowledge.md", "path: capabilities/guest-checkout.md", "path: capabilities/other.md");
    expect((await run(["change", "check", "demo"], repo)).code).toBe(0);
    writeFileSync(join(repo, CHANGE, ".openspec.yaml"), "schema: specfold\n");
    const out = JSON.parse((await run(["change", "check", "demo", "--json"], repo)).stdout);
    expect(out.findings.map((f: { rule: string }) => f.rule)).toEqual(["B1", "K5"]);
  });

  it("checks only the brief of a change without tasks.md", () => {
    const repo = tempDir("change");
    const planned = () => checkPlannedChange(requireConfig(repo), join(repo, "knowledge"), "demo");
    rmSync(join(repo, CHANGE, "knowledge.md"));
    expect(planned().map((f) => f.rule)).toEqual(["K0"]);
    rmSync(join(repo, CHANGE, "tasks.md"));
    expect(planned()).toEqual([]);
    mutate(repo, "brief.md", "confirmed_by: human:samiuens", "confirmed_by:");
    expect(planned().map((f) => f.rule)).toEqual(["B2"]);
  });

  // spec: specfold-change-check#clone-without-origin
  it("prints the R7 warning and passes without origin/HEAD or origin/main", async () => {
    const { root } = plannedRepo(true);
    git(root, "update-ref", "-d", "refs/remotes/origin/main");
    const result = await run(["change", "check", "demo", "--ready"], root);
    expect(result.stdout).toMatch(
      new RegExp(`^${META} R7 cannot check for merges since x-base: no origin/HEAD or origin/main`),
    );
    expect(result.stdout).toContain("change check demo: 0 errors, 1 warning\n");
    expect(result.code).toBe(0);
  });

  it("checks R7 on a change being marked, though it carries no x-ready yet", async () => {
    const { root } = plannedRepo(false);
    mergeOnMain(root, { "src/mail/send.ts": "export const send = 1;\n" });
    expect((await run(["change", "check", "demo", "--ready"], root)).code).toBe(0);
    const result = await run(["change", "check", "demo", "--ready", "--mark"], root);
    expect(result.stdout).toContain(" R7 src/mail/send.ts changed on");
    expect(result.stdout).toContain(`not marked: demo is not ready`);
    expect(result.code).toBe(1);
  });
});
