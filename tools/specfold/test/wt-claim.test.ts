import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { commit, gateRepo, git, write } from "./gate-helpers.ts";
import { run } from "./helpers.ts";

const tasks =
  "# Tasks\n\n## 1. Work\n\n```yaml\nfiles: [src/**]\ndepends: []\nscenarios: []\nagent: implementer\n```\n\n- [ ] 1.1 Do it\n  - Done when: tests pass\n";

/** A gate repo whose `origin/main` is its `main`, with the change `add-export` active there. */
function originRepo(withOrigin = true): string {
  const root = gateRepo({
    ".gitignore": "node_modules/\n.env\n.claude/\n.specfold/wt-index\n.specfold/run.json\n",
    ".worktreeinclude": ".env\n",
    "openspec/changes/add-export/tasks.md": tasks,
  });
  if (withOrigin) {
    git(root, "update-ref", "refs/remotes/origin/main", "work");
    git(root, "branch", "-f", "main", "work");
  }
  return root;
}

/** A linked worktree `.claude/worktrees/<name>` on branch `worktree-<name>` at HEAD. */
function agent(root: string, name: string): string {
  const path = join(root, ".claude/worktrees", name);
  git(root, "worktree", "add", "-q", "-b", `worktree-${name}`, path, "HEAD");
  return path;
}

const branchOf = (path: string) => git(path, "branch", "--show-current").trim();
const branches = (root: string, name: string) => git(root, "branch", "--list", name).trim();

describe("specfold wt claim", () => {
  // spec: specfold-wt#agent-worktree-claimed
  it("renames the agent branch, resets it to origin/main and writes the claim", async () => {
    const root = originRepo();
    write(root, ".env", "TOKEN=1\n");
    const path = agent(root, "agent-a1");
    commit(root, { "src/newer.ts": "export const n = 1;\n" }, "newer");
    git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
    const result = await run(["wt", "claim", "add-export"], path);
    expect(result).toMatchObject({ code: 0 });
    expect(branchOf(path)).toBe("feat/add-export");
    expect(git(path, "rev-parse", "HEAD").trim()).toBe(git(root, "rev-parse", "origin/main").trim());
    expect(branches(root, "worktree-agent-a1")).toBe("");
    expect(readFileSync(join(path, ".env"), "utf8")).toBe("TOKEN=1\n");
    const claim = JSON.parse(readFileSync(join(path, ".specfold/run.json"), "utf8"));
    expect(claim).toMatchObject({ change: "add-export", branch: "feat/add-export" });
    expect(claim.started_at).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:]+[+-]\d{2}:\d{2}$/);
    expect(existsSync(join(root, ".specfold/run.json"))).toBe(false);
  });

  // spec: specfold-wt#claim-without-a-default-branch
  it("exits with 2 without origin/HEAD and origin/main", async () => {
    const root = originRepo(false);
    const path = agent(root, "agent-a1");
    const result = await run(["wt", "claim", "add-export"], path);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("origin/HEAD");
    expect(result.stderr).toContain("origin/main");
    expect(branchOf(path)).toBe("worktree-agent-a1");
    expect(existsSync(join(path, ".specfold/run.json"))).toBe(false);
  });

  // spec: specfold-wt#claim-in-the-main-checkout
  it("refuses in the main checkout", async () => {
    const root = originRepo();
    const before = branchOf(root);
    const result = await run(["wt", "claim", "add-export"], root);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("main checkout");
    expect(branchOf(root)).toBe(before);
    expect(existsSync(join(root, ".specfold/run.json"))).toBe(false);
  });

  // spec: specfold-wt#claim-in-a-dirty-worktree
  it("refuses a worktree with untracked files", async () => {
    const root = originRepo();
    const path = agent(root, "agent-a1");
    write(path, "notes.txt", "x\n");
    const result = await run(["wt", "claim", "add-export"], path);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("uncommitted or untracked changes");
    expect(branchOf(path)).toBe("worktree-agent-a1");
    expect(existsSync(join(path, "notes.txt"))).toBe(true);
  });

  // spec: specfold-wt#claim-of-a-change-not-on-the-default-branch
  it("refuses a change that origin/main lacks and hints at its plan PR", async () => {
    const root = originRepo();
    git(root, "rm", "-rq", "openspec/changes/add-export");
    git(root, "commit", "-q", "-m", "drop");
    git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
    const path = agent(root, "agent-a1");
    write(path, "openspec/changes/add-export/tasks.md", tasks);
    git(path, "add", "-A");
    git(path, "commit", "-q", "-m", "plan");
    const result = await run(["wt", "claim", "add-export"], path);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("origin/main");
    expect(result.stderr).toContain("merge the plan PR of add-export first");
    expect(branchOf(path)).toBe("worktree-agent-a1");
  });

  // spec: specfold-wt#claimed-branch-exists-locally
  it("refuses when the branch exists locally", async () => {
    const root = originRepo();
    git(root, "branch", "feat/add-export", "main");
    const path = agent(root, "agent-a1");
    const result = await run(["wt", "claim", "add-export"], path);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("feat/add-export");
    expect(branchOf(path)).toBe("worktree-agent-a1");
    expect(existsSync(join(path, ".specfold/run.json"))).toBe(false);
  });

  // spec: specfold-wt#claimed-branch-exists-on-origin
  it("refuses when the branch exists on origin only", async () => {
    const root = originRepo();
    git(root, "update-ref", "refs/remotes/origin/feat/add-export", "main");
    const path = agent(root, "agent-a1");
    const result = await run(["wt", "claim", "add-export"], path);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("origin/feat/add-export");
    expect(branches(root, "feat/add-export")).toBe("");
  });
});

describe("specfold wt claim --resume", () => {
  /** A repo with a local `feat/add-export` holding a commit of its own, checked out nowhere. */
  function resumable(): string {
    const root = originRepo();
    git(root, "branch", "feat/add-export", "main");
    const holder = join(root, ".claude/worktrees/tmp");
    git(root, "worktree", "add", "-q", holder, "feat/add-export");
    commit(holder, { "src/export.ts": "export const csv = 1;\n" }, "feat: export");
    git(root, "worktree", "remove", "--force", holder);
    return root;
  }

  // spec: specfold-wt#claimed-branch-resumed
  it("switches to the existing branch and writes the claim", async () => {
    const root = resumable();
    const path = agent(root, "agent-b2");
    const result = await run(["wt", "claim", "add-export", "--resume"], path);
    expect(result).toMatchObject({ code: 0 });
    expect(branchOf(path)).toBe("feat/add-export");
    expect(git(path, "rev-parse", "HEAD").trim()).toBe(git(root, "rev-parse", "feat/add-export").trim());
    expect(JSON.parse(readFileSync(join(path, ".specfold/run.json"), "utf8"))).toMatchObject({
      change: "add-export",
      branch: "feat/add-export",
    });
  });

  // spec: specfold-wt#empty-agent-branch-deleted-on-resume
  it("deletes the agent branch when it has no commits beyond origin/main", async () => {
    const root = resumable();
    const path = agent(root, "agent-b2");
    await run(["wt", "claim", "add-export", "--resume"], path);
    expect(branchOf(path)).toBe("feat/add-export");
    expect(branches(root, "worktree-agent-b2")).toBe("");
  });

  // spec: specfold-wt#agent-branch-with-commits-kept-on-resume
  it("keeps an agent branch with commits and says so", async () => {
    const root = resumable();
    const path = agent(root, "agent-b2");
    commit(path, { "src/own.ts": "export const o = 1;\n" }, "own work");
    const result = await run(["wt", "claim", "add-export", "--resume"], path);
    expect(result.code).toBe(0);
    expect(branchOf(path)).toBe("feat/add-export");
    expect(branches(root, "worktree-agent-b2")).toContain("worktree-agent-b2");
    expect(result.stdout).toContain("kept branch worktree-agent-b2");
  });

  // spec: specfold-wt#resumed-branch-held-by-another-worktree
  it("refuses a branch another worktree has checked out", async () => {
    const root = originRepo();
    const holder = join(root, ".claude/worktrees/agent-a1");
    git(root, "worktree", "add", "-q", "-b", "feat/add-export", holder, "HEAD");
    const path = agent(root, "agent-b2");
    const result = await run(["wt", "claim", "add-export", "--resume"], path);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(".claude/worktrees/agent-a1");
    expect(branchOf(path)).toBe("worktree-agent-b2");
    expect(existsSync(join(path, ".specfold/run.json"))).toBe(false);
  });

  // spec: specfold-wt#resume-without-the-branch
  it("refuses when no local branch exists", async () => {
    const root = originRepo();
    const path = agent(root, "agent-b2");
    const result = await run(["wt", "claim", "add-export", "--resume"], path);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("feat/add-export");
    expect(branchOf(path)).toBe("worktree-agent-b2");
  });
});
