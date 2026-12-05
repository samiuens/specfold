---
name: sf-integrate
description: Merge the waiting PRs of integrated changes one after another with the user, rebasing and re-verifying each against the default branch. Use when merge-pr is ask.
---

# sf-integrate

Use this attended, when `merge-pr` is `ask`, to merge the PRs that `sf-parallel` or `sf-run` left waiting. Each change is rebased and re-verified against what merged before it.

## Start

- `node scripts/specfold.mjs permissions show --json`; stop and report `problems` when `ok` is false.
- Find the default branch as `git symbolic-ref --short refs/remotes/origin/HEAD`, else `origin/main`. Below, `<default>` is the name after `origin/`.
- `git fetch origin`, then `node scripts/specfold.mjs integrate list --json`.

## Loop

Take the changes in `integrate list` order, those `integrated` (waiting for their merge) or `ready`; an `integrated` branch that fell behind is `ready` again. Skip `blocked` and parked ones and report why. For each change:

1. `node scripts/specfold.mjs integrate lock <change>`. When it refuses, report the holder and go on.
2. `git fetch origin`; rebase `feat/<change>` onto `origin/<default>` in the worktree that holds it (`git worktree list`, such as a runner's agent worktree), else in one made with `git worktree add .claude/worktrees/<change> feat/<change>`. Regenerate `knowledge/**/index.md` with `node scripts/specfold.mjs index`, rebuild files in `refresh.ignore` with their documented commands, and merge `knowledge/log.md` by union. On any other conflict run `git rebase --abort`, tell the user the conflicting paths and `integrate unlock <change>`.
3. Re-verify with a `verifier`; one fix round, then park the change with `questions add` and unlock.
4. Check the outward actions before archive (an archived change can no longer park): `push`, `open-pr`, the merge method (`gh repo view --json rebaseMergeAllowed,squashMergeAllowed,mergeCommitAllowed`, the first allowed of `--rebase`, `--squash`, `--merge`), and force-push (`origin/feat/<change>` exists and is not an ancestor of the rebased branch). Ask the user live for each one set to `ask`; on `deny` or no answer, stop this change and unlock.
5. Archive and sync when not yet done: `openspec archive <change> --yes`, `sf-sync`; commit.
6. Push `feat/<change>`, with `--force-with-lease` only when step 4 found a force-push needed and it is allowed. Open the PR when none exists.
7. Ask once for the merge of this change. On yes, `gh pr checks <pr> --watch --fail-fast`, then `gh pr merge <pr>` with the method from step 4. On no, leave the PR open.
8. After a merge: `node scripts/specfold.mjs wt clean --base origin/<default>`. Always end with `node scripts/specfold.mjs integrate unlock <change>`.

Never force-push without the user's yes, never push tags, never close a PR.

## Report

Each change with its outcome: merged, PR left open, skipped or parked, with the reason.
