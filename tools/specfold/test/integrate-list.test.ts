import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { lockPath } from "../src/integrate/lock.ts";
import { integrationBase, readQueue } from "../src/integrate/queue.ts";
import { run, tempDir } from "./helpers.ts";

const DONE = "# Tasks\n\n## 1. Work\n\n- [x] 1.1 Do it\n";
const OPEN = "# Tasks\n\n## 1. Work\n\n- [x] 1.1 Do it\n- [ ] 1.2 More\n";
const meta = (deps: string[] = []) => `schema: spec-driven\nx-depends-on: [${deps.join(", ")}]\n`;

const git = (root: string, args: string[], date?: string) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=t@example.com", ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) },
  });

function put(root: string, files: Record<string, string>) {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
}

function commit(root: string, files: Record<string, string>, date?: string, message = "work") {
  put(root, files);
  git(root, ["add", "-A"]);
  git(root, ["commit", "-q", "--allow-empty", "-m", message], date);
}

/** A repository on `main` with `origin/main` at its tip; `branch` starts a feature branch from it. */
function repo() {
  const root = tempDir();
  git(root, ["init", "-q", "-b", "main"]);
  commit(
    root,
    { "specfold.yaml": "types: [Decision]\n", "README.md": "x\n" },
    "2026-01-01T00:00:00Z",
    "base",
  );
  git(root, ["update-ref", "refs/remotes/origin/main", "main"]);
  return root;
}

/** A change finished on `feat/<change>` at `date`; returns to `main`. */
function finish(
  root: string,
  change: string,
  date: string,
  { tasks = DONE, deps = [] as string[], extra = {} as Record<string, string> } = {},
) {
  git(root, ["checkout", "-q", "-b", `feat/${change}`, "main"]);
  commit(
    root,
    {
      [`openspec/changes/${change}/tasks.md`]: tasks,
      [`openspec/changes/${change}/.openspec.yaml`]: meta(deps),
      ...extra,
    },
    date,
  );
  git(root, ["checkout", "-q", "main"]);
}

const queue = (root: string) =>
  readQueue(root, integrationBase(root)).map((e) => `${e.change}:${e.state}:${e.reason}`);
const names = (root: string) => readQueue(root, integrationBase(root)).map((e) => e.change);

describe("integrate queue candidates", () => {
  // spec: specfold-integrate#finished-change-branch-listed
  it("lists a finished change on its branch", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    expect(readQueue(root, "origin/main")).toMatchObject([{ change: "a", branch: "feat/a" }]);
  });

  // spec: specfold-integrate#unfinished-change-left-out
  it("leaves out a change with an open task", () => {
    const root = repo();
    finish(root, "b", "2026-02-01T00:00:00Z", { tasks: OPEN });
    expect(names(root)).toEqual([]);
  });

  // spec: specfold-integrate#archived-change-branch-listed
  it("lists a change archived on its branch", () => {
    const root = repo();
    git(root, ["checkout", "-q", "-b", "feat/c", "main"]);
    commit(root, { "openspec/changes/archive/2026-12-05-c/tasks.md": DONE });
    expect(names(root)).toEqual(["c"]);
  });

  // spec: specfold-integrate#merged-change-branch-left-out
  it("leaves out a branch whose commits are on the base in rebased form", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    commit(root, { "other.txt": "x\n" }, "2026-02-02T00:00:00Z");
    git(root, ["cherry-pick", "feat/a"]);
    git(root, ["update-ref", "refs/remotes/origin/main", "main"]);
    expect(names(root)).toEqual([]);
  });

  // spec: specfold-integrate#squash-merged-change-branch-left-out
  it("leaves out a change whose archive folder is on the base", () => {
    const root = repo();
    git(root, ["checkout", "-q", "-b", "feat/a", "main"]);
    commit(root, { "openspec/changes/archive/2026-12-05-a/tasks.md": DONE, "src.txt": "1\n" });
    commit(root, { "src.txt": "2\n" });
    git(root, ["checkout", "-q", "main"]);
    commit(root, { "openspec/changes/archive/2026-12-05-a/tasks.md": DONE, "src.txt": "2\n" });
    git(root, ["update-ref", "refs/remotes/origin/main", "main"]);
    expect(names(root)).toEqual([]);
  });
});

describe("integrate queue order", () => {
  // spec: specfold-integrate#earlier-finished-first
  it("lists the change that finished earlier first", () => {
    const root = repo();
    finish(root, "a", "2026-03-01T00:00:00Z");
    finish(root, "b", "2026-02-01T00:00:00Z");
    expect(names(root)).toEqual(["b", "a"]);
  });

  // spec: specfold-integrate#dependency-first
  it("lists a dependency before the change that declares it", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z", { deps: ["b"] });
    finish(root, "b", "2026-03-01T00:00:00Z");
    expect(names(root)).toEqual(["b", "a"]);
  });

  // spec: specfold-integrate#order-kept-after-archive
  it("keeps the order when a change is archived on its branch", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    finish(root, "b", "2026-03-01T00:00:00Z");
    git(root, ["checkout", "-q", "feat/a"]);
    git(root, ["mv", "openspec/changes/a", "openspec/changes/archive-a"]);
    mkdirSync(join(root, "openspec/changes/archive"), { recursive: true });
    git(root, ["mv", "openspec/changes/archive-a", "openspec/changes/archive/2026-12-05-a"]);
    git(root, ["commit", "-q", "-m", "archive"], "2026-04-01T00:00:00Z");
    git(root, ["checkout", "-q", "main"]);
    expect(names(root)).toEqual(["a", "b"]);
  });
});

const question = (answer: string) =>
  `# Questions\n\n## Q1\n\n\`\`\`yaml\ncategory: scope\nquestion: Which?\noptions: [x, y]\nrecommendation: x\nowner: user\ntask: "1.1"\nasked_at: 2026-12-05T10:00:00Z\nanswer: ${answer}\nanswered_at: ${answer === "null" ? "null" : "2026-12-05T11:00:00Z"}\n\`\`\`\n`;

/** Archives the change on its branch with a later commit, then returns to `main`. */
function archiveOnBranch(root: string, change: string, extra: Record<string, string> = {}) {
  git(root, ["checkout", "-q", `feat/${change}`]);
  mkdirSync(join(root, "openspec/changes/archive"), { recursive: true });
  git(root, ["mv", `openspec/changes/${change}`, `openspec/changes/archive/2026-12-05-${change}`]);
  put(root, extra);
  git(root, ["add", "-A"]);
  git(root, ["commit", "-q", "-m", "archive"], "2026-04-01T00:00:00Z");
  git(root, ["checkout", "-q", "main"]);
}

describe("integrate queue states", () => {
  // spec: specfold-integrate#waits-for-a-dependency
  it("waits for a dependency that is not archived on the base", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z", { deps: ["b"] });
    finish(root, "b", "2026-03-01T00:00:00Z");
    expect(queue(root)).toEqual(["b:ready:ready to integrate", "a:waits:waits for b"]);
  });

  // spec: specfold-integrate#waits-for-a-change-that-is-not-a-candidate
  it("waits for a dependency that is no candidate", () => {
    const root = repo();
    commit(root, { "openspec/changes/b/tasks.md": OPEN }, "2026-01-02T00:00:00Z");
    git(root, ["update-ref", "refs/remotes/origin/main", "main"]);
    finish(root, "a", "2026-02-01T00:00:00Z", { deps: ["b"] });
    expect(queue(root)).toEqual(["a:waits:waits for b"]);
  });

  // spec: specfold-integrate#ready-to-integrate
  it("marks an active finished change ready", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    expect(queue(root)).toEqual(["a:ready:ready to integrate"]);
  });

  // spec: specfold-integrate#integrated
  it("marks an archived change that contains the base as integrated", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    archiveOnBranch(root, "a");
    expect(readQueue(root, "origin/main")).toMatchObject([{ change: "a", state: "integrated" }]);
  });

  // spec: specfold-integrate#integrated-branch-falls-behind
  it("marks an archived change ready again when the base moved on", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    archiveOnBranch(root, "a");
    commit(root, { "later.txt": "x\n" }, "2026-05-01T00:00:00Z");
    git(root, ["update-ref", "refs/remotes/origin/main", "main"]);
    expect(readQueue(root, "origin/main")).toMatchObject([{ change: "a", state: "ready" }]);
  });

  // spec: specfold-integrate#blocked-by-a-parked-question
  it("blocks a change with an open question", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z", {
      extra: { "openspec/changes/a/questions.md": question("null") },
    });
    expect(queue(root)).toEqual(["a:blocked:blocked: 1 open question"]);
  });

  // spec: specfold-integrate#blocked-by-a-malformed-questions-file
  it("blocks a change with a malformed questions file", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z", {
      extra: { "openspec/changes/a/questions.md": "not a questions file\n" },
    });
    expect(queue(root)).toEqual(["a:blocked:blocked: malformed questions.md"]);
  });

  // spec: specfold-integrate#questions-of-an-archived-change
  it("reads the questions of an archived change from its archive folder", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    archiveOnBranch(root, "a", {
      "openspec/changes/archive/2026-12-05-a/questions.md": question("null"),
    });
    expect(queue(root)).toEqual(["a:blocked:blocked: 1 open question"]);
  });

  // spec: specfold-integrate#dependency-cycle
  it("blocks every change of a dependency cycle and names the cycle", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z", { deps: ["b"] });
    finish(root, "b", "2026-03-01T00:00:00Z", { deps: ["a"] });
    expect(queue(root)).toEqual([
      "a:blocked:blocked: dependency cycle a -> b -> a",
      "b:blocked:blocked: dependency cycle a -> b -> a",
    ]);
  });

  // spec: specfold-integrate#several-dependencies-waited-for
  it("names every dependency it waits for", () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z", { deps: ["b", "c"] });
    expect(queue(root)).toEqual(["a:waits:waits for b, c"]);
  });
});

const lockText = (change: string, startedAt: string) =>
  JSON.stringify({ host: "box", change, started_at: startedAt });
const lastLine = (stdout: string) => stdout.trimEnd().split("\n").at(-1);

describe("specfold integrate list", () => {
  // spec: specfold-integrate#unknown-integrate-subcommand
  it("names the three subcommands for an unknown one", async () => {
    const result = await run(["integrate", "merge"], repo());
    expect(result.code).toBe(2);
    expect(result.stderr).toMatch(/list.*lock.*unlock/);
  });

  // spec: specfold-integrate#outside-git
  it("exits with 2 outside a git repository", async () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: [Decision]\n");
    expect((await run(["integrate", "list"], root)).code).toBe(2);
  });

  // spec: specfold-integrate#no-base-to-compare-with
  it("exits with 2 naming both bases when none exists", async () => {
    const root = repo();
    git(root, ["update-ref", "-d", "refs/remotes/origin/main"]);
    const result = await run(["integrate", "list"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("origin/HEAD");
    expect(result.stderr).toContain("origin/main");
  });

  // spec: specfold-integrate#empty-queue
  it("prints an empty queue and a free lock", async () => {
    expect(await run(["integrate", "list"], repo())).toEqual({
      code: 0,
      stdout: "no changes to integrate\nlock: free\n",
      stderr: "",
    });
  });

  // spec: specfold-integrate#lock-held-line
  it("ends with the line of the lock holder", async () => {
    const root = repo();
    const at = new Date(Date.now() - 3600_000).toISOString();
    writeFileSync(lockPath(root), lockText("a", at));
    const result = await run(["integrate", "list"], root);
    expect(result.code).toBe(0);
    expect(lastLine(result.stdout)).toBe(`lock: held by a since ${at} on box`);
  });

  // spec: specfold-integrate#old-lock
  it("marks an old lock stale in the lock line", async () => {
    const root = repo();
    writeFileSync(lockPath(root), lockText("a", new Date(Date.now() - 7 * 3600_000).toISOString()));
    expect(lastLine((await run(["integrate", "list"], root)).stdout)).toMatch(/, stale$/);
  });

  // spec: specfold-integrate#malformed-lock-line
  it("reports a malformed lock and still exits with 0", async () => {
    const root = repo();
    writeFileSync(lockPath(root), "not json");
    const result = await run(["integrate", "list"], root);
    expect(result.code).toBe(0);
    expect(lastLine(result.stdout)).toBe("lock: malformed, stale");
  });

  // spec: specfold-integrate#start-time-not-a-date
  it("reports a start time that is not a date as malformed", async () => {
    const root = repo();
    writeFileSync(lockPath(root), '{"host": "box", "change": "a", "started_at": "yesterday"}');
    const result = await run(["integrate", "list"], root);
    expect(result.code).toBe(0);
    expect(lastLine(result.stdout)).toBe("lock: malformed, stale");
  });

  // spec: specfold-integrate#queue-as-json
  it("prints the queue as JSON", async () => {
    const root = repo();
    finish(root, "a", "2026-02-01T00:00:00Z");
    const data = JSON.parse((await run(["integrate", "list", "--json"], root)).stdout);
    expect(data.queue).toMatchObject([
      { change: "a", branch: "feat/a", state: "ready", reason: "ready to integrate" },
    ]);
    expect(data.lock).toBeNull();
  });

  // spec: specfold-integrate#malformed-lock-as-json
  it("prints a malformed lock as JSON", async () => {
    const root = repo();
    writeFileSync(lockPath(root), "not json");
    const data = JSON.parse((await run(["integrate", "list", "--json"], root)).stdout);
    expect(data.lock).toEqual({ change: null, host: null, started_at: null, stale: true, malformed: true });
  });
});
