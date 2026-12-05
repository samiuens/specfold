# Spec Delta

## MODIFIED Requirements

### Requirement: Worktree command
The CLI SHALL provide `specfold wt plan [--ready] | new <change> | setup | clean [--base <ref>] [--json]`, run inside a repository with `specfold.yaml`. It SHALL exit with 0 on success, 1 when `new` or `clean` refuses, and 2 on usage or environment errors. `--ready` with another subcommand than `plan` SHALL be a usage error.

#### Scenario: Unknown subcommand
- **WHEN** `specfold wt merge` runs
- **THEN** the command exits with 2 and names the four subcommands

#### Scenario: Ready outside plan
- **WHEN** `specfold wt clean --ready` runs
- **THEN** the command exits with 2 and removes nothing

### Requirement: Worktree plan
`wt plan` SHALL read the active changes in `openspec/changes/`, report each pair that shares a capability in its delta specs or whose task groups own overlapping file globs, and print batches of changes that may run in parallel, each holding at least one change and, when slots exist, no more than the slot count of `specfold parallel show`. A change without `tasks.md` SHALL count as overlapping with every other change. Its last line SHALL be the plan summary line.

#### Scenario: Two independent changes
- **WHEN** `add-export` and `add-import` touch different capabilities and own disjoint files, `parallel.max_changes` is 2 and the subagent limit is 4
- **THEN** `wt plan` prints one batch holding both

#### Scenario: Shared capability
- **WHEN** `add-export` and `fix-export` both have delta specs for `export`
- **THEN** `wt plan` names the shared capability and puts the two changes into different batches

#### Scenario: Batches cut at the slots
- **WHEN** `add-export` and `add-import` touch different capabilities and own disjoint files, `parallel.max_changes` is not set and the subagent limit is 20
- **THEN** `wt plan` prints two batches of one change each, and its last line is `wt plan: 2 active changes in 2 batches, 1 slot (parallel.max_changes 1, subagent limit 20)`

#### Scenario: No slot
- **WHEN** `add-export` and `add-import` are independent, `parallel.max_changes` is 2 and the subagent limit is 1
- **THEN** `wt plan` prints two batches of one change each and its last line is `wt plan: 2 active changes in 2 batches, 0 slots (parallel.max_changes 2, subagent limit 1)`

### Requirement: New worktree
`wt new <change>` SHALL refuse with exit 1, creating nothing, a change that is not active in the start point's tree, naming the merge of its plan PR as the fix, a change whose folder `.claude/worktrees/<change>/` exists, and one whose branch `feat/<change>` exists locally or as `origin/feat/<change>`. Otherwise it SHALL create that worktree on a new branch `feat/<change>` from the start point, copy every gitignored file `.worktreeinclude` matches, and run `wt setup` in it.

#### Scenario: Worktree for a change
- **WHEN** `specfold wt new add-export` runs and `.env` is gitignored and named in `.worktreeinclude`
- **THEN** `.claude/worktrees/add-export/` exists on branch `feat/add-export` and holds a copy of `.env`

#### Scenario: Change branch exists locally
- **WHEN** a local branch `feat/add-export` exists and `specfold wt new add-export` runs
- **THEN** the command exits with 1 naming `feat/add-export`, and `.claude/worktrees/add-export/` does not exist

#### Scenario: Change branch exists on origin
- **WHEN** only `origin/feat/add-export` exists and `specfold wt new add-export` runs
- **THEN** the command exits with 1 naming `origin/feat/add-export`, and no branch or worktree is created

#### Scenario: Worktree folder exists
- **WHEN** the folder `.claude/worktrees/add-export/` exists, no branch `feat/add-export` exists, and `specfold wt new add-export` runs
- **THEN** the command exits with 1 naming `.claude/worktrees/add-export`, and no branch is created

#### Scenario: Change not on the default branch
- **WHEN** `openspec/changes/add-export/` exists in the working tree but not in the tree of `origin/main`, `origin/HEAD` does not exist, and `specfold wt new add-export` runs
- **THEN** the command exits with 1 naming `origin/main` and saying to merge the plan PR of `add-export` first, and no branch or worktree is created

#### Scenario: Archived change refused
- **WHEN** the tree of `origin/main` holds `add-export` only as `openspec/changes/archive/2026-12-01-add-export/` and `specfold wt new add-export` runs
- **THEN** the command exits with 1, and no branch or worktree is created

### Requirement: Worktree clean
`wt clean` SHALL remove each worktree under `.claude/worktrees/` that has no uncommitted or untracked changes and whose branch is merged into the default branch (`origin/HEAD`, else `origin/main`, else the local default branch), or into `<ref>` when `--base <ref>` is given, delete that branch, and list every other worktree there with the reason it was kept. An unknown `<ref>` SHALL exit with 2 and remove nothing. It SHALL never force a removal.

#### Scenario: Merged and unmerged
- **WHEN** `.claude/worktrees/` holds a clean worktree whose branch is merged and one with uncommitted changes
- **THEN** the first is removed with its branch and the second is listed as kept for its changes

#### Scenario: Merged into the change branch
- **WHEN** `wt clean --base add-exports` runs and a clean worktree's branch is merged into `add-exports` but not into the default branch
- **THEN** that worktree is removed with its branch

#### Scenario: Merged into the origin default branch
- **WHEN** `origin/HEAD` does not exist, `.claude/worktrees/add-export/` is clean on `feat/add-export`, which is merged into `origin/main` but not into the local `main`, and `wt clean` runs
- **THEN** that worktree is removed with branch `feat/add-export`

#### Scenario: Unknown base
- **WHEN** `wt clean --base no-such-branch` runs
- **THEN** the command exits with 2 and removes nothing

## ADDED Requirements

### Requirement: Start point of a new worktree
`wt new` SHALL start the branch `feat/<change>` at `origin/HEAD`, else at `origin/main`, without an upstream, and SHALL never fetch. When neither exists, it SHALL exit with 2, naming both, and create nothing.

#### Scenario: Starts from the default branch
- **WHEN** `HEAD` is a commit that `origin/main` does not contain, `origin/HEAD` does not exist, and `specfold wt new add-export` runs
- **THEN** branch `feat/add-export` points at the commit of `origin/main`, and `git config branch.feat/add-export.merge` prints nothing

#### Scenario: No default branch to start from
- **WHEN** neither `origin/HEAD` nor `origin/main` exists and `specfold wt new add-export` runs
- **THEN** the command exits with 2 naming `origin/HEAD` and `origin/main`, and no branch or worktree is created

### Requirement: Claim in a new worktree
`wt new <change>` SHALL write the claim `.specfold/run.json` into the new worktree, as a JSON object with `change`, `branch` (`feat/<change>`) and `started_at` (now, ISO 8601 with offset), and SHALL write no claim in the checkout it runs in.

#### Scenario: Claim written into the worktree
- **WHEN** `specfold wt new add-export` runs in the main checkout, which holds no `.specfold/run.json`
- **THEN** `.claude/worktrees/add-export/.specfold/run.json` holds `"change": "add-export"`, `"branch": "feat/add-export"` and a `started_at` with an offset, and the main checkout still holds no `.specfold/run.json`

### Requirement: Ready plan
`wt plan --ready` SHALL plan only the changes `specfold status --ready` lists whose `x-depends-on` entries are all archived, in that order. It SHALL leave out each change in flight, one with a branch `feat/<change>` locally or on `origin` or a folder `.claude/worktrees/<change>/`, and each change that conflicts with one in flight, printing `skipped <change>: <reason>` for every change it leaves out.

#### Scenario: Change in flight left out
- **WHEN** ready changes `a` and `b` have no dependencies and `.claude/worktrees/a/` exists, and `specfold wt plan --ready` runs
- **THEN** the batches hold only `b`, and the output has the line `skipped a: has worktree .claude/worktrees/a`

#### Scenario: Conflict with a change in flight
- **WHEN** ready change `b` shares capability `export` with change `a`, a local branch `feat/a` exists, and `specfold wt plan --ready` runs
- **THEN** no batch holds `a` or `b`, and the output has the lines `skipped a: has branch feat/a` and `skipped b: conflicts with a: both change capability export`

#### Scenario: Waiting change left out
- **WHEN** ready change `a` declares `x-depends-on: [b]`, `b` is active, and `specfold wt plan --ready --json` runs
- **THEN** no batch holds `a`, and `skipped` holds `{"change": "a", "reason": "waits for b"}`

### Requirement: Worktree plan JSON
With `--json`, `wt plan` SHALL print `{"ok": true, "limit", "maxChanges", "slots", "conflicts": [{"first", "second", "reason"}], "batches": [[<change>]], "skipped": [{"change", "reason"}]}`, `limit` being the subagent limit, `maxChanges` the change limit, and `skipped` empty without `--ready`.

#### Scenario: Ready plan as JSON
- **WHEN** ready changes `add-export` and `add-import` are independent and not in flight, `parallel.max_changes` is 2, the subagent limit is 4, and `specfold wt plan --ready --json` runs
- **THEN** the output is `{"ok": true, "limit": 4, "maxChanges": 2, "slots": 2, "conflicts": [], "batches": [["add-export", "add-import"]], "skipped": []}`

#### Scenario: Plan as JSON without ready
- **WHEN** `add-export` and `fix-export` both have delta specs for `export`, the subagent limit is 20, `parallel.max_changes` is not set, and `specfold wt plan --json` runs
- **THEN** the output holds `"limit": 20`, `"maxChanges": 1`, `"slots": 1`, one `conflicts` entry with `"first": "add-export"` and `"second": "fix-export"`, two batches and `"skipped": []`

### Requirement: Plan summary line
The last line of `wt plan` SHALL read `wt plan: <n> active changes in <m> batches, <s> slots (parallel.max_changes <c>, subagent limit <l>)`, with `change`, `batch` and `slot` in the singular when their count is 1.

#### Scenario: Summary line in the singular
- **WHEN** `add-export` is the only active change, `parallel.max_changes` is 3, the subagent limit is 4, and `specfold wt plan` runs
- **THEN** the last line is `wt plan: 1 active change in 1 batch, 2 slots (parallel.max_changes 3, subagent limit 4)`

### Requirement: Archived change counts as merged
For `wt clean`, a branch `feat/<change>` SHALL also count as merged when the tree of the default branch, or of `<ref>` with `--base`, holds a folder `openspec/changes/archive/<date>-<change>/`, so a squash-merged change branch is removed.

#### Scenario: Squash-merged change branch removed
- **WHEN** `.claude/worktrees/add-export/` is clean on `feat/add-export`, whose commits `origin/main` holds only as one squashed commit, `origin/main` holds `openspec/changes/archive/2026-12-05-add-export/`, and `wt clean` runs
- **THEN** the worktree is removed with branch `feat/add-export`

### Requirement: omp task branches cleaned
`wt clean` SHALL also delete each local branch `omp/task/*` that is merged into the default branch, or into `<ref>` with `--base`, and not checked out in any worktree, and list every other `omp/task/*` branch as kept with its reason. A kept branch SHALL count toward the exit code like a kept worktree. It SHALL do so also when `.claude/worktrees/` holds no worktree.

#### Scenario: Merged task branch deleted
- **WHEN** `omp/task/AddPrioritiesGroup1` is merged into `feat/add-priorities`, no worktree exists, and `wt clean --base feat/add-priorities` runs
- **THEN** the branch is deleted and the output names it as removed

#### Scenario: Unmerged task branch kept
- **WHEN** `omp/task/AddPrioritiesGroup2` has a commit that the default branch lacks and `wt clean` runs
- **THEN** the branch still exists, the output lists it as kept, not merged, and the command exits with 1

#### Scenario: Checked-out task branch kept
- **WHEN** `omp/task/AddPrioritiesGroup1` is merged into the default branch and checked out in a worktree outside `.claude/worktrees/`, and `wt clean` runs
- **THEN** the branch still exists, the output lists it as kept, checked out, and the command exits with 1

### Requirement: Worktrees kept by clean
`wt clean` SHALL keep, whatever its state, the worktree whose branch is `<ref>` with `--base <ref>`, else the default branch, and the worktree the command runs from, and SHALL list each with the reason it was kept, deleting neither branch. A worktree kept only for this reason SHALL not make the command exit with 1.

#### Scenario: Worktree of the base branch kept
- **WHEN** `.claude/worktrees/add-export/` is clean on `feat/add-export`, and `wt clean --base feat/add-export` runs from the main checkout
- **THEN** the worktree and branch `feat/add-export` still exist, and the output lists the worktree as kept, branch is the base

#### Scenario: Current worktree kept
- **WHEN** `.claude/worktrees/add-export/` is clean on `feat/add-export`, which is merged into the default branch, and `wt clean` runs inside that worktree
- **THEN** the worktree and branch `feat/add-export` still exist, and the output lists the worktree as kept, current worktree

#### Scenario: Only guarded worktrees kept
- **WHEN** `wt clean` runs inside `.claude/worktrees/add-export/`, which is clean on `feat/add-export`, and no other worktree or `omp/task/*` branch exists
- **THEN** the output lists `.claude/worktrees/add-export` as kept, current worktree, and the command exits with 0

### Requirement: Worktrees of the main checkout
`wt new`, `wt clean` and the in-flight check of `wt plan --ready` SHALL use the folder `.claude/worktrees/` of the main checkout, the parent folder of `git rev-parse --git-common-dir`, wherever the command runs, also inside a linked worktree.

#### Scenario: wt new inside a linked worktree
- **WHEN** `specfold wt new add-import` runs inside the linked worktree `.claude/worktrees/add-export/` of the main checkout
- **THEN** the main checkout's `.claude/worktrees/add-import/` exists on branch `feat/add-import`, and `.claude/worktrees/add-export/.claude/worktrees/` does not exist
