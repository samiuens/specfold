import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RUN_FILE, readClaim, writeClaim } from "../src/queue/claim.ts";
import { inFlight, pickNext, takenBranch } from "../src/queue/next.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, gateRepo, git, linkOpenspec, readyChange } from "./gate-helpers.ts";
import { run, tempDir } from "./helpers.ts";

const MARK = "x-ready: { by: human:alice, at: 2026-11-30T09:00:00+01:00 }\n";
const CLAIM = { change: "a", branch: "feat/a", started_at: "2026-11-30T20:00:00+01:00" };
const RUN_REASON = "first ready change with every dependency archived";

/** The files of the ready `demo` change under another name, with `x-depends-on: [deps]` and `extraMeta`. */
function changeAs(name: string, extraMeta = "", deps: string[] = [], dir = name): Record<string, string> {
  const meta = (content: string) =>
    content.replace("x-depends-on: []\n", `x-depends-on: [${deps.join(", ")}]\n`) + extraMeta;
  const files = Object.entries(readyChange()).map(([rel, content]) =>
    rel.startsWith("openspec/changes/demo/")
      ? [rel.replace("/demo/", `/${dir}/`), rel.endsWith(".openspec.yaml") ? meta(content) : content]
      : [rel, content],
  );
  return Object.fromEntries(files);
}

/** A change marked ready on `base`. */
const ready = (name: string, base: string, deps: string[] = []) =>
  changeAs(name, `x-base: ${base}\n${MARK}`, deps);

/** A change with task 1.1 ticked, so it is in progress. */
function inProgress(name: string): Record<string, string> {
  const files = changeAs(name);
  const tasks = `openspec/changes/${name}/tasks.md`;
  files[tasks] = (files[tasks] as string).replace("- [ ] 1.1 ", "- [x] 1.1 ");
  return files;
}

/** A repository with the kit's OpenSpec whose changes are built by `files` from the sha of `main`. */
function repo(files: (base: string) => Record<string, string>): string {
  const root = gateRepo();
  linkOpenspec(root);
  commit(root, files(git(root, "rev-parse", "main").trim()), "plan");
  return root;
}

/** Commits `files` on `main` as a merge would bring them and points `origin/main` at it. */
function merge(root: string, files: Record<string, string>): void {
  git(root, "checkout", "-q", "main");
  commit(root, files, "merged");
  git(root, "update-ref", "refs/remotes/origin/main", "main");
  git(root, "checkout", "-q", "work");
}

/** A stale `b` (a file of its group 1 changed on `origin/main` after its `x-base`) and `c` ready on the new base. */
function staleBReadyC(): string {
  const root = repo((base) => ready("b", base));
  merge(root, { "src/checkout/pay.ts": "export const pay = 1;\n" });
  git(root, "merge", "-q", "main");
  commit(root, ready("c", git(root, "rev-parse", "main").trim()), "plan c");
  return root;
}

const pick = (root: string, claim?: typeof CLAIM) => pickNext(requireConfig(root), root, claim);

describe("next: the pick", () => {
  // spec: specfold-queue#claim-resumes-first
  // spec: specfold-queue#resume-names-the-claim
  it("resumes the claim ahead of a stale plan and a ready change", () => {
    const root = staleBReadyC();
    expect(pick(root, CLAIM)).toMatchObject({
      action: "resume",
      change: "a",
      reason: "claimed on feat/a since 2026-11-30T20:00:00+01:00",
      queue: { ready: 1 },
    });
  });

  // spec: specfold-queue#stale-plan-parked-before-a-run
  it("parks a stale plan before running a ready change", () => {
    const root = staleBReadyC();
    expect(pick(root)).toMatchObject({
      action: "park",
      change: "b",
      reason: "needs refresh; R7 paths: src/checkout/pay.ts",
    });
  });

  // spec: specfold-queue#park-names-the-r7-paths
  it("names the R7 paths of a stale plan", () => {
    const root = repo((base) => {
      const b = ready("b", base);
      const tasks = "openspec/changes/b/tasks.md";
      b[tasks] = (b[tasks] as string)
        .replace("files: [src/checkout/**]", "files: [src/GROUP2/**]")
        .replace("files: [src/mail/**]", "files: [src/checkout/**]")
        .replace("files: [src/GROUP2/**]", "files: [src/mail/**]");
      return b;
    });
    merge(root, { "src/mail/send.ts": "export const send = 1;\n" });
    expect(pick(root)).toMatchObject({
      action: "park",
      change: "b",
      reason: "needs refresh; R7 paths: src/mail/send.ts",
    });
  });

  // spec: specfold-queue#unarchived-dependency-waits
  it("runs a change without dependencies while another waits for an unarchived one", () => {
    const root = repo((base) => ({ ...ready("a", base, ["b"]), ...inProgress("b"), ...ready("c", base) }));
    expect(pick(root)).toEqual({
      action: "run",
      change: "c",
      reason: RUN_REASON,
      queue: { ready: 2, low: 2, high: 8, hint: null },
    });
  });

  // spec: specfold-queue#ready-change-waiting-for-a-dependency
  it("names the dependency a waiting change waits for", () => {
    const root = repo((base) => ({ ...ready("a", base, ["b"]), ...inProgress("b") }));
    expect(pick(root)).toMatchObject({
      action: "none",
      change: null,
      reason: "no ready change can start: a waits for b",
    });
  });

  // spec: specfold-queue#archived-dependency
  it("runs a change whose dependency is archived", () => {
    const root = repo((base) => ({
      ...ready("a", base, ["b"]),
      ...changeAs("b", "", [], "archive/2026-11-01-b"),
    }));
    expect(pick(root)).toMatchObject({ action: "run", change: "a", reason: RUN_REASON });
  });

  // spec: specfold-queue#run-branch-exists
  it("skips a ready change with a local feat branch", () => {
    const root = repo((base) => ({ ...ready("a", base), ...ready("b", base) }));
    git(root, "branch", "feat/a");
    expect(pick(root)).toMatchObject({ action: "run", change: "b" });
  });

  // spec: specfold-queue#remote-run-branch-exists
  it("skips a ready change with a remote feat branch", () => {
    const root = repo((base) => ready("a", base));
    git(root, "update-ref", "refs/remotes/origin/feat/a", "HEAD");
    expect(pick(root)).toMatchObject({
      action: "none",
      change: null,
      reason: "no ready change can start: a has branch origin/feat/a",
    });
  });

  // spec: specfold-queue#refresh-branch-exists
  it("skips a stale plan with a plan branch", () => {
    const root = staleBReadyC();
    git(root, "branch", "plan/b");
    expect(pick(root)).toMatchObject({ action: "run", change: "c" });
  });

  // spec: specfold-queue#change-worktree-exists
  it("skips a ready change whose worktree folder exists", () => {
    const root = repo((base) => ({ ...ready("a", base), ...ready("b", base) }));
    mkdirSync(join(root, ".claude/worktrees/a"), { recursive: true });
    expect(pick(root)).toMatchObject({ action: "run", change: "b" });
  });

  // spec: specfold-queue#only-change-in-a-worktree
  it("gives none when the only ready change has a worktree folder", () => {
    const root = repo((base) => ready("a", base));
    mkdirSync(join(root, ".claude/worktrees/a"), { recursive: true });
    expect(pick(root)).toMatchObject({
      action: "none",
      change: null,
      reason: "no ready change can start: a has worktree .claude/worktrees/a",
    });
  });

  it("names the branch, then the worktree, in inFlight", () => {
    const root = repo(() => ({}));
    expect(inFlight(root, "x")).toBeUndefined();
    mkdirSync(join(root, ".claude/worktrees/x"), { recursive: true });
    expect(inFlight(root, "x")).toBe("worktree .claude/worktrees/x");
    git(root, "update-ref", "refs/remotes/origin/feat/x", "HEAD");
    expect(inFlight(root, "x")).toBe("branch origin/feat/x");
    git(root, "branch", "feat/x");
    expect(inFlight(root, "x")).toBe("branch feat/x");
  });

  /** A linked worktree `.claude/worktrees/<name>` of `root` on a new branch. */
  function linked(root: string, name: string): string {
    const dir = join(root, ".claude/worktrees", name);
    git(root, "worktree", "add", "-q", "-b", `wt/${name}`, dir, "HEAD");
    return dir;
  }

  // spec: specfold-queue#claim-in-a-change-worktree
  it("resumes the claim written into a linked worktree", () => {
    const root = repo((base) => ({ ...ready("a", base), ...ready("b", base) }));
    const dir = linked(root, "a");
    writeClaim(dir, CLAIM);
    expect(pickNext(requireConfig(dir), dir, readClaim(dir))).toMatchObject({
      action: "resume",
      change: "a",
    });
  });

  // spec: specfold-queue#main-checkout-holds-no-claim
  it("runs b in the main checkout while a's claim lives in its worktree", () => {
    const root = repo((base) => ({ ...ready("a", base), ...ready("b", base) }));
    writeClaim(linked(root, "a"), CLAIM);
    expect(readClaim(root)).toBeUndefined();
    expect(pickNext(requireConfig(root), root, readClaim(root))).toMatchObject({
      action: "run",
      change: "b",
    });
  });

  // spec: specfold-queue#next-inside-a-linked-worktree
  it("finds the main checkout's worktrees from inside a linked worktree", () => {
    const root = repo((base) => ({ ...ready("a", base), ...ready("b", base) }));
    linked(root, "a");
    const x = linked(root, "x");
    expect(pickNext(requireConfig(x), x, readClaim(x))).toMatchObject({ action: "run", change: "b" });
  });

  it("gives none with no ready changes", () => {
    const root = repo(() => changeAs("p"));
    expect(pick(root)).toEqual({
      action: "none",
      change: null,
      reason: "no ready changes",
      queue: { ready: 0, low: 2, high: 8, hint: "low" },
    });
  });

  it("finds a local branch before the remote one, and none outside git", () => {
    const root = repo(() => ({}));
    git(root, "update-ref", "refs/remotes/origin/feat/x", "HEAD");
    expect(takenBranch(root, "feat/x")).toBe("origin/feat/x");
    git(root, "branch", "feat/x");
    expect(takenBranch(root, "feat/x")).toBe("feat/x");
    expect(takenBranch(root, "feat/y")).toBeUndefined();
    expect(takenBranch(tempDir(), "feat/x")).toBeUndefined();
  });
});

describe("next: the command", () => {
  // spec: specfold-queue#run-as-text
  it("prints the action, reason, queue and hint as text", async () => {
    const root = repo((base) => ready("c", base));
    expect(await run(["next"], root)).toEqual({
      code: 0,
      stdout: [
        "run c",
        `reason: ${RUN_REASON}`,
        "queue: 1 ready (low 2, high 8)",
        "hint: 1 ready, below queue.low 2: plan more changes",
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(existsSync(join(root, RUN_FILE))).toBe(false);
  });

  // spec: specfold-queue#run-as-json
  // spec: specfold-queue#no-queue-block
  it("prints the pick as JSON with the default water marks", async () => {
    const root = repo((base) => ready("c", base));
    const result = await run(["next", "--json"], root);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      ok: true,
      action: "run",
      change: "c",
      reason: RUN_REASON,
      queue: { ready: 1, low: 2, high: 8, hint: "low" },
    });
  });

  // spec: specfold-queue#park-names-the-r7-paths
  // spec: specfold-queue#resume-names-the-claim
  // spec: specfold-queue#ready-change-waiting-for-a-dependency
  it("prints the park, resume and none lines with their reasons", async () => {
    const stale = staleBReadyC();
    expect((await run(["next"], stale)).stdout.split("\n").slice(0, 2)).toEqual([
      "park b",
      "reason: needs refresh; R7 paths: src/checkout/pay.ts",
    ]);
    writeClaim(stale, CLAIM);
    expect((await run(["next"], stale)).stdout.split("\n").slice(0, 2)).toEqual([
      "resume a",
      "reason: claimed on feat/a since 2026-11-30T20:00:00+01:00",
    ]);
    const waiting = repo((base) => ({ ...ready("a", base, ["b"]), ...inProgress("b") }));
    expect((await run(["next"], waiting)).stdout.split("\n").slice(0, 2)).toEqual([
      "none",
      "reason: no ready change can start: a waits for b",
    ]);
  });

  // spec: specfold-queue#empty-queue
  it("gives none with exit 0 when no change is active", async () => {
    const root = repo(() => ({}));
    const text = await run(["next"], root);
    expect(text).toMatchObject({ code: 0 });
    expect(text.stdout.split("\n")[0]).toBe("none");
    const json = await run(["next", "--json"], root);
    expect(json.code).toBe(0);
    expect(JSON.parse(json.stdout)).toMatchObject({
      action: "none",
      change: null,
      reason: "no ready changes",
    });
  });

  // spec: specfold-queue#claim-and-release-together
  it("rejects --claim with --release and any argument", async () => {
    const root = repo(() => ({}));
    const both = await run(["next", "--claim", "--release"], root);
    expect(both.code).toBe(2);
    expect(both.stderr).toContain("--claim and --release exclude each other");
    const extra = await run(["next", "c"], root);
    expect(extra.code).toBe(2);
    expect(extra.stderr).toContain("unexpected argument 'c'");
  });

  // spec: specfold-queue#claim-a-run
  it("claims a run on feat/<change>", async () => {
    const root = repo((base) => ready("c", base));
    const result = await run(["next", "--claim"], root);
    expect(result.code).toBe(0);
    expect(result.stdout.split("\n").slice(0, 2)).toEqual(["run c", "claimed c on feat/c"]);
    const claim = JSON.parse(readFileSync(join(root, RUN_FILE), "utf8"));
    expect(claim).toMatchObject({ change: "c", branch: "feat/c" });
    expect(claim.started_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/);
    const json = JSON.parse((await run(["next", "--claim", "--json"], root)).stdout);
    expect(Object.keys(json)).toEqual(["ok", "action", "change", "reason", "queue"]);
  });

  // spec: specfold-queue#claim-while-claimed
  it("resumes and leaves the claim as it is when claiming while claimed", async () => {
    const root = repo((base) => ready("c", base));
    const file = join(root, RUN_FILE);
    writeClaim(root, CLAIM);
    writeFileSync(file, readFileSync(file, "utf8").replace("\n}", ', "note": 1\n}'));
    const before = readFileSync(file, "utf8");
    const result = await run(["next", "--claim", "--json"], root);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ action: "resume", change: "a" });
    expect(readFileSync(file, "utf8")).toBe(before);
  });
});
