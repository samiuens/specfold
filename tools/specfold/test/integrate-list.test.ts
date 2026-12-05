import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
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
  commit(root, { "specfold.yaml": "types: [Decision]\n", "README.md": "x\n" }, "2026-01-01T00:00:00Z", "base");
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
