---
name: sf-run
description: Work the queue of ready changes without the user - specfold next picks each change, sf-apply implements it on feat/<change>, then verify, archive, sync, and push, PR and merge as permissions.unattended allows.
---

# sf-run

Use this to work through the queue of ready changes on the default branch without the user. `specfold next` picks what comes next; you implement each change to the end as `sf-apply` does, and act outward only as far as `permissions.unattended` allows.

## Start

Run it in a main session started for unattended work; in Claude Code with `claude --settings .claude/settings.unattended.json`. The user may give a limit (`--max <n>`, or "at most n changes"); without one there is none.

Once at the start:

- Read `node scripts/specfold.mjs permissions show --unattended --json`. When `ok` is false, stop and report its `problems`.
- Read `node scripts/specfold.mjs autonomy show`.
- Find the default branch as `git symbolic-ref --short refs/remotes/origin/HEAD`, else `origin/main`; the branch name is the part after `origin/`. Below, `<default>` is that name.

## Unattended rules

Nobody answers, so every point where `sf-apply` or `AGENTS.md` would ask the user parks instead:

- An assumption or `PARKED` group with effect `ask` is recorded with `questions add` under its category, as for effect `park`.
- A split proposal that changes scope parks with category `scope`.

Outward actions follow the unattended levels: `allow` is done, `deny` is skipped with every action after it, and `ask` for `push` or `open-pr` parks the change with category `permissions` before archive (an archived change can no longer park). `merge-pr` other than `allow` leaves the PR open for the user.

Never force-push, never push tags, never close a PR, never commit to the default branch.

## Loop

1. `git fetch origin`.
2. `node scripts/specfold.mjs next --json` (without `--claim`; the claim lives in the worktree). On `resume`, go to [Resume](#resume).
3. Require a clean tree (`git status --porcelain` prints nothing), then `git switch <default>` and `git merge --ff-only origin/<default>`. If any of the three fails, stop the run and report it.
4. `none` stops the run; `park` goes to [Park a stale plan](#park-a-stale-plan); `run` goes to [Run](#run).

Any `specfold next` call of the run, and `next --release`, that exits with 2 (a malformed claim, a broken setting, a CLI older than the repository's kit) stops the run: leave `.specfold/run.json` as it is, never release or delete it, and report the command's stderr. The user fixes the cause, by hand with `specfold next --release` when the claim is the problem.

With `parallel.max_changes` above 1 (`node scripts/specfold.mjs parallel show`), use the `sf-parallel` skill instead: it runs several changes at once. This skill stays the one-change loop.

## Park a stale plan

For action `park`, a change whose plan needs a refresh:

1. `git switch -c plan/<change>`.
2. `node scripts/specfold.mjs questions add <change> --category scope --question "<change> needs a refresh: <the R7 paths from reason> changed on <default> since its x-base. Refresh the plan with sf-plan?" --option "refresh the plan" --option "drop the change" --recommendation "refresh the plan"`.
3. Commit `questions.md`.
4. `git push -u origin plan/<change>` only when `push` is `allow`. Open no PR.
5. `git switch <default>`, then back to step 1 of the [Loop](#loop).

A stale plan holds no claim and does not count toward the limit.

## Run

For action `run`:

1. `node scripts/specfold.mjs wt new <change>`: it creates `feat/<change>` from the default branch in `.claude/worktrees/<change>` and writes the claim into that worktree. When it refuses because the branch or the folder is taken, another session got there first: run `next` again, back to step 2 of the [Loop](#loop). Any other refusal stops the run and is reported.
2. Enter the worktree before the first write: `EnterWorktree` with its path in Claude Code, `cd` in other tools.
3. Work the change as `sf-apply` does (dispatch, collect, merge, split, assumptions and parked questions), under the [unattended rules](#unattended-rules). Merge conflicts in `knowledge/**/index.md` (regenerate) and `knowledge/log.md` (union) are resolved as there; any other conflict: `git merge --abort` and park with category `scope`, naming the conflicting paths and the group. When nothing can be dispatched because the change parked, go to [Park](#park).
4. Verify with a `verifier`. On `FINDINGS`, send them to the owning groups as `sf-apply` step 8 does and verify again. After the second fix round, open findings park the change with category `scope`, the question listing them. The change stays active and unarchived.
5. [Integrate](#integrate) it.
6. Leave the worktree: `ExitWorktree` with `keep` (or `cd` back to the main checkout), then `node scripts/specfold.mjs wt clean --base origin/<default>` from the main checkout. Removing the worktree removes its claim, and that is the release. Use `node scripts/specfold.mjs next --release` only for a run that gives up inside the worktree. Count the change, `git switch <default>`, and stop when the limit is reached; else back to step 1 of the [Loop](#loop).

## Integrate

The finish goes through the merge queue, one change at a time, so the change lands on what merged before it:

1. `node scripts/specfold.mjs integrate list --json`: take the change when it is `ready`; when it waits, stop and report why. Then take the integrate lock with `node scripts/specfold.mjs integrate lock <change>`; a held lock stops the run and is reported.
2. `git fetch origin`, then rebase `feat/<change>` onto `origin/<default>`. Regenerate `knowledge/**/index.md` with `node scripts/specfold.mjs index`, rebuild the files in `refresh.ignore` with their documented commands, merge `knowledge/log.md` by union. Any other conflict: `git rebase --abort` and park with category `scope`, naming the paths.
3. When the rebase pulled commits, verify again with a `verifier`; one fix round, and findings still open park the change.
4. Check the outward actions the run would reach, on the still active change, because an archived change can no longer park: an `ask` for `push` or `open-pr` parks with category `permissions`, naming the action and `feat/<change>`. When `merge-pr` is `allow`, find the merge method: `gh repo view --json rebaseMergeAllowed,squashMergeAllowed,mergeCommitAllowed`, the first allowed of `--rebase`, `--squash` and `--merge`; when none is allowed, park with category `permissions`. The force-push check: when `origin/feat/<change>` exists and is not an ancestor of the rebased branch, and `force-push` is not `allow`, park with category `permissions`; never force-push without `allow`.
5. Archive (`openspec archive <change> --yes`) and commit. Start `knowledge-curator` to run `sf-sync` without its retro. Then log the retro as skipped: `node scripts/specfold.mjs log add --kind Retro "<change>: retro skipped (unattended)"`, and commit.
6. Push only now, at the change's turn:
   - `push` `allow`: `git push -u origin feat/<change>`, with `--force-with-lease` only when step 4 found the force-push needed and `force-push` is `allow`.
   - `open-pr` `allow`: `gh pr create --base <default> --head feat/<change>` with the title and body the repository's PR template asks for, the `## Assumptions` section from `node scripts/specfold.mjs assumptions list <change> --markdown` and the template's `Assumptions:` line filled, as `sf-apply` does, plus a line that `sf-run` made it unattended.
   - `merge-pr` `allow`: wait with `gh pr checks <pr> --watch --fail-fast` and, when it exits 0, run `gh pr merge <pr>` with the method found in step 4, adding `--delete-branch` only when `delete-remote-branch` is `allow`.

   Failing checks or a refused merge leave the PR open; so does a resumed run whose method check now finds no allowed method, because the change is already archived.
7. `node scripts/specfold.mjs integrate unlock <change>`, also after a park, so the next change can take its turn.

## Park

For any park during a run: commit `questions.md` and `assumptions.md` on `feat/<change>`, push it only when `push` is `allow`, open no PR, release the lock with `integrate unlock <change>` when held, then step 6 of [Run](#run). The branch keeps the change out of the queue until the user answers on it and finishes it, or deletes it.

## Resume

For action `resume`, with the change and branch from the claim:

- A worktree holds `feat/<change>` (`git worktree list`: `.claude/worktrees/<change>`, or an agent worktree left by `sf-parallel`): enter it (`EnterWorktree`, or `cd`).
- The branch exists without a worktree (`feat/<change>` locally or as `origin/feat/<change>`): `git worktree add .claude/worktrees/<change> feat/<change>` (with `--track -b feat/<change> origin/feat/<change>` instead when only the remote branch exists), enter it, and continue. Stop the run when that fails. Never start a fresh branch from the default branch while either exists.
- Neither exists: back to step 1 of [Run](#run).
- The change is active and parked (`node scripts/specfold.mjs status` shows `parked`): [Park](#park).
- The change is active otherwise: [Run](#run) from step 3; `sf-apply` starts at the first open group (`node scripts/specfold.mjs status <change>`), and verify follows when every task is done.
- The change is archived on the branch (`openspec/changes/archive/<date>-<change>/` exists): [Integrate](#integrate) from step 5 at the first step not done yet: sync and retro when `knowledge/log.md` has no `<change>: retro skipped (unattended)` entry, then the push, skipping it when `origin/<branch>` is up to date and a PR when `gh pr view <branch>` finds one.
- The change is neither active nor archived on the branch: `node scripts/specfold.mjs next --release`, report it, back to step 1 of the [Loop](#loop).

## Report

At the end, report:

- each change with its outcome: merged, PR open with its URL, branch kept local, or parked with its question ids;
- each stale plan parked on `plan/<change>`;
- the last `queue` hint from `next`;
- `node scripts/specfold.mjs questions list` when it lists anything.

## Rules

- Only the main session runs this skill and spawns subagents. Several changes at once belong to `sf-parallel`.
- Subagents return summaries, never raw file contents.
- Pass packets verbatim, as in `sf-apply`.
