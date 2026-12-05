import { afterEach, describe, expect, it, vi } from "vitest";
import { planBatches } from "../src/wt/plan.ts";
import { commit, gateRepo, git, linkOpenspec, readyChange, write } from "./gate-helpers.ts";
import { run } from "./helpers.ts";

const MARK = "x-ready: { by: human:alice, at: 2026-11-30T09:00:00+01:00 }\n";

/**
 * The ready `demo` change as `name` on capability `cap`, owning `src/<name>/**`, marked ready on `base`;
 * `deps` become its `x-depends-on`.
 */
function readyAs(name: string, cap: string, base: string, deps: string[] = []): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [rel, content] of Object.entries(readyChange())) {
    if (!rel.startsWith("openspec/changes/demo/") && rel !== "test/checkout.test.ts") {
      files[rel] = content;
      continue;
    }
    let text = content
      .replaceAll("guest-checkout", cap)
      .replaceAll("src/checkout/", `src/${name}/checkout/`)
      .replaceAll("src/mail/", `src/${name}/mail/`);
    if (rel.endsWith(".openspec.yaml"))
      text = `${text.replace("x-depends-on: []\n", `x-depends-on: [${deps.join(", ")}]\n`)}x-base: ${base}\n${MARK}`;
    const target = rel.replace("/demo/", `/${name}/`).replace("guest-checkout", cap);
    files[rel === "test/checkout.test.ts" ? `test/${name}.test.ts` : target] = text;
  }
  return files;
}

/** A repository with the kit's OpenSpec and the ready changes `changes`, each `[name, capability, deps]`. */
function readyRepo(changes: [string, string, string[]?][]): string {
  const root = gateRepo();
  linkOpenspec(root);
  const base = git(root, "rev-parse", "main").trim();
  commit(root, Object.assign({}, ...changes.map(([n, c, d]) => readyAs(n, c, base, d))), "plan");
  vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "4");
  return root;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Two independent changes `add-export` and `add-import`, with the limits stubbed or written. */
function twoChanges(subagents: number, maxChanges?: number): string {
  vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", String(subagents));
  return gateRepo({
    "openspec/changes/add-export/tasks.md": tasks("src/export/**"),
    "openspec/changes/add-export/specs/export/spec.md": spec,
    "openspec/changes/add-import/tasks.md": tasks("src/import/**"),
    "openspec/changes/add-import/specs/import/spec.md": spec,
    ...(maxChanges === undefined
      ? {}
      : { ".specfold/local.yaml": `parallel:\n  max_changes: ${maxChanges}\n` }),
  });
}

const tasks = (files: string) =>
  `# Tasks\n\n## 1. Work\n\n\`\`\`yaml\nfiles: [${files}]\ndepends: []\nscenarios: []\nagent: implementer\n\`\`\`\n\n- [ ] 1.1 Do it\n  - Done when: tests pass\n\n## 2. Knowledge\n\n\`\`\`yaml\nfiles: [knowledge/**]\ndepends: [1]\nscenarios: []\nagent: implementer\n\`\`\`\n\n- [ ] 2.1 Write concepts\n  - Done when: validate passes\n`;
const spec = "## ADDED Requirements\n";

describe("wt plan", () => {
  // spec: specfold-wt#two-independent-changes
  it("puts changes with different capabilities and disjoint files into one batch", () => {
    const root = gateRepo();
    commit(root, {
      "openspec/changes/add-export/tasks.md": tasks("src/export/**"),
      "openspec/changes/add-export/specs/export/spec.md": spec,
      "openspec/changes/add-import/tasks.md": tasks("src/import/**"),
      "openspec/changes/add-import/specs/import/spec.md": spec,
    });
    expect(planBatches(root, 3)).toEqual({ conflicts: [], batches: [["add-export", "add-import"]] });
  });

  // spec: specfold-wt#shared-capability
  it("separates changes that share a capability, own the same files or lack tasks", () => {
    const root = gateRepo();
    commit(root, {
      "openspec/changes/add-export/tasks.md": tasks("src/export/**"),
      "openspec/changes/add-export/specs/export/spec.md": spec,
      "openspec/changes/fix-export/tasks.md": tasks("src/fix/**"),
      "openspec/changes/fix-export/specs/export/spec.md": spec,
      "openspec/changes/tidy-app/tasks.md": tasks("src/app.ts"),
      "openspec/changes/tune-app/tasks.md": tasks("src/**"),
      "openspec/changes/zz-draft/brief.md": "## Wish\n",
    });
    const plan = planBatches(root, 3);
    expect(plan.conflicts.map((c) => [c.first, c.second, c.reason.split(" ").slice(0, 3).join(" ")])).toEqual(
      [
        ["add-export", "fix-export", "both change capability"],
        ["add-export", "tune-app", "both own src/**"],
        ["add-export", "zz-draft", "zz-draft has no"],
        ["fix-export", "tune-app", "both own src/**"],
        ["fix-export", "zz-draft", "zz-draft has no"],
        ["tidy-app", "tune-app", "both own src/app.ts"],
        ["tidy-app", "zz-draft", "zz-draft has no"],
        ["tune-app", "zz-draft", "zz-draft has no"],
      ],
    );
    expect(plan.batches).toEqual([["add-export", "tidy-app"], ["fix-export"], ["tune-app"], ["zz-draft"]]);
  });

  it("never makes a batch longer than the limit", () => {
    const root = gateRepo();
    commit(root, {
      "openspec/changes/a/tasks.md": tasks("a/**"),
      "openspec/changes/b/tasks.md": tasks("b/**"),
      "openspec/changes/c/tasks.md": tasks("c/**"),
    });
    expect(planBatches(root, 2).batches).toEqual([["a", "b"], ["c"]]);
  });

  // spec: specfold-wt#two-independent-changes
  it("prints one batch of both when two slots exist", async () => {
    const result = await run(["wt", "plan"], twoChanges(4, 2));
    expect(result.stdout).toBe(
      "batch 1: add-export, add-import\nwt plan: 2 active changes in 1 batch, 2 slots (parallel.max_changes 2, subagent limit 4)\n",
    );
  });

  // spec: specfold-wt#batches-cut-at-the-slots
  it("cuts the batches at the slots", async () => {
    const result = await run(["wt", "plan"], twoChanges(20));
    expect(result.stdout).toBe(
      "batch 1: add-export\nbatch 2: add-import\nwt plan: 2 active changes in 2 batches, 1 slot (parallel.max_changes 1, subagent limit 20)\n",
    );
  });

  // spec: specfold-wt#no-slot
  it("plans one change per batch without a slot", async () => {
    const result = await run(["wt", "plan"], twoChanges(1, 2));
    expect(result.stdout).toBe(
      "batch 1: add-export\nbatch 2: add-import\nwt plan: 2 active changes in 2 batches, 0 slots (parallel.max_changes 2, subagent limit 1)\n",
    );
  });

  // spec: specfold-wt#summary-line-in-the-singular
  it("writes the summary line in the singular", async () => {
    vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "4");
    const root = gateRepo({
      "openspec/changes/add-export/tasks.md": tasks("src/export/**"),
      ".specfold/local.yaml": "parallel:\n  max_changes: 3\n",
    });
    const result = await run(["wt", "plan"], root);
    expect(result.stdout.trim().split("\n").at(-1)).toBe(
      "wt plan: 1 active change in 1 batch, 2 slots (parallel.max_changes 3, subagent limit 4)",
    );
  });

  // spec: specfold-wt#plan-as-json-without-ready
  it("prints the limits and an empty skipped list as JSON", async () => {
    vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "20");
    const root = gateRepo({
      "openspec/changes/add-export/tasks.md": tasks("src/export/**"),
      "openspec/changes/add-export/specs/export/spec.md": spec,
      "openspec/changes/fix-export/tasks.md": tasks("src/fix/**"),
      "openspec/changes/fix-export/specs/export/spec.md": spec,
    });
    const json = JSON.parse((await run(["wt", "plan", "--json"], root)).stdout);
    expect(json).toMatchObject({
      ok: true,
      limit: 20,
      maxChanges: 1,
      slots: 1,
      conflicts: [{ first: "add-export", second: "fix-export" }],
      batches: [["add-export"], ["fix-export"]],
      skipped: [],
    });
  });
});

describe("wt plan --ready", () => {
  // spec: specfold-wt#change-in-flight-left-out
  it("leaves out a change that has a worktree", async () => {
    const root = readyRepo([
      ["a", "cap-a"],
      ["b", "cap-b"],
    ]);
    write(root, ".claude/worktrees/a/.keep", "");
    const result = await run(["wt", "plan", "--ready"], root);
    expect(result.stdout.split("\n")).toContain("skipped a: has worktree .claude/worktrees/a");
    expect(result.stdout).toContain("batch 1: b\n");
    expect(result.stdout).not.toContain("batch 1: a");
  });

  // spec: specfold-wt#conflict-with-a-change-in-flight
  it("leaves out a change that conflicts with one in flight", async () => {
    const root = readyRepo([
      ["a", "export"],
      ["b", "export"],
    ]);
    git(root, "branch", "feat/a");
    const result = await run(["wt", "plan", "--ready"], root);
    const lines = result.stdout.split("\n");
    expect(lines).toContain("skipped a: has branch feat/a");
    expect(lines).toContain("skipped b: conflicts with a: both change capability export");
    expect(lines.some((l) => l.startsWith("batch "))).toBe(false);
  });

  // spec: specfold-wt#waiting-change-left-out
  it("leaves out a change that waits for an active dependency", async () => {
    const root = readyRepo([
      ["a", "cap-a", ["b"]],
      ["b", "cap-b"],
    ]);
    const json = JSON.parse((await run(["wt", "plan", "--ready", "--json"], root)).stdout);
    expect(json.batches).toEqual([["b"]]);
    expect(json.skipped).toEqual([{ change: "a", reason: "waits for b" }]);
  });

  // spec: specfold-wt#ready-plan-as-json
  it("prints the ready plan as JSON", async () => {
    const root = readyRepo([
      ["add-export", "export"],
      ["add-import", "import"],
    ]);
    write(root, ".specfold/local.yaml", "parallel:\n  max_changes: 2\n");
    const result = await run(["wt", "plan", "--ready", "--json"], root);
    expect(JSON.parse(result.stdout)).toEqual({
      ok: true,
      limit: 4,
      maxChanges: 2,
      slots: 2,
      conflicts: [],
      batches: [["add-export", "add-import"]],
      skipped: [],
    });
  });
});
