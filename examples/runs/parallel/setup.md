# Parallel run: setup and planning

Setup of the recorded run of `add-parallel-changes` (tasks 16.1 and 16.2), done on 2026-12-05 in the main session with the user. The run itself is in [README.md](README.md).

## Repository

- **Copy:** `examples/sample-app` copied to `/home/smi/repos/specfold-parallel-run`, outside the kit, with `git init -b main`.
- **Payload of this branch:** the template's `scripts/specfold.mjs`, `.agents/skills/` (with `sf-parallel` and `sf-integrate`) and `.claude/agents/` (with `change-runner`) copied over the sample app's kit 0.9.0 files; `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` set to `2` in `.claude/settings.json`; `specfold agents sync` linked the two new skills into `.claude/skills/`.
- **Remote:** a bare local repository, `/home/smi/repos/specfold-parallel-run.git`, as `origin`, with `git remote set-head origin main`. Rebase, push and fetch run for real; there is no GitHub, so pull requests and merges are local `--ff-only` merges into `main`, pushed to `origin`, and recorded as such (the user's choice).
- **Ignore file:** the sample app has no `.gitignore` (see the omp run), so the template's `.gitignore` was added, plus `.specfold/hooks/` and `node_modules/`.
- **Toolchain:** the kit's `flake.nix`, `flake.lock` and `.envrc` (`use flake`, `layout node`) were copied in and committed, so a session started in the copy gets Node 22, git and gh from the devShell. The sample app expects OpenSpec two folders up in the kit, so `@fission-ai/openspec` 1.15.0 (the kit's pin) became a devDependency of the copy. In a clean environment the devShell gives Node 22.23.5 and OpenSpec 1.15.0 from `node_modules/.bin`, `doctor` reports D3 ok and `npm test` passes. The user runs `direnv allow` once in the copy.
- **Checks:** `specfold hooks install`; `specfold doctor` reports no errors. `specfold parallel set --changes 2`, then `parallel show` (with the environment's depth override unset):

  ```
  subagent limit: not set, so the tool's default applies (Claude Code: 20)
  change limit: 2 (from .specfold/local.yaml)
  spawn depth: 2 (from .claude/settings.json)
  slots: 2, 9 implementers per change runner
  load: 18 implementers at once
  ```

## Plan

Three small changes, each with a short brief the user approved in one answer, written by a spec writer, reviewed together by one plan critic, revised, and approved as task breakdowns:

| Change | Group 1 owns | Knowledge group owns | `x-depends-on` |
| --- | --- | --- | --- |
| `add-priorities` | `src/priority.js`, `test/priority.test.js` | `capabilities/priorities.md`, `decisions/priorities-beside-the-item.md` | `[]` |
| `add-tags` | `src/tags.js`, `test/tags.test.js` | `capabilities/tags.md`, `decisions/tags-as-lowercase-words.md` | `[]` |
| `add-tag-filter` | `src/tag-filter.js`, `test/tag-filter.test.js` | `capabilities/tag-filter.md` | `[add-tags]` |

`add-priorities` and `add-tags` run in parallel; both add a decision concept, so the second to integrate meets a conflict in `knowledge/decisions/index.md` (and `knowledge/capabilities/index.md`, `knowledge/log.md`). `add-tag-filter` imports `normalizeTag` from `src/tags.js`, so it can only start after `add-tags` merged.

Each plan was committed on `plan/<change>` and merged into `main` with `--no-ff`, standing in for a merged plan PR, so `wt new` finds the change on `origin/main` (Q29).

```
$ node scripts/specfold.mjs status --ready
add-priorities
add-tags
add-tag-filter  after add-tags
$ node scripts/specfold.mjs wt plan --ready
batch 1: add-priorities, add-tags
skipped add-tag-filter: waits for add-tags
wt plan: 2 active changes in 1 batch, 2 slots (parallel.max_changes 2, subagent limit 20)
```

## Findings while setting up

- **The pre-push gate blocks plan-only pushes.** Pushing the three merged plans to `origin` failed in the copy's `pre-push` hook with G15 (27 scenarios without a test reference): the known backlog item `g15-blocks-plan-only-prs`. With the user's approval the copy's `main` was pushed once with `--no-verify`.
- **The plan critic found two packet gaps:** a task packet names neither the change's `x-depends-on` (an implementer of `add-tag-filter` would not know that `src/tags.js` must exist) nor the ops of `knowledge.md` (the knowledge group's task only says "listed in `knowledge.md`"). The demo works around both in the task text.
- **The sample app held an old, unfinished `add-priorities` folder** (a `priority` field on the item); the spec writer replaced it to match the approved brief.
- **This session could not drive the run.** It was started with spawn depth 1 (the kit's settings before this change), and Claude Code reads the setting at session start, so the run needs a new session in the copy.

## First attempt (stopped, 2026-12-05)

The first `/sf-parallel` session in the copy (started from Orca, with the payload before Q60) stopped before any work. The orchestrator created both worktrees with `wt new`, `add-priorities` and `add-tags` on their `feat/` branches at `97fd55e`, and started two change runners. Each one's first `EnterWorktree(path: .claude/worktrees/<change>)` was refused: "the current working directory … is the repository root, not an isolated worktree — switching is only available to sessions whose working directory is inside a worktree of this repository". Both ended `TAKEN` without changing anything. `add-tag-filter` never started. The orchestrator kept both worktrees as the skill says, `integrate list` printed `no changes to integrate` / `lock: free`, and no question was parked.

A probe from the kit session showed the other path is closed too: a subagent with `isolation: worktree` may not switch into a different worktree either ("would not give this agent write access there"). The earlier hook probe had passed only because its target sat inside the probing session's own worktree. So Q4 cannot work for subagents. Q60 to Q65 replace it: the change runner gets `isolation: worktree` and claims the worktree Claude Code makes for it with `specfold wt claim <change>` (`--resume` after a restart). `wt new` stays for the fallback flow.

**Reset for the second attempt (task 19.3):**
- Removed both worktrees and the branches `feat/add-priorities` and `feat/add-tags`.
- Copied the new payload (bundle, skills, `change-runner`) into the copy, ran `agents sync`, ignored `.direnv/`, and committed and pushed `59fc7e6` (`--no-verify`, as above).
- Smoke-tested `wt claim` by hand in two worktrees named like Claude Code's (`.claude/worktrees/agent-test` and `agent-two` on `worktree-agent-*`):
  - the first claimed `feat/add-tags` at `origin/main` and wrote `.specfold/run.json`;
  - in the main checkout, `wt claim` refused, and the second claim was refused because `feat/add-tags` already existed (exit 1 each);
  - after the first worktree was removed, `wt claim add-tags --resume` switched the second to `feat/add-tags` and deleted its empty `worktree-agent-two` branch.

  Both test worktrees and the branch were removed again, so `git worktree list` shows only the main checkout.
