import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { EnvError } from "../errors.ts";
import { git, gitSucceeds } from "../git.ts";
import { globToRegExp } from "../glob.ts";
import { localBase } from "../hooks/base.ts";
import { writeIfChanged } from "../hooks/install.ts";
import { defaultBranch } from "../migrate/repo.ts";
import { isoWithOffset } from "../new/command.ts";
import { writeClaim } from "../queue/claim.ts";
import { takenBranch } from "../queue/next.ts";

export const WORKTREES = ".claude/worktrees";
export const INDEX_FILE = ".specfold/wt-index";
const INCLUDE_FILE = ".worktreeinclude";

export interface Worktree {
  path: string;
  branch: string | undefined;
  locked: boolean;
}

export interface Outcome {
  lines: string[];
  /** False when something was refused or kept. */
  ok: boolean;
}

const LOCKFILES: [string, string[]][] = [
  ["package-lock.json", ["npm", "ci", "--prefer-offline"]],
  ["pnpm-lock.yaml", ["pnpm", "install", "--frozen-lockfile", "--prefer-offline"]],
  ["yarn.lock", ["yarn", "install", "--frozen-lockfile"]],
  ["bun.lock", ["bun", "install", "--frozen-lockfile"]],
  ["bun.lockb", ["bun", "install", "--frozen-lockfile"]],
];

const posix = (p: string) => p.split(sep).join("/");
const same = (a: string, b: string) => realpathSync(a) === realpathSync(b);

/** The main checkout: the parent of the absolute git common dir; worktrees of changes live in its `.claude/worktrees/` (Q43). */
export function mainCheckout(root: string): string {
  return dirname(git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim());
}

/** Every worktree of the repository, the main checkout first, from `git worktree list --porcelain`. */
export function listWorktrees(cwd: string): Worktree[] {
  return git(cwd, ["worktree", "list", "--porcelain"])
    .split("\n\n")
    .filter((block) => block.startsWith("worktree "))
    .map((block) => {
      const lines = block.split("\n");
      const field = (name: string) => lines.find((l) => l === name || l.startsWith(`${name} `));
      return {
        path: (field("worktree") as string).slice("worktree ".length),
        branch: field("branch")?.slice("branch refs/heads/".length),
        locked: field("locked") !== undefined,
      };
    });
}

/** Installs dependencies from the lockfile and records this worktree's index for test ports. */
export function setupWorktree(cwd: string, log: (text: string) => void): Outcome {
  const top = git(cwd, ["rev-parse", "--show-toplevel"]).trim();
  const lines: string[] = [];
  const lock = LOCKFILES.find(([file]) => existsSync(join(top, file)));
  if (lock) {
    const [command, ...args] = lock[1] as [string, ...string[]];
    const run = spawnSync(command, args, { cwd: top, encoding: "utf8" });
    log(`${run.stdout ?? ""}${run.stderr ?? ""}`);
    if (run.error || run.status !== 0)
      throw new EnvError(
        `${lock[1].join(" ")} failed${run.error ? `: ${run.error.message}` : ` with exit ${run.status}`}`,
      );
    lines.push(`install: ${lock[1].join(" ")}`);
  } else lines.push("install: no lockfile found, nothing installed");
  const index = listWorktrees(top).findIndex((w) => existsSync(w.path) && same(w.path, top));
  writeIfChanged(join(top, INDEX_FILE), `${index}\n`);
  lines.push(`index: ${index} (${INDEX_FILE})`);
  return { lines, ok: true };
}

/** `.worktreeinclude` patterns: a trailing `/` names a folder, no `/` matches a base name anywhere. */
function includes(pattern: string, entry: string): boolean {
  const p = pattern.replace(/^\//, "");
  const path = entry.replace(/\/$/, "");
  if (p.endsWith("/")) return entry === p || entry.startsWith(p);
  if (!p.includes("/")) return globToRegExp(p).test(basename(path));
  return globToRegExp(p).test(path);
}

/** Copies the gitignored files `.worktreeinclude` names from `root` into `target`. */
function copyIncluded(root: string, target: string): string[] {
  const file = join(root, INCLUDE_FILE);
  if (!existsSync(file)) return [];
  const patterns = readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
  const ignored = git(root, ["ls-files", "--others", "--ignored", "--exclude-standard", "--directory"])
    .split("\n")
    .filter(Boolean);
  const copied = ignored.filter((entry) => patterns.some((p) => includes(p, entry)));
  for (const entry of copied) cpSync(join(root, entry), join(target, entry), { recursive: true });
  return copied;
}

/** Entry names directly inside `ref:dir`; none when the folder is missing. */
function listTree(root: string, ref: string, dir: string): string[] {
  try {
    return execFileSync("git", ["ls-tree", "--name-only", `${ref}:${dir}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\n")
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** A worktree for a change in the main checkout, on a new branch `feat/<change>` from the default branch, with its claim, included files and setup. */
export function newWorktree(root: string, change: string, log: (text: string) => void): Outcome {
  const main = mainCheckout(root);
  const branch = `feat/${change}`;
  const start = localBase(root);
  if (start === undefined)
    throw new EnvError("no default branch to start from: neither origin/HEAD nor origin/main exists");
  if (!listTree(root, start, "openspec/changes").includes(change) || change === "archive")
    return {
      lines: [`'${change}' is not an active change in ${start}; merge the plan PR of ${change} first`],
      ok: false,
    };
  const taken = takenBranch(root, branch);
  if (taken) return { lines: [`branch '${taken}' already exists`], ok: false };
  const path = join(main, WORKTREES, change);
  const rel = posix(relative(main, path));
  if (existsSync(path)) return { lines: [`${rel} already exists`], ok: false };
  git(root, ["worktree", "add", "--quiet", "--no-track", "-b", branch, path, start]);
  writeClaim(path, { change, branch, started_at: isoWithOffset(new Date()) });
  const lines = [`created ${rel} on branch ${branch}`];
  for (const entry of copyIncluded(main, path)) lines.push(`copied ${entry}`);
  lines.push(...setupWorktree(path, log).lines);
  return { lines, ok: true };
}

/** True when `root` is the main checkout: its git dir is the common dir. */
const inMainCheckout = (root: string) =>
  same(
    git(root, ["rev-parse", "--path-format=absolute", "--git-dir"]).trim(),
    git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim(),
  );

/** Claims the clean linked worktree it runs in for a change: branch `feat/<change>` at the default branch (or, with `resume`, the existing local one), with its claim, included files and setup. */
export function claimWorktree(
  root: string,
  change: string,
  resume: boolean,
  log: (text: string) => void,
): Outcome {
  const refuse = (text: string): Outcome => ({ lines: [text], ok: false });
  const top = git(root, ["rev-parse", "--show-toplevel"]).trim();
  if (inMainCheckout(top)) return refuse("this is the main checkout; run wt claim in a linked worktree");
  if (git(top, ["status", "--porcelain", "--untracked-files=all"]).trim() !== "")
    return refuse("the worktree has uncommitted or untracked changes");
  const main = mainCheckout(top);
  const branch = `feat/${change}`;
  const start = localBase(top);
  if (start === undefined)
    throw new EnvError("no default branch to start from: neither origin/HEAD nor origin/main exists");
  if (!listTree(top, start, "openspec/changes").includes(change) || change === "archive")
    return refuse(`'${change}' is not an active change in ${start}; merge the plan PR of ${change} first`);
  const current = git(top, ["branch", "--show-current"]).trim() || undefined;
  if (resume) {
    if (!gitSucceeds(top, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]))
      return refuse(`no local branch '${branch}' to resume`);
    const holder = listWorktrees(top).find((w) => w.branch === branch && !same(w.path, top));
    if (holder) return refuse(`branch '${branch}' is checked out in ${posix(relative(main, holder.path))}`);
  } else {
    const taken = takenBranch(top, branch);
    if (taken) return refuse(`branch '${taken}' already exists`);
  }
  const lines: string[] = [];
  if (resume) {
    if (current !== branch) git(top, ["switch", "--quiet", branch]);
    lines.push(`switched to branch ${branch}`);
    if (current !== undefined && current !== branch) {
      if (git(top, ["rev-list", "--count", `${start}..${current}`]).trim() === "0") {
        git(top, ["branch", "-D", current]);
        lines.push(`removed empty branch ${current}`);
      } else lines.push(`kept branch ${current}: it has commits beyond ${start}`);
    }
  } else {
    if (current === undefined) git(top, ["switch", "--quiet", "--no-track", "-c", branch]);
    else git(top, ["branch", "-m", branch]);
    git(top, ["reset", "--quiet", "--hard", start]);
    lines.push(`claimed ${posix(relative(main, top))} on branch ${branch} at ${start}`);
  }
  writeClaim(top, { change, branch, started_at: isoWithOffset(new Date()) });
  for (const entry of copyIncluded(main, top)) lines.push(`copied ${entry}`);
  lines.push(...setupWorktree(top, log).lines);
  return { lines, ok: true };
}

/** Commits on `branch` that `base` lacks; rebased commits count as merged. */
const unmerged = (root: string, base: string, branch: string) =>
  git(root, ["cherry", base, branch])
    .split("\n")
    .filter((l) => l.startsWith("+")).length;

/** True when `base`'s tree holds `openspec/changes/archive/<date>-<change>/`: a squash-merged change branch. */
function archivedOn(root: string, base: string, change: string): boolean {
  const name = new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${change.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  return listTree(root, base, "openspec/changes/archive").some((n) => name.test(n));
}

/** Why `branch` is not merged into `base`, or undefined when it is; a `feat/<change>` branch also counts once archived there. */
function notMerged(root: string, base: string, branch: string): string | undefined {
  if (unmerged(root, base, branch) === 0) return undefined;
  if (branch.startsWith("feat/") && archivedOn(root, base, branch.slice("feat/".length))) return undefined;
  return `not merged into ${base}`;
}

/** Removes clean worktrees under `.claude/worktrees/` and local `omp/task/*` branches merged into `ref` (origin's default branch by default), keeping the base's and the current worktree and lists the others. */
export function cleanWorktrees(root: string, ref?: string): Outcome {
  if (ref !== undefined && !gitSucceeds(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]))
    throw new EnvError(`unknown base '${ref}'; nothing was removed`);
  const main = mainCheckout(root);
  const folder = join(main, WORKTREES);
  /** A folder directly inside `.claude/worktrees/`. */
  const isCandidate = (w: Worktree) => {
    if (!existsSync(folder) || !existsSync(w.path)) return false;
    const rel = relative(realpathSync(folder), realpathSync(w.path));
    return rel !== "" && !rel.startsWith("..") && !rel.includes(sep);
  };
  const candidates = listWorktrees(root).filter(isCandidate);
  const base = ref ?? localBase(root) ?? defaultBranch(root, undefined);
  const here = realpathSync(git(root, ["rev-parse", "--show-toplevel"]).trim());
  const lines: string[] = [];
  let ok = true;
  for (const w of candidates) {
    const rel = posix(relative(realpathSync(main), realpathSync(w.path)));
    const guard =
      w.branch === base
        ? "branch is the base"
        : realpathSync(w.path) === here
          ? "current worktree"
          : undefined;
    if (guard) {
      lines.push(`kept ${rel}: ${guard}`);
      continue;
    }
    const reason = w.locked
      ? "locked, probably by a running agent"
      : w.branch === undefined
        ? "no branch"
        : git(w.path, ["status", "--porcelain"]).trim() !== ""
          ? "uncommitted changes"
          : notMerged(root, base, w.branch);
    if (reason) {
      lines.push(`kept ${rel}: ${reason}`);
      ok = false;
      continue;
    }
    git(root, ["worktree", "remove", w.path]);
    git(root, ["branch", "-D", w.branch as string]);
    lines.push(`removed ${rel} and branch ${w.branch}`);
  }
  const checkedOut = new Set(listWorktrees(root).map((w) => w.branch));
  const tasks = git(root, ["for-each-ref", "--format=%(refname:short)", "refs/heads/omp/task/"])
    .split("\n")
    .filter(Boolean);
  for (const branch of tasks) {
    const reason = checkedOut.has(branch) ? "checked out" : notMerged(root, base, branch);
    if (reason) {
      lines.push(`kept ${branch}: ${reason}`);
      ok = false;
      continue;
    }
    git(root, ["branch", "-D", branch]);
    lines.push(`removed branch ${branch}`);
  }
  if (lines.length === 0) lines.push(`no worktrees under ${WORKTREES}/`);
  return { lines, ok };
}
