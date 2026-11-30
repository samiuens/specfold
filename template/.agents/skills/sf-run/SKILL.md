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
2. `node scripts/specfold.mjs next --json`. On `resume`, go to [Resume](#resume).
3. Require a clean tree (`git status --porcelain` prints nothing), then `git switch <default>` and `git merge --ff-only origin/<default>`. If any of the three fails, stop the run and report it.
4. `node scripts/specfold.mjs next --claim --json`: `none` stops the run; `park` goes to [Park a stale plan](#park-a-stale-plan); `run` goes to [Run](#run).

Any `specfold next` call of the run, with or without `--claim`, and `next --release`, that exits with 2 (a malformed claim, a broken setting, a CLI older than the repository's kit) stops the run: leave `.specfold/run.json` as it is, never release or delete it, and report the command's stderr. The user fixes the cause, by hand with `specfold next --release` when the claim is the problem.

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

1. `git switch -c feat/<change>` from the default branch.
2. Work the change as `sf-apply` does (dispatch, collect, merge, split, assumptions and parked questions), under the [unattended rules](#unattended-rules). Merge conflicts in `knowledge/**/index.md` (regenerate) and `knowledge/log.md` (union) are resolved as there; any other conflict: `git merge --abort` and park with category `scope`, naming the conflicting paths and the group. When nothing can be dispatched because the change parked, go to [Park](#park).
3. Verify with a `verifier`. On `FINDINGS`, send them to the owning groups as `sf-apply` step 8 does and verify again. After the second fix round, open findings park the change with category `scope`, the question listing them.
4. Check the outward actions the run would reach: an `ask` for `push` or `open-pr` parks with category `permissions`, naming the action and `feat/<change>`. When `merge-pr` is `allow`, find the merge method: `gh repo view --json rebaseMergeAllowed,squashMergeAllowed,mergeCommitAllowed`, the first allowed of `--rebase`, `--squash` and `--merge`; when none is allowed, park with category `permissions`, naming `merge-pr` and that the repository allows no merge method. The check comes before archive because an archived change can no longer park.
5. Archive (`openspec archive <change> --yes`) and commit. Start `knowledge-curator` to run `sf-sync` without its retro. Then log the retro as skipped: `node scripts/specfold.mjs log add --kind Retro "<change>: retro skipped (unattended)"`, and commit.
6. Finish:
   - `push` `allow`: `git push -u origin feat/<change>`.
   - `open-pr` `allow`: `gh pr create --base <default> --head feat/<change>` with the title and body the repository's PR template asks for, the `## Assumptions` section from `node scripts/specfold.mjs assumptions list <change> --markdown` and the template's `Assumptions:` line filled, as `sf-apply` does, plus a line that `sf-run` made it unattended.
   - `merge-pr` `allow`: wait with `gh pr checks <pr> --watch --fail-fast` and, when it exits 0, run `gh pr merge <pr>` with the method found in step 4, adding `--delete-branch` only when `delete-remote-branch` is `allow`.

   Failing checks or a refused merge leave the PR open; so does a resumed run whose method check now finds no allowed method, because the change is already archived.
7. `node scripts/specfold.mjs next --release`, count the change, `git switch <default>`, and stop when the limit is reached; else back to step 1 of the [Loop](#loop).

## Park

For any park during a run: commit `questions.md` and `assumptions.md` on `feat/<change>`, push it only when `push` is `allow`, open no PR, then step 7 of [Run](#run). The branch keeps the change out of the queue until the user answers on it and finishes it, or deletes it.

## Resume

For action `resume`, with the change and branch from the claim:

- The branch exists when `feat/<change>` exists locally or as `origin/feat/<change>`. Then `git switch feat/<change>`, which creates a local branch tracking the remote one when only that exists; stop the run when the switch fails. Never start a fresh branch from the default branch while either exists. Only when neither exists: `git switch <default>`, `git merge --ff-only origin/<default>` and `git switch -c feat/<change>`, then [Run](#run) from its step 2.
- The change is active and parked (`node scripts/specfold.mjs status` shows `parked`): [Park](#park).
- The change is active otherwise: [Run](#run) from step 2; `sf-apply` starts at the first open group (`node scripts/specfold.mjs status <change>`), and verify follows when every task is done.
- The change is archived on the branch (`openspec/changes/archive/<date>-<change>/` exists): [Run](#run) from step 5 at the first step not done yet: sync and retro when `knowledge/log.md` has no `<change>: retro skipped (unattended)` entry, then Finish, skipping a push when `origin/<branch>` is up to date and a PR when `gh pr view <branch>` finds one.
- The change is neither active nor archived on the branch: `node scripts/specfold.mjs next --release`, report it, back to step 1 of the [Loop](#loop).

## Report

At the end, report:

- each change with its outcome: merged, PR open with its URL, branch kept local, or parked with its question ids;
- each stale plan parked on `plan/<change>`;
- the last `queue` hint from `next`;
- `node scripts/specfold.mjs questions list` when it lists anything.

## Rules

- Only the main session runs this skill and spawns subagents.
- Subagents return summaries, never raw file contents.
- Pass packets verbatim, as in `sf-apply`.
