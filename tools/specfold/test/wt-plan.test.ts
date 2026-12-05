import { afterEach, describe, expect, it, vi } from "vitest";
import { planBatches } from "../src/wt/plan.ts";
import { commit, gateRepo } from "./gate-helpers.ts";
import { run } from "./helpers.ts";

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
