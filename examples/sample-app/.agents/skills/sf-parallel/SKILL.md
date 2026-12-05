---
name: sf-parallel
description: Run several ready changes at once, each in its own git worktree under a change-runner, then merge them one by one through the merge queue. Use when parallel.max_changes is above 1.
---

# sf-parallel

Use this to work several ready changes at once. One orchestrator session (this one) drives the slots; each change gets a background `change-runner` that claims its own agent worktree. Finished changes go through the merge queue one after another. This skill never edits files itself.

Contract fields (input prompt, final messages) are in the change `add-parallel-changes`, design.md, "Change runner contract". Runners always work under `sf-run`'s unattended rules: they park, never ask. Every runner prompt, the integrate-mode resume and the restart with `resume: yes` included, carries `run: attended` or `run: unattended` as this run is.

## Preflight

Once at the start:

- `node scripts/specfold.mjs permissions show --json` (with `--unattended` for an unattended run). When `ok` is false, stop and report `problems`.
- `node scripts/specfold.mjs parallel show --json` and `node scripts/specfold.mjs autonomy show`.
- With 0 slots (a subagent limit of 1), refuse: say change runners need a subagent limit of at least 2 and point to `sf-run`. With `max_changes` of 1, point to `sf-run`, which works one change at a time. Also stop when the spawn depth is below 2.
- Find the default branch as `git symbolic-ref --short refs/remotes/origin/HEAD`, else `origin/main`. Below, `<default>` is the name after `origin/`.

## Slots

1. `git fetch origin`.
2. `node scripts/specfold.mjs wt plan --ready --json` lists changes in queue order: dependencies first, then the order they finished. The slot count is `parallel show`'s, which keeps one implementer for each runner.
3. For each free slot and next change, create no worktree: the runner claims its own. When `feat/<change>` already exists (a restart), find the stale agent worktree holding it with `git worktree list` and remove it with `git worktree remove`, never forced. A dirty one is kept untouched: report the change like `FAILED` with the dirty path, start no runner for it and take the next change.
4. Start a `change-runner` in the background with exactly these lines, adding `resume: yes` only after such a restart:

```
change: <change>
mode: apply
base: origin/<default>
run: <attended|unattended>
resume: yes
```

5. Refill free slots after every return.

## Collect and resume

Read each final message (first line `DONE`, `PARKED`, `FAILED` or `TAKEN`):

- `DONE` in apply mode: the change is verified and waits for the merge queue once its runner has returned `DONE`.
- `PARKED`: unattended, leave it parked. Attended, ask its questions live with `sf-questions`, then resume the runner with `SendMessage` and `answered: <question ids>`.
- `TAKEN`: the branch was taken; report it, free the slot and take the next change.
- `FAILED`: report it and keep its worktree; never force anything.
- A runner that hit its turn limit is resumed with `SendMessage`. After an orchestrator restart a fresh `change-runner` gets the prompt with `resume: yes`, as in Slots step 3.

Attended, run `sf-sync`'s retro yourself for each change that merged. Unattended, log it as skipped: `node scripts/specfold.mjs log add --kind Retro "<change>: retro skipped (unattended)"`.

## Merge queue loop

One change at a time:

1. `node scripts/specfold.mjs integrate list --json`; take the first `ready` change whose runner has returned `DONE` in apply mode; the others wait. None: wait for runners, or finish.
2. `node scripts/specfold.mjs integrate lock <change>`, then `git fetch origin`.
3. Resume the change's runner with `SendMessage` and the same lines (`run` included) with `mode: integrate`. It rebases, regenerates, re-verifies (one fix round), runs the outward checks before archive, archives and syncs.
4. `PARKED` with category `permissions`: a check of `push`, `open-pr`, the merge method or force-push failed. Attended, ask live per the permission the question names, then resume. Unattended, it stays parked. Then `integrate unlock <change>` and the next `ready` change.
5. `DONE`: attended, ask live right before each action set to `ask` (`push`, `force-push` when `force_push: needed`, `open-pr`), per `permissions show --json`. Push only now, `git push -u origin feat/<change>`, with `--force-with-lease` only when it reported `force_push: needed`. Then `gh pr create --base <default> --head feat/<change>` as `sf-run` does.
6. `merge-pr` `allow`: `gh pr checks <pr> --watch --fail-fast`, then `gh pr merge <pr>` with the reported `merge_method`, adding `--delete-branch` only when `delete-remote-branch` is `allow`. Otherwise leave the PR open: the change stays `integrated`, and `sf-integrate` merges it later.
7. After a merge: `git worktree unlock` on that runner's agent worktree (find it with `git worktree list`; never resumed again), then `node scripts/specfold.mjs wt clean --base origin/<default>`. Always end with `node scripts/specfold.mjs integrate unlock <change>`.

Never push tags, close a PR or commit to the default branch.

## Report

Each change with its outcome (merged, PR open with URL, parked with question ids, failed with its state), then `node scripts/specfold.mjs questions list` when it lists anything.

## Rules

- Only this orchestrator and change runners spawn subagents.
- Subagents return summaries, never raw file contents.
- Never run `mode: integrate` for two changes at once: the lock serializes the queue.
