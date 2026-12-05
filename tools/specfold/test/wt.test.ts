import { chmodSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commit, gateRepo, git, write } from "./gate-helpers.ts";
import { run, tempDir } from "./helpers.ts";

const tasks =
  "# Tasks\n\n## 1. Work\n\n```yaml\nfiles: [src/**]\ndepends: []\nscenarios: []\nagent: implementer\n```\n\n- [ ] 1.1 Do it\n  - Done when: tests pass\n";

/** A fake npm that logs its arguments. */
function stubNpm(): { bin: string; log: string } {
  const bin = tempDir();
  const log = join(bin, "npm.log");
  write(bin, "npm", `#!/bin/sh\necho "$*" >> "${log}"\n`);
  chmodSync(join(bin, "npm"), 0o755);
  return { bin, log };
}

/** A gate repo whose `origin/main` is its `main`, so `wt new` has a start point. */
function originRepo(files: Record<string, string> = {}): string {
  const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n.specfold/wt-index\n", ...files });
  git(root, "update-ref", "refs/remotes/origin/main", "work");
  git(root, "branch", "-f", "main", "work");
  return root;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("specfold wt", () => {
  // spec: specfold-wt#unknown-subcommand
  it("names the five subcommands for an unknown one", async () => {
    const result = await run(["wt", "merge"], gateRepo());
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("unknown wt subcommand 'merge': plan, new, claim, setup or clean");
  });

  // spec: specfold-wt#resume-outside-claim
  it("exits with 2 for --resume outside claim and creates nothing", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    const result = await run(["wt", "new", "add-export", "--resume"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("--resume works only with wt claim");
    expect(git(root, "branch", "--list", "feat/add-export").trim()).toBe("");
    expect(existsSync(join(root, ".claude/worktrees/add-export"))).toBe(false);
  });

  // spec: specfold-wt#ready-outside-plan
  it("exits with 2 for --ready outside plan and removes nothing", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    const merged = join(root, ".claude/worktrees/merged");
    git(root, "worktree", "add", "-q", "-b", "merged", merged, "HEAD");
    const result = await run(["wt", "clean", "--ready"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("--ready works only with wt plan");
    expect(existsSync(merged)).toBe(true);
  });

  // spec: specfold-wt#worktree-for-a-change
  it("creates a worktree for an active change with its included files", async () => {
    const root = originRepo({
      ".gitignore": "node_modules/\n.env\n.specfold/wt-index\n.claude/worktrees/\n",
      ".worktreeinclude": "# copied into new worktrees\n.env\nnode_modules/\n",
      "openspec/changes/add-export/tasks.md": tasks,
    });
    write(root, ".env", "TOKEN=1\n");
    const result = await run(["wt", "new", "add-export"], root);
    expect(result).toMatchObject({ code: 0 });
    const path = join(root, ".claude/worktrees/add-export");
    expect(git(path, "branch", "--show-current").trim()).toBe("feat/add-export");
    expect(readFileSync(join(path, ".env"), "utf8")).toBe("TOKEN=1\n");
    expect(result.stdout).toBe(
      "created .claude/worktrees/add-export on branch feat/add-export\ncopied .env\ninstall: no lockfile found, nothing installed\nindex: 1 (.specfold/wt-index)\n",
    );
    const again = await run(["wt", "new", "add-export"], root);
    expect(again.code).toBe(1);
    expect(again.stderr).toContain("branch 'feat/add-export' already exists; nothing was created");
    expect((await run(["wt", "new", "add-nothing"], root)).stderr).toContain(
      "'add-nothing' is not an active change in origin/main",
    );
  });

  // spec: specfold-wt#change-branch-exists-locally
  it("refuses a change whose branch exists locally", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    git(root, "branch", "feat/add-export", "main");
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("feat/add-export");
    expect(existsSync(join(root, ".claude/worktrees/add-export"))).toBe(false);
  });

  // spec: specfold-wt#change-branch-exists-on-origin
  it("refuses a change whose branch exists on origin only", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    git(root, "update-ref", "refs/remotes/origin/feat/add-export", "main");
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("origin/feat/add-export");
    expect(git(root, "branch", "--list", "feat/add-export").trim()).toBe("");
    expect(existsSync(join(root, ".claude/worktrees/add-export"))).toBe(false);
  });

  // spec: specfold-wt#worktree-folder-exists
  it("refuses a change whose worktree folder exists", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    write(root, ".claude/worktrees/add-export/keep.txt", "x\n");
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(".claude/worktrees/add-export");
    expect(git(root, "branch", "--list", "feat/add-export").trim()).toBe("");
  });

  // spec: specfold-wt#change-not-on-the-default-branch
  it("refuses a change that the default branch lacks and hints at its plan PR", async () => {
    const root = originRepo();
    commit(root, { "openspec/changes/add-export/tasks.md": tasks });
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("origin/main");
    expect(result.stderr).toContain("merge the plan PR of add-export first");
    expect(git(root, "branch", "--list", "feat/add-export").trim()).toBe("");
    expect(existsSync(join(root, ".claude/worktrees/add-export"))).toBe(false);
  });

  // spec: specfold-wt#archived-change-refused
  it("refuses a change the default branch holds only archived", async () => {
    const root = originRepo({
      "openspec/changes/archive/2026-12-01-add-export/tasks.md": tasks,
    });
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(1);
    expect(git(root, "branch", "--list", "feat/add-export").trim()).toBe("");
    expect(existsSync(join(root, ".claude/worktrees/add-export"))).toBe(false);
  });

  // spec: specfold-wt#starts-from-the-default-branch
  it("starts the branch at origin/main without an upstream", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    commit(root, { "src/ahead.ts": "export const a = 1;\n" }, "ahead of origin");
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(0);
    expect(git(root, "rev-parse", "feat/add-export").trim()).toBe(
      git(root, "rev-parse", "origin/main").trim(),
    );
    expect(() => git(root, "config", "branch.feat/add-export.merge")).toThrow();
  });

  // spec: specfold-wt#no-default-branch-to-start-from
  it("exits with 2 without origin/HEAD and origin/main", async () => {
    const root = gateRepo({ "openspec/changes/add-export/tasks.md": tasks });
    const result = await run(["wt", "new", "add-export"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("origin/HEAD");
    expect(result.stderr).toContain("origin/main");
    expect(git(root, "branch", "--list", "feat/add-export").trim()).toBe("");
    expect(existsSync(join(root, ".claude/worktrees/add-export"))).toBe(false);
  });

  // spec: specfold-wt#claim-written-into-the-worktree
  it("writes the claim into the new worktree and none into the main checkout", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    expect((await run(["wt", "new", "add-export"], root)).code).toBe(0);
    const claim = JSON.parse(
      readFileSync(join(root, ".claude/worktrees/add-export/.specfold/run.json"), "utf8"),
    );
    expect(claim).toMatchObject({ change: "add-export", branch: "feat/add-export" });
    expect(claim.started_at).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:]+[+-]\d{2}:\d{2}$/);
    expect(existsSync(join(root, ".specfold/run.json"))).toBe(false);
  });

  // spec: specfold-wt#wt-new-inside-a-linked-worktree
  it("creates the worktree in the main checkout when run inside a linked one", async () => {
    const root = originRepo({
      "openspec/changes/add-export/tasks.md": tasks,
      "openspec/changes/add-import/tasks.md": tasks,
    });
    await run(["wt", "new", "add-export"], root);
    const linked = join(root, ".claude/worktrees/add-export");
    const result = await run(["wt", "new", "add-import"], linked);
    expect(result.code).toBe(0);
    expect(git(join(root, ".claude/worktrees/add-import"), "branch", "--show-current").trim()).toBe(
      "feat/add-import",
    );
    expect(existsSync(join(linked, ".claude/worktrees"))).toBe(false);
    // clean from the linked worktree sees the main checkout's worktrees
    const clean = await run(["wt", "clean"], linked);
    expect(clean.stdout).toContain("kept .claude/worktrees/add-import: ");
  });

  // spec: specfold-wt#npm-worktree
  it("installs with npm ci from the shared cache and records the index", async () => {
    const root = gateRepo({
      "package-lock.json": "{}\n",
      ".gitignore": "node_modules/\n.specfold/wt-index\n.claude/\n",
    });
    git(root, "worktree", "add", "-q", "-b", "one", join(root, ".claude/worktrees/one"), "HEAD");
    git(root, "worktree", "add", "-q", "-b", "two", join(root, ".claude/worktrees/two"), "HEAD");
    const { bin, log } = stubNpm();
    vi.stubEnv("PATH", `${bin}:${process.env.PATH}`);
    const second = join(root, ".claude/worktrees/two");
    const result = await run(["wt", "setup"], second);
    expect(result.stdout).toBe("install: npm ci --prefer-offline\nindex: 2 (.specfold/wt-index)\n");
    expect(readFileSync(log, "utf8")).toBe("ci --prefer-offline\n");
    expect(readFileSync(join(second, ".specfold/wt-index"), "utf8")).toBe("2\n");
  });

  // spec: specfold-wt#merged-and-unmerged
  it("removes a clean merged worktree and keeps one with changes", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    const merged = join(root, ".claude/worktrees/merged");
    const busy = join(root, ".claude/worktrees/busy");
    git(root, "worktree", "add", "-q", "-b", "merged", merged, "HEAD");
    git(root, "worktree", "add", "-q", "-b", "busy", busy, "HEAD");
    commit(merged, { "src/export.ts": "export const csv = 1;\n" }, "feat: export");
    // a rebase merge: the same change lands on main as a new commit
    git(root, "checkout", "-q", "main");
    commit(root, { "src/export.ts": "export const csv = 1;\n" }, "feat: export");
    write(busy, "src/wip.ts", "// work in progress\n");
    const result = await run(["wt", "clean"], root);
    expect(result.code).toBe(1);
    expect(result.stdout.trim().split("\n").sort()).toEqual([
      "kept .claude/worktrees/busy: uncommitted changes",
      "removed .claude/worktrees/merged and branch merged",
    ]);
    expect(existsSync(merged)).toBe(false);
    expect(git(root, "branch", "--list", "merged").trim()).toBe("");
    expect(existsSync(busy)).toBe(true);
  });

  it("keeps a worktree whose branch is not merged", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    const ahead = join(root, ".claude/worktrees/ahead");
    git(root, "worktree", "add", "-q", "-b", "ahead", ahead, "HEAD");
    commit(ahead, { "src/new.ts": "export const n = 1;\n" }, "feat: new");
    const result = await run(["wt", "clean"], root);
    expect(result.stdout).toBe("kept .claude/worktrees/ahead: not merged into main\n");
    expect(realpathSync(ahead)).toBeTruthy();
  });

  // spec: specfold-wt#merged-into-the-change-branch
  it("removes a worktree merged into the branch given with --base", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    git(root, "checkout", "-q", "-b", "add-exports");
    const group = join(root, ".claude/worktrees/group");
    git(root, "worktree", "add", "-q", "-b", "group", group, "HEAD");
    commit(group, { "src/export.ts": "export const csv = 1;\n" }, "feat: export");
    git(root, "merge", "-q", "--no-ff", "-m", "merge group", "group");
    expect((await run(["wt", "clean"], root)).stdout).toBe(
      "kept .claude/worktrees/group: not merged into main\n",
    );
    const result = await run(["wt", "clean", "--base", "add-exports"], root);
    expect(result).toMatchObject({ code: 0, stdout: "removed .claude/worktrees/group and branch group\n" });
    expect(existsSync(group)).toBe(false);
  });

  // spec: specfold-wt#squash-merged-change-branch-removed
  it("removes a change branch whose archive folder the base holds", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    await run(["wt", "new", "add-export"], root);
    const path = join(root, ".claude/worktrees/add-export");
    commit(path, { "src/export.ts": "export const csv = 1;\n" }, "feat: export");
    git(root, "checkout", "-q", "main");
    // a squash merge: one new commit, not the branch's own
    commit(
      root,
      {
        "src/export.ts": "export const csv = 1; // squashed\n",
        "openspec/changes/archive/2026-12-05-add-export/tasks.md": tasks,
      },
      "feat: export (#1)",
    );
    git(root, "update-ref", "refs/remotes/origin/main", "main");
    const result = await run(["wt", "clean"], root);
    expect(result).toMatchObject({
      code: 0,
      stdout: "removed .claude/worktrees/add-export and branch feat/add-export\n",
    });
    expect(existsSync(path)).toBe(false);
  });

  // spec: specfold-wt#merged-task-branch-deleted
  it("deletes a merged task branch when no worktree exists", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    git(root, "checkout", "-q", "-b", "feat/add-priorities");
    git(root, "branch", "omp/task/AddPrioritiesGroup1");
    const result = await run(["wt", "clean", "--base", "feat/add-priorities"], root);
    expect(result).toMatchObject({ code: 0, stdout: "removed branch omp/task/AddPrioritiesGroup1\n" });
    expect(git(root, "branch", "--list", "omp/task/*").trim()).toBe("");
  });

  // spec: specfold-wt#unmerged-task-branch-kept
  it("keeps a task branch the default branch lacks and exits with 1", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    git(root, "checkout", "-q", "-b", "omp/task/AddPrioritiesGroup2");
    commit(root, { "src/p.ts": "export const p = 1;\n" }, "feat: priorities");
    git(root, "checkout", "-q", "work");
    const result = await run(["wt", "clean"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("kept omp/task/AddPrioritiesGroup2: not merged into main\n");
    expect(git(root, "branch", "--list", "omp/task/*").trim()).toBe("omp/task/AddPrioritiesGroup2");
  });

  // spec: specfold-wt#checked-out-task-branch-kept
  it("keeps a merged task branch that is checked out elsewhere", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    const elsewhere = join(tempDir(), "task");
    git(root, "worktree", "add", "-q", "-b", "omp/task/AddPrioritiesGroup1", elsewhere, "main");
    const result = await run(["wt", "clean"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("kept omp/task/AddPrioritiesGroup1: checked out\n");
    expect(git(root, "branch", "--list", "omp/task/*").trim()).toContain("omp/task/AddPrioritiesGroup1");
  });

  // spec: specfold-wt#unknown-base
  it("exits with 2 on an unknown base and removes nothing", async () => {
    const root = gateRepo({ ".gitignore": "node_modules/\n.claude/\n" });
    const merged = join(root, ".claude/worktrees/merged");
    git(root, "worktree", "add", "-q", "-b", "merged", merged, "HEAD");
    const result = await run(["wt", "clean", "--base", "no-such-branch"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("unknown base 'no-such-branch'");
    expect(existsSync(merged)).toBe(true);
    expect((await run(["wt", "plan", "--base", "main"], root)).code).toBe(2);
  });

  it("prints the plan with its limit", async () => {
    const root = gateRepo({ "openspec/changes/add-export/tasks.md": tasks });
    vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "2");
    const result = await run(["wt", "plan"], root);
    expect(result.stdout).toBe(
      "batch 1: add-export\nwt plan: 1 active change in 1 batch, 1 slot (parallel.max_changes 1, subagent limit 2)\n",
    );
  });

  // spec: specfold-wt#worktree-of-the-base-branch-kept
  it("keeps the worktree whose branch is the base", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    await run(["wt", "new", "add-export"], root);
    const path = join(root, ".claude/worktrees/add-export");
    const result = await run(["wt", "clean", "--base", "feat/add-export"], root);
    expect(result.stdout).toContain("kept .claude/worktrees/add-export: branch is the base");
    expect(existsSync(path)).toBe(true);
    expect(git(root, "branch", "--list", "feat/add-export")).toContain("feat/add-export");
  });

  // spec: specfold-wt#current-worktree-kept
  it("keeps the worktree it runs in", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    await run(["wt", "new", "add-export"], root);
    const path = join(root, ".claude/worktrees/add-export");
    const result = await run(["wt", "clean"], path);
    expect(result.stdout).toContain("kept .claude/worktrees/add-export: current worktree");
    expect(existsSync(path)).toBe(true);
    expect(git(root, "branch", "--list", "feat/add-export")).toContain("feat/add-export");
  });

  // spec: specfold-wt#only-guarded-worktrees-kept
  it("exits with 0 when only guarded worktrees are kept", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    await run(["wt", "new", "add-export"], root);
    const result = await run(["wt", "clean"], join(root, ".claude/worktrees/add-export"));
    expect(result).toMatchObject({
      code: 0,
      stdout: "kept .claude/worktrees/add-export: current worktree\n",
    });
  });

  // spec: specfold-wt#merged-into-the-origin-default-branch
  it("compares with origin/main when the local default branch lags", async () => {
    const root = originRepo({ "openspec/changes/add-export/tasks.md": tasks });
    await run(["wt", "new", "add-export"], root);
    const path = join(root, ".claude/worktrees/add-export");
    commit(path, { "src/export.ts": "export const csv = 1;\n" }, "feat: export");
    git(root, "update-ref", "refs/remotes/origin/main", "feat/add-export");
    const result = await run(["wt", "clean"], root);
    expect(result).toMatchObject({
      code: 0,
      stdout: "removed .claude/worktrees/add-export and branch feat/add-export\n",
    });
    expect(existsSync(path)).toBe(false);
  });
});
