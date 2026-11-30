import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkRefresh } from "../src/change/refresh.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, gateRepo, git, linkOpenspec, readyChange } from "./gate-helpers.ts";
import { run } from "./helpers.ts";

const META = "openspec/changes/demo/.openspec.yaml";
const TASKS = "openspec/changes/demo/tasks.md";
const KNOWLEDGE = "openspec/changes/demo/knowledge.md";
const GUEST_ORDERS_OP =
  "  - op: create\n    path: decisions/guest-orders.md\n    type: Decision\n    summary: Why guests order without an account.\nempty_reason";
const MARKER = "x-ready: { by: human:samiuens, at: 2026-11-30T09:00:00Z }\n";

interface Plan {
  /** Files beside the ready `demo` change, or replacing its own. */
  files?: Record<string, string>;
  /** Whether `.openspec.yaml` carries `x-ready`. */
  marked?: boolean;
  /** Rewrites the change's files before they are committed. */
  edit?: (files: Record<string, string>) => void;
}

/** A repository on `work` with the ready `demo` change planned against `main`, returning the base. */
function planned({ files = {}, marked = true, edit }: Plan = {}): { root: string; base: string } {
  const root = gateRepo(files);
  const base = git(root, "rev-parse", "main").trim();
  const plan = readyChange();
  plan[META] += `x-base: ${base}\n${marked ? MARKER : ""}`;
  edit?.(plan);
  commit(root, plan, "plan demo");
  return { root, base };
}

/** Commits `files` on `main` as a merge would bring them, points `origin/main` at it and returns its short id. */
function merge(root: string, files: Record<string, string>, message = "merged"): string {
  git(root, "checkout", "-q", "main");
  commit(root, files, message);
  git(root, "update-ref", "refs/remotes/origin/main", "main");
  git(root, "checkout", "-q", "work");
  return git(root, "rev-parse", "--short=7", "main").trim();
}

const replace = (files: Record<string, string>, rel: string, from: string, to: string) => {
  const text = files[rel] as string;
  if (!text.includes(from)) throw new Error(`${rel} does not contain ${from}`);
  files[rel] = text.replace(from, to);
};

const refresh = (root: string, base: string, marking = false) =>
  checkRefresh(requireConfig(root), "demo", { base, marking });

describe("ready rule R7", () => {
  // spec: specfold-change-check#merge-touches-an-owned-file
  it("reports a merge that touches an owned file, by path and commit", async () => {
    const { root, base } = planned();
    linkOpenspec(root);
    const sha = merge(root, { "src/mail/send.ts": "export const send = 1;\n" });
    const findings = refresh(root, base);
    expect(findings).toEqual([
      expect.objectContaining({ rule: "R7", severity: "error", file: "src/mail/send.ts" }),
    ]);
    expect(findings[0]?.message).toBe(
      `src/mail/send.ts changed on origin/main since x-base ${base.slice(0, 7)}: ${sha}; owned by group 2`,
    );
    const result = await run(["change", "check", "demo", "--ready"], root);
    expect(result.stdout).toContain("src/mail/send.ts");
    expect(result.stdout).toContain(sha);
    expect(result.code).toBe(1);
  });

  // spec: specfold-change-check#merge-touches-an-owned-file
  it("reports the old path of an owned file a merge moves out of the owned glob", () => {
    const { root, base } = planned({ files: { "src/mail/send.ts": "export const send = 1;\n" } });
    git(root, "checkout", "-q", "main");
    mkdirSync(join(root, "src/post"), { recursive: true });
    git(root, "mv", "src/mail/send.ts", "src/post/send.ts");
    commit(root, {}, "move send");
    git(root, "update-ref", "refs/remotes/origin/main", "main");
    git(root, "checkout", "-q", "work");
    const sha = git(root, "rev-parse", "--short=7", "main").trim();
    expect(refresh(root, base)).toEqual([
      expect.objectContaining({
        rule: "R7",
        severity: "error",
        file: "src/mail/send.ts",
        message: `src/mail/send.ts changed on origin/main since x-base ${base.slice(0, 7)}: ${sha}; owned by group 2`,
      }),
    ]);
  });

  // spec: specfold-change-check#unrelated-merge
  it("ignores a merge that touches nothing the change plans", () => {
    const { root, base } = planned();
    merge(root, { "src/billing/pay.ts": "export const pay = 1;\n" });
    expect(refresh(root, base)).toEqual([]);
  });

  // spec: specfold-change-check#started-change-not-checked
  it("skips a change with a ticked task", () => {
    const { root, base } = planned({
      edit: (plan) => replace(plan, TASKS, "- [ ] 1.1", "- [x] 1.1"),
    });
    merge(root, { "src/checkout/pay.ts": "export const pay = 1;\n" });
    expect(refresh(root, base)).toEqual([]);
  });

  // spec: specfold-change-check#unmarked-change-not-checked
  it("skips a change without x-ready unless it is being marked", () => {
    const { root, base } = planned({ marked: false });
    merge(root, { "src/mail/send.ts": "export const send = 1;\n" });
    expect(refresh(root, base)).toEqual([]);
    expect(refresh(root, base, true).map((f) => f.file)).toEqual(["src/mail/send.ts"]);
  });

  it("skips a base that is no commit", () => {
    const { root } = planned();
    merge(root, { "src/mail/send.ts": "export const send = 1;\n" });
    expect(refresh(root, "0".repeat(40))).toEqual([]);
  });

  it("warns once when there is no default branch to compare against", () => {
    const { root, base } = planned();
    expect(refresh(root, base)).toEqual([
      expect.objectContaining({
        rule: "R7",
        severity: "warning",
        file: META,
        message: "cannot check for merges since x-base: no origin/HEAD or origin/main",
      }),
    ]);
  });

  // spec: specfold-change-check#main-spec-of-a-modified-capability
  it("reports the main spec of a capability with a delta spec", () => {
    const { root, base } = planned();
    const sha = merge(root, { "openspec/specs/guest-checkout/spec.md": "# guest-checkout\n" });
    const findings = refresh(root, base);
    expect(findings.map((f) => f.file)).toEqual(["openspec/specs/guest-checkout/spec.md"]);
    expect(findings[0]?.message).toMatch(new RegExp(`: ${sha}; main spec of guest-checkout$`));
  });

  // spec: specfold-change-check#concept-in-the-knowledge-delta
  it("reports a concept the knowledge delta names", () => {
    const { root, base } = planned({
      edit: (plan) => replace(plan, KNOWLEDGE, "empty_reason", GUEST_ORDERS_OP),
    });
    merge(root, { "knowledge/decisions/guest-orders.md": "# Guest orders\n" });
    const findings = refresh(root, base);
    expect(findings.map((f) => f.file)).toEqual(["knowledge/decisions/guest-orders.md"]);
    expect(findings[0]?.message).toMatch(/; concept in knowledge\.md$/);
  });

  // spec: specfold-change-check#knowledge-group-glob-ignored
  it("ignores the Knowledge group's glob for concepts outside the delta", () => {
    const { root, base } = planned({
      edit: (plan) => replace(plan, KNOWLEDGE, "empty_reason", GUEST_ORDERS_OP),
    });
    merge(root, { "knowledge/decisions/other.md": "# Other\n" });
    expect(refresh(root, base)).toEqual([]);
  });

  it("reports one finding per path, naming every commit that touched it", () => {
    const { root, base } = planned();
    const first = merge(root, { "src/mail/send.ts": "export const send = 1;\n" });
    const second = merge(root, {
      "src/mail/send.ts": "export const send = 2;\n",
      "src/checkout/pay.ts": "export const pay = 1;\n",
    });
    const findings = refresh(root, base);
    expect(findings.map((f) => f.file)).toEqual(["src/checkout/pay.ts", "src/mail/send.ts"]);
    expect(findings[0]?.message).toMatch(new RegExp(`: ${second}; owned by group 1$`));
    expect(findings[1]?.message).toMatch(new RegExp(`: ${first}, ${second}; owned by group 2$`));
  });

  // spec: specfold-change-check#generated-index-ignored
  it("ignores generated files and the paths of refresh.ignore", () => {
    const { root, base } = planned({
      files: {
        "specfold.yaml":
          "types: [Term, Decision, Reference, Capability]\nsource_globs: ['src/**']\nrefresh:\n  ignore: [docs/commands.md]\n",
      },
      edit: (plan) => replace(plan, TASKS, "files: [src/mail/**]", "files: [src/mail/**, docs/**]"),
    });
    merge(root, {
      "knowledge/decisions/index.md": "# Decisions\n",
      "knowledge/log.md": "# Log\n",
      "docs/commands.md": "# Commands\n",
    });
    expect(refresh(root, base)).toEqual([]);
    merge(root, { "docs/workflow.md": "# Workflow\n" });
    expect(refresh(root, base).map((f) => f.file)).toEqual(["docs/workflow.md"]);
  });

  // spec: specfold-change-check#dependency-task-commit-skipped
  it("skips the task commits of a declared dependency, but not its other commits", () => {
    const { root, base } = planned({
      edit: (plan) => replace(plan, META, "x-depends-on: []", "x-depends-on: [add-mail]"),
    });
    merge(root, { "src/mail/send.ts": "export const send = 1;\n" }, "add mail\n\nTask: add-mail#2.1");
    expect(refresh(root, base)).toEqual([]);
    const sha = merge(root, { "src/mail/send.ts": "export const send = 2;\n" }, "fix mail");
    const findings = refresh(root, base);
    expect(findings.map((f) => f.file)).toEqual(["src/mail/send.ts"]);
    expect(findings[0]?.message).toContain(`: ${sha}; `);
  });

  // spec: specfold-change-check#dependency-archive-commit-skipped
  it("skips the archive commit of a declared dependency", () => {
    const { root, base } = planned({
      files: { "openspec/changes/add-mail/proposal.md": "# Proposal\n" },
      edit: (plan) => {
        replace(plan, META, "x-depends-on: []", "x-depends-on: [add-mail]");
        plan["openspec/changes/demo/specs/mail/spec.md"] = "## ADDED Requirements\n";
      },
    });
    git(root, "checkout", "-q", "main");
    mkdirSync(join(root, "openspec/changes/archive"), { recursive: true });
    git(root, "mv", "openspec/changes/add-mail", "openspec/changes/archive/2026-11-30-add-mail");
    commit(root, { "openspec/specs/mail/spec.md": "# mail\n" }, "archive add-mail");
    git(root, "update-ref", "refs/remotes/origin/main", "main");
    git(root, "checkout", "-q", "work");
    expect(refresh(root, base)).toEqual([]);
    merge(root, { "openspec/specs/mail/spec.md": "# mail, edited\n" }, "edit mail spec");
    expect(refresh(root, base).map((f) => f.file)).toEqual(["openspec/specs/mail/spec.md"]);
  });

  // spec: specfold-change-check#own-planning-commit-skipped
  it("skips a commit that touches the change's own folder or names its tasks", () => {
    const { root, base } = planned();
    merge(root, {
      [TASKS]: "# Tasks\n",
      "src/mail/send.ts": "export const send = 1;\n",
    });
    expect(refresh(root, base)).toEqual([]);
    merge(root, { "src/mail/send.ts": "export const send = 2;\n" }, "fix mail\n\nTask: demo#2.1");
    expect(refresh(root, base)).toEqual([]);
  });
});
