# Spec Delta

## MODIFIED Requirements

### Requirement: Taken branches skipped
`next` SHALL skip a ready change while a branch `feat/<change>` exists locally or as `origin/feat/<change>`, or while a folder `.claude/worktrees/<change>/` exists, and a `needs-refresh` change while a branch `plan/<change>` exists locally or as `origin/plan/<change>`. Outside a git repository it SHALL skip no change for a branch.

#### Scenario: Run branch exists
- **WHEN** changes `a` and `b` are ready without dependencies and a local branch `feat/a` exists
- **THEN** `specfold next` gives action `run` for `b`

#### Scenario: Remote run branch exists
- **WHEN** change `a` is the only ready change and `origin/feat/a` exists
- **THEN** `specfold next` gives action `none` with the reason `no ready change can start: a has branch origin/feat/a`

#### Scenario: Refresh branch exists
- **WHEN** change `b` needs a refresh, a local branch `plan/b` exists and change `c` is ready
- **THEN** `specfold next` gives action `run` for `c`

#### Scenario: Change worktree exists
- **WHEN** changes `a` and `b` are ready without dependencies, no branch `feat/a` exists, and the folder `.claude/worktrees/a/` exists
- **THEN** `specfold next` gives action `run` for `b`

### Requirement: None reason
For `none`, the reason SHALL be `no ready changes` when `status --ready` lists none; otherwise `no ready change can start: ` followed by one entry per listed change, joined by `; `: `<change> waits for <dependencies>` with its unarchived dependencies joined by `, `, or `<change> has branch <branch>` naming the local branch, else the remote one, or `<change> has worktree .claude/worktrees/<change>` when only the folder exists.

#### Scenario: Ready change waiting for a dependency
- **WHEN** ready change `a` declares `x-depends-on: [b]`, `b` is active and in progress, and no other change is ready
- **THEN** `specfold next` prints `none` and `reason: no ready change can start: a waits for b`

#### Scenario: Only change in a worktree
- **WHEN** change `a` is the only ready change, no branch `feat/a` exists, and the folder `.claude/worktrees/a/` exists
- **THEN** `specfold next` prints `none` and `reason: no ready change can start: a has worktree .claude/worktrees/a`

## ADDED Requirements

### Requirement: Claim per checkout
`next` SHALL read the claim only from `.specfold/run.json` of the checkout it runs in, a linked worktree counting as its own checkout, and never from another worktree.

#### Scenario: Claim in a change worktree
- **WHEN** `specfold wt claim a` wrote the claim into the agent worktree `.claude/worktrees/agent-a1/`, change `b` is ready, and `specfold next` runs inside `.claude/worktrees/agent-a1/`
- **THEN** the action is `resume` for `a`

#### Scenario: Main checkout holds no claim
- **WHEN** `specfold wt claim a` wrote the claim into the agent worktree `.claude/worktrees/agent-a1/`, change `b` is ready, and `specfold next` runs in the main checkout
- **THEN** the action is `run` for `b`

### Requirement: Worktree skip from a linked worktree
`next` SHALL look for the folder `.claude/worktrees/<change>/` in the main checkout, the parent folder of `git rev-parse --git-common-dir`, wherever it runs, also inside a linked worktree.

#### Scenario: Next inside a linked worktree
- **WHEN** changes `a` and `b` are ready without dependencies, no branch `feat/a` exists, the main checkout's `.claude/worktrees/a/` exists, and `specfold next` runs inside the linked worktree `.claude/worktrees/x/`, which holds no claim
- **THEN** `specfold next` gives action `run` for `b`
