// The merge queue's lock file in the git common dir. see knowledge: /capabilities/specfold-parallel.md
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";
import { git } from "../git.ts";

export const LOCK_FILE = "specfold-integrate.lock";
/** A lock older than this is stale. */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;
export const STALE_HINT = "specfold integrate unlock --stale";

export interface LockInfo {
  change: string | null;
  host: string | null;
  started_at: string | null;
  stale: boolean;
  malformed: boolean;
}

/** The lock file's path, shared by every worktree of the repository. */
export const lockPath = (cwd: string): string =>
  join(resolve(cwd, git(cwd, ["rev-parse", "--git-common-dir"]).trim()), LOCK_FILE);

const MALFORMED: LockInfo = { change: null, host: null, started_at: null, stale: true, malformed: true };

/** The lock at `path`, or undefined when there is none; an unreadable shape is malformed and stale. */
export function readLock(path: string, now = Date.now()): LockInfo | undefined {
  if (!existsSync(path)) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return MALFORMED;
  }
  const o = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  const { change, host, started_at } = o;
  if (typeof change !== "string" || typeof host !== "string" || typeof started_at !== "string")
    return MALFORMED;
  const started = Date.parse(started_at);
  if (Number.isNaN(started)) return MALFORMED;
  return { change, host, started_at, stale: now - started > STALE_AFTER_MS, malformed: false };
}

/** A local ISO 8601 time with its offset. */
export function isoWithOffset(date: Date): string {
  const p = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const off = -date.getTimezoneOffset();
  return (
    `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T` +
    `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}` +
    `${off < 0 ? "-" : "+"}${p(Math.trunc(off / 60))}:${p(off % 60)}`
  );
}

/** The line `integrate list` prints for a lock. */
export function lockLine(lock: LockInfo | undefined): string {
  if (!lock) return "lock: free";
  if (lock.malformed) return "lock: malformed, stale";
  return `lock: held by ${lock.change} since ${lock.started_at} on ${lock.host}${lock.stale ? ", stale" : ""}`;
}

export type LockResult = { ok: true; lock: LockInfo } | { ok: false; error: string; lock: LockInfo };

/** Why an existing lock refuses a new one. */
function heldBy(lock: LockInfo): LockResult {
  if (lock.malformed)
    return {
      ok: false,
      lock,
      error: `the lock file is malformed and stale; run '${STALE_HINT}' to remove it`,
    };
  if (lock.stale)
    return {
      ok: false,
      lock,
      error: `the lock of '${lock.change}' is stale (since ${lock.started_at} on ${lock.host}); run '${STALE_HINT}' to remove it`,
    };
  return {
    ok: false,
    lock,
    error: `the lock is held by '${lock.change}' since ${lock.started_at} on ${lock.host}`,
  };
}

/** Creates the lock exclusively; an existing lock, live, stale or malformed, is reported and kept. */
export function takeLock(path: string, change: string): LockResult {
  const existing = readLock(path);
  if (existing) return heldBy(existing);
  const started_at = isoWithOffset(new Date());
  const host = hostname();
  try {
    writeFileSync(path, `${JSON.stringify({ host, change, started_at }, null, 2)}\n`, { flag: "wx" });
  } catch (error) {
    if ((error as { code?: string }).code !== "EEXIST") throw error;
    const raced = readLock(path);
    if (raced) return heldBy(raced);
  }
  return { ok: true, lock: { change, host, started_at, stale: false, malformed: false } };
}

export type UnlockResult =
  | { ok: true; removed: boolean; lock: LockInfo | null }
  | { ok: false; error: string; lock: LockInfo };

/** Removes the lock of change `target`, or with `stale` a stale or malformed lock whoever holds it. */
export function releaseLock(path: string, target: string, stale: boolean): UnlockResult {
  const lock = readLock(path);
  if (!lock) return { ok: true, removed: false, lock: null };
  if (stale) {
    if (!lock.stale)
      return {
        ok: false,
        lock,
        error: `the lock of '${lock.change}' is not stale (since ${lock.started_at})`,
      };
  } else if (lock.malformed) {
    return { ok: false, lock, error: `the lock file is malformed; run '${STALE_HINT}' to remove it` };
  } else if (lock.change !== target) {
    return { ok: false, lock, error: `the lock is held by '${lock.change}', not '${target}'` };
  }
  rmSync(path, { force: true });
  return { ok: true, removed: true, lock };
}
