import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lockPath, readLock, releaseLock, takeLock } from "../src/integrate/lock.ts";
import { run, tempDir } from "./helpers.ts";

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

function repo() {
  const root = tempDir();
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  return root;
}

const lockFile = (root: string, content: string) => writeFileSync(lockPath(root), content);
const held = (root: string, change: string, hours: number, host = "box") =>
  lockFile(root, JSON.stringify({ host, change, started_at: ago(hours) }));

describe("integrate lock file", () => {
  // spec: specfold-integrate#lock-taken
  it("creates the lock in the git common dir with host, change and a start time with an offset", () => {
    const root = repo();
    const path = lockPath(root);
    expect(path).toBe(join(root, ".git", "specfold-integrate.lock"));
    expect(takeLock(path, "a").ok).toBe(true);
    const data = JSON.parse(readFileSync(path, "utf8"));
    expect(data.change).toBe("a");
    expect(typeof data.host).toBe("string");
    expect(data.started_at).toMatch(/T\d\d:\d\d:\d\d[+-]\d\d:\d\d$/);
    expect(data).not.toHaveProperty("pid");
  });

  // spec: specfold-integrate#lock-held
  it("refuses a second lock and keeps the file", () => {
    const root = repo();
    held(root, "a", 1);
    const before = readFileSync(lockPath(root), "utf8");
    const result = takeLock(lockPath(root), "b");
    expect(result).toMatchObject({ ok: false, lock: { change: "a", stale: false } });
    expect((result as { error: string }).error).toContain("'a'");
    expect(readFileSync(lockPath(root), "utf8")).toBe(before);
  });

  // spec: specfold-integrate#lock-shared-by-worktrees
  it("shares the lock between worktrees", () => {
    const root = repo();
    execFileSync(
      "git",
      ["-c", "user.name=T", "-c", "user.email=t@e.c", "commit", "-q", "--allow-empty", "-m", "x"],
      {
        cwd: root,
      },
    );
    execFileSync("git", ["worktree", "add", "-q", "-b", "other", join(root, "wt")], { cwd: root });
    expect(takeLock(lockPath(root), "a").ok).toBe(true);
    expect(lockPath(join(root, "wt"))).toBe(lockPath(root));
    expect(takeLock(lockPath(join(root, "wt")), "b")).toMatchObject({ ok: false, lock: { change: "a" } });
  });

  // spec: specfold-integrate#stale-lock-reported
  it("reports a stale lock and keeps it", () => {
    const root = repo();
    held(root, "a", 7);
    const result = takeLock(lockPath(root), "b");
    expect(result.ok).toBe(false);
    expect((result as { error: string }).error).toContain("stale");
    expect((result as { error: string }).error).toContain("specfold integrate unlock --stale");
    expect(readLock(lockPath(root))).toMatchObject({ change: "a", stale: true, malformed: false });
  });

  // spec: specfold-integrate#old-lock
  it("calls a lock older than 6 hours stale whatever its host", () => {
    const root = repo();
    held(root, "a", 7, "elsewhere");
    expect(readLock(lockPath(root))?.stale).toBe(true);
    held(root, "a", 5, "elsewhere");
    expect(readLock(lockPath(root))?.stale).toBe(false);
  });

  // spec: specfold-integrate#malformed-lock-is-stale
  it("treats a lock without the right fields as malformed and stale", () => {
    const root = repo();
    lockFile(root, '{"change": 3}');
    const result = takeLock(lockPath(root), "b");
    expect(result).toMatchObject({ ok: false, lock: { malformed: true, stale: true } });
    expect((result as { error: string }).error).toContain("malformed and stale");
    expect((result as { error: string }).error).toContain("specfold integrate unlock --stale");
    expect(readFileSync(lockPath(root), "utf8")).toBe('{"change": 3}');
  });

  // spec: specfold-integrate#start-time-not-a-date
  it("treats a start time that is not a date as malformed", () => {
    const root = repo();
    lockFile(root, '{"host": "box", "change": "a", "started_at": "yesterday"}');
    expect(readLock(lockPath(root))).toEqual({
      change: null,
      host: null,
      started_at: null,
      stale: true,
      malformed: true,
    });
  });

  // spec: specfold-integrate#own-lock-removed
  it("removes the lock of the change named", () => {
    const root = repo();
    held(root, "a", 1);
    expect(releaseLock(lockPath(root), "a", false)).toMatchObject({ ok: true, removed: true });
    expect(existsSync(lockPath(root))).toBe(false);
  });

  // spec: specfold-integrate#lock-of-another-change-kept
  it("keeps the lock of another change", () => {
    const root = repo();
    held(root, "a", 1);
    const result = releaseLock(lockPath(root), "b", false);
    expect(result.ok).toBe(false);
    expect((result as { error: string }).error).toContain("'a'");
    expect(existsSync(lockPath(root))).toBe(true);
  });

  // spec: specfold-integrate#own-change-on-a-malformed-lock
  it("refuses unlock <change> on a malformed lock and names unlock --stale", () => {
    const root = repo();
    lockFile(root, "not json");
    const result = releaseLock(lockPath(root), "a", false);
    expect(result.ok).toBe(false);
    expect((result as { error: string }).error).toContain("specfold integrate unlock --stale");
    expect(readFileSync(lockPath(root), "utf8")).toBe("not json");
  });

  // spec: specfold-integrate#live-lock-not-removed-as-stale
  it("keeps a live lock on unlock --stale", () => {
    const root = repo();
    held(root, "a", 1);
    expect(releaseLock(lockPath(root), "", true).ok).toBe(false);
    expect(existsSync(lockPath(root))).toBe(true);
  });

  // spec: specfold-integrate#stale-lock-removed-on-request
  it("removes a stale lock on unlock --stale", () => {
    const root = repo();
    held(root, "a", 7);
    expect(releaseLock(lockPath(root), "", true)).toMatchObject({ ok: true, removed: true });
    expect(existsSync(lockPath(root))).toBe(false);
  });

  // spec: specfold-integrate#malformed-lock-removed-on-request
  it("removes a malformed lock on unlock --stale", () => {
    const root = repo();
    lockFile(root, "not json");
    expect(releaseLock(lockPath(root), "", true)).toMatchObject({ ok: true, removed: true });
    expect(existsSync(lockPath(root))).toBe(false);
  });

  // spec: specfold-integrate#no-lock-to-remove
  it("has nothing to remove without a lock", () => {
    const root = repo();
    expect(releaseLock(lockPath(root), "a", false)).toEqual({ ok: true, removed: false, lock: null });
  });
});

/** A Specfold repository with `origin/main` and a finished change `a` on `feat/a`. */
function candidateRepo() {
  const root = tempDir();
  const g = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@e.c", ...args], { cwd: root });
  g("init", "-q", "-b", "main");
  writeFileSync(join(root, "specfold.yaml"), "types: [Decision]\n");
  g("add", "-A");
  g("commit", "-q", "-m", "base");
  g("update-ref", "refs/remotes/origin/main", "main");
  g("checkout", "-q", "-b", "feat/a");
  mkdirSync(join(root, "openspec/changes/a"), { recursive: true });
  writeFileSync(join(root, "openspec/changes/a/tasks.md"), "# Tasks\n\n## 1. W\n\n- [x] 1.1 Done\n");
  g("add", "-A");
  g("commit", "-q", "-m", "finish");
  g("checkout", "-q", "main");
  return root;
}

describe("specfold integrate lock and unlock", () => {
  // spec: specfold-integrate#unlock-with-change-and-stale
  it("refuses unlock <change> with --stale and removes nothing", async () => {
    const root = candidateRepo();
    held(root, "a", 7);
    const result = await run(["integrate", "unlock", "a", "--stale"], root);
    expect(result.code).toBe(2);
    expect(existsSync(lockPath(root))).toBe(true);
  });

  // spec: specfold-integrate#unlock-without-argument
  it("refuses unlock without a change or --stale", async () => {
    const root = candidateRepo();
    held(root, "a", 1);
    const before = readFileSync(lockPath(root), "utf8");
    const result = await run(["integrate", "unlock"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("unlock <change>");
    expect(result.stderr).toContain("unlock --stale");
    expect(readFileSync(lockPath(root), "utf8")).toBe(before);
  });

  // spec: specfold-integrate#lock-for-a-non-candidate
  it("refuses a lock for a change that is not in the queue", async () => {
    const root = candidateRepo();
    const result = await run(["integrate", "lock", "x"], root);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("'x'");
    expect(result.stderr).toContain("specfold integrate list");
    expect(existsSync(lockPath(root))).toBe(false);
  });

  // spec: specfold-integrate#lock-taken-as-json
  it("takes the lock for a candidate and prints it as JSON", async () => {
    const root = candidateRepo();
    const data = JSON.parse((await run(["integrate", "lock", "a", "--json"], root)).stdout);
    expect(data).toMatchObject({ ok: true, lock: { change: "a", stale: false, malformed: false } });
    expect(JSON.parse(readFileSync(lockPath(root), "utf8")).change).toBe("a");
  });

  // spec: specfold-integrate#lock-held-as-json
  it("prints a held lock as JSON with exit 1", async () => {
    const root = candidateRepo();
    held(root, "a", 1);
    const result = await run(["integrate", "lock", "b", "--json"], root);
    expect(result.code).toBe(1);
    const data = JSON.parse(result.stdout);
    expect(data.ok).toBe(false);
    expect(data.error).toContain("'a'");
    expect(data.lock).toMatchObject({ change: "a", stale: false, malformed: false });
  });

  // spec: specfold-integrate#unlock-as-json
  it("prints the removed lock as JSON", async () => {
    const root = candidateRepo();
    held(root, "a", 1);
    const data = JSON.parse((await run(["integrate", "unlock", "a", "--json"], root)).stdout);
    expect(data).toMatchObject({ ok: true, removed: true, lock: { change: "a" } });
  });

  // spec: specfold-integrate#nothing-to-unlock-as-json
  it("prints nothing to unlock as JSON", async () => {
    const root = candidateRepo();
    const result = await run(["integrate", "unlock", "--stale", "--json"], root);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, removed: false, lock: null });
  });

  // spec: specfold-integrate#no-lock-to-remove
  it("says there is no lock to remove", async () => {
    const result = await run(["integrate", "unlock", "a"], candidateRepo());
    expect(result).toEqual({ code: 0, stdout: "no lock to remove\n", stderr: "" });
  });
});
