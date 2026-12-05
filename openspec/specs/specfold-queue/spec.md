# specfold-queue Specification

## Purpose
Defines the queue of ready changes an unattended run works through: the `queue` water marks and their hints, `specfold next` with its order and output, and the claim a checkout records in `.specfold/run.json`.

## Requirements

### Requirement: Queue settings
`specfold.yaml` SHALL accept a `queue` mapping with `low` and `high`, each a non-negative integer, with `low` at most `high`. Without the mapping or a key, `low` SHALL be 2 and `high` 8. Any other value, a `queue` that is not a mapping included, SHALL make every command that loads the settings exit with 2, naming the key and the value.

#### Scenario: No queue block
- **WHEN** `specfold.yaml` has no `queue` key and `specfold next --json` runs
- **THEN** the output's `queue` has `low` 2 and `high` 8

#### Scenario: Low above high
- **WHEN** `specfold.yaml` sets `queue.low: 5` and `queue.high: 3`, and `specfold status` runs
- **THEN** the command exits with 2 naming `queue.low`, `5`, `queue.high` and `3`

#### Scenario: Low above the default high
- **WHEN** `specfold.yaml` sets only `queue.low: 10`, and `specfold status` runs
- **THEN** the command exits with 2 naming `queue.low`, `10`, `queue.high` and `8`

#### Scenario: Negative water mark
- **WHEN** `specfold.yaml` sets `queue.high: -1`, and `specfold status` runs
- **THEN** the command exits with 2 naming `queue.high` and `-1`

#### Scenario: Queue that is not a mapping
- **WHEN** `specfold.yaml` sets `queue: 4`, and `specfold status` runs
- **THEN** the command exits with 2 naming `queue`

### Requirement: Water-mark hint
The queue count SHALL be the number of changes `specfold status --ready` lists. The hint SHALL be `low` when the count is below `queue.low`, `high` when it is at or above `queue.high`, and none otherwise. As a line it SHALL read `hint: <n> ready, below queue.low <low>: plan more changes` or `hint: <n> ready, at or above queue.high <high>: stop planning`. A hint SHALL never block a command or change its exit code.

#### Scenario: Below the low mark
- **WHEN** one change is ready and `queue` is not set
- **THEN** the hint is `low` and its line is `hint: 1 ready, below queue.low 2: plan more changes`

#### Scenario: At the high mark
- **WHEN** `queue` sets `low: 0` and `high: 1`, and one change is ready
- **THEN** the hint is `high` and its line is `hint: 1 ready, at or above queue.high 1: stop planning`

#### Scenario: Between the marks
- **WHEN** three changes are ready and `queue` is not set
- **THEN** there is no hint

### Requirement: Hint in status
`specfold status` without a change and `specfold status --ready` SHALL print the hint line after their other output when there is a hint, and their JSON SHALL hold `queue: {ready, low, high, hint}`, with `hint` being `low`, `high` or null. `specfold status <change>` SHALL show no hint.

#### Scenario: Low hint in status
- **WHEN** one change is ready, `queue` is not set, and `specfold status` runs
- **THEN** the last line is `hint: 1 ready, below queue.low 2: plan more changes` and the command exits with 0

#### Scenario: Empty ready list with hint
- **WHEN** no change is ready, `queue` is not set, and `specfold status --ready` runs
- **THEN** the output is `no ready changes` followed by `hint: 0 ready, below queue.low 2: plan more changes`, and the command exits with 0

#### Scenario: Queue in status JSON
- **WHEN** `queue` sets `low: 0` and `high: 1`, one change is ready, and `specfold status --ready --json` runs
- **THEN** the output holds `"queue": {"ready": 1, "low": 0, "high": 1, "hint": "high"}`

#### Scenario: No hint between the marks
- **WHEN** three changes are ready, `queue` is not set, and `specfold status` runs
- **THEN** no line starts with `hint:`, and `specfold status --json` gives `"hint": null`

### Requirement: Next command
The CLI SHALL provide `specfold next [--claim | --release] [--json]`, which names the next change for an unattended run as exactly one action: `resume`, `park`, `run` or `none`. It SHALL exit with 0 for every action. `--claim` together with `--release`, or any positional argument, SHALL be a usage error with exit 2.

#### Scenario: Empty queue
- **WHEN** no change is active and `specfold next` runs
- **THEN** the action is `none` and the command exits with 0

#### Scenario: Claim and release together
- **WHEN** `specfold next --claim --release` runs
- **THEN** the command prints a usage error and exits with 2

### Requirement: Next order
`next` SHALL choose, in this order: the change claimed in `.specfold/run.json`, as `resume`, whatever its state; else the first active change in state `needs-refresh`, by name, as `park`; else, as `run`, the first change in `status --ready` order whose `x-depends-on` entries are all archived; else `none`.

#### Scenario: Claim resumes first
- **WHEN** `.specfold/run.json` claims change `a`, change `b` needs a refresh and change `c` is ready
- **THEN** `specfold next` gives action `resume` for `a`

#### Scenario: Stale plan parked before a run
- **WHEN** no claim exists, change `b` needs a refresh and change `c` is ready
- **THEN** `specfold next` gives action `park` for `b`

#### Scenario: Unarchived dependency waits
- **WHEN** ready change `a` declares `x-depends-on: [b]`, `b` is active and in progress, and ready change `c` has no dependency
- **THEN** `specfold next` gives action `run` for `c`

#### Scenario: Archived dependency
- **WHEN** ready change `a` declares `x-depends-on: [b]` and `b` is archived as `2026-11-01-b`
- **THEN** `specfold next` gives action `run` for `a`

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

### Requirement: Next output
Without `--json`, `next` SHALL print the line `<action> <change>` (`none` alone for `none`), then `reason: <reason>`, then `queue: <n> ready (low <low>, high <high>)`, then the hint line when there is a hint. With `--json` it SHALL print `{"ok": true, "action", "change", "reason", "queue": {"ready", "low", "high", "hint"}}`, with `change` null for `none` and `hint` `low`, `high` or null.

#### Scenario: Run as text
- **WHEN** change `c` is the only ready change, it has no dependency, and `queue` is not set
- **THEN** `specfold next` prints `run c`, `reason: first ready change with every dependency archived`, `queue: 1 ready (low 2, high 8)` and `hint: 1 ready, below queue.low 2: plan more changes`

#### Scenario: Run as JSON
- **WHEN** change `c` is the only ready change, it has no dependency, and `specfold next --json` runs
- **THEN** the output is `{"ok": true, "action": "run", "change": "c", "reason": "first ready change with every dependency archived", "queue": {"ready": 1, "low": 2, "high": 8, "hint": "low"}}`

### Requirement: Resume and park reasons
The reason SHALL be `claimed on <branch> since <started_at>` for `resume`, with both values from `.specfold/run.json`, and `needs refresh; R7 paths: <paths>` for `park`, `<paths>` being the paths of the change's `R7` errors joined by `, `.

#### Scenario: Park names the R7 paths
- **WHEN** change `b` carries `x-ready`, has no task ticked, and a commit on `origin/main` after its `x-base` changes `src/mail/send.ts`, a file its group 1 owns
- **THEN** `specfold next` prints `park b` and `reason: needs refresh; R7 paths: src/mail/send.ts`

#### Scenario: Resume names the claim
- **WHEN** `.specfold/run.json` holds change `a`, branch `feat/a` and `started_at` `2026-11-30T20:00:00+01:00`
- **THEN** `specfold next` prints `resume a` and `reason: claimed on feat/a since 2026-11-30T20:00:00+01:00`

### Requirement: None reason
For `none`, the reason SHALL be `no ready changes` when `status --ready` lists none; otherwise `no ready change can start: ` followed by one entry per listed change, joined by `; `: `<change> waits for <dependencies>` with its unarchived dependencies joined by `, `, or `<change> has branch <branch>` naming the local branch, else the remote one, or `<change> has worktree .claude/worktrees/<change>` when only the folder exists.

#### Scenario: Ready change waiting for a dependency
- **WHEN** ready change `a` declares `x-depends-on: [b]`, `b` is active and in progress, and no other change is ready
- **THEN** `specfold next` prints `none` and `reason: no ready change can start: a waits for b`

#### Scenario: Only change in a worktree
- **WHEN** change `a` is the only ready change, no branch `feat/a` exists, and the folder `.claude/worktrees/a/` exists
- **THEN** `specfold next` prints `none` and `reason: no ready change can start: a has worktree .claude/worktrees/a`

### Requirement: Claim
With `--claim` and action `run`, `next` SHALL write `.specfold/run.json`, creating `.specfold/`, as a JSON object with `change`, `branch` (`feat/<change>`) and `started_at` (now, ISO 8601 with offset), and print `claimed <change> on feat/<change>` after the action line. For `resume`, `park` and `none` it SHALL write nothing. Without `--claim` and `--release`, `next` SHALL write nothing.

#### Scenario: Claim a run
- **WHEN** change `c` is the only ready change and `specfold next --claim` runs
- **THEN** `.specfold/run.json` holds `"change": "c"`, `"branch": "feat/c"` and a `started_at` with an offset, and the output's second line is `claimed c on feat/c`

#### Scenario: Claim while claimed
- **WHEN** `.specfold/run.json` claims change `a`, change `c` is ready, and `specfold next --claim` runs
- **THEN** the action is `resume` for `a` and `.specfold/run.json` is unchanged

#### Scenario: Nothing to claim
- **WHEN** no change is ready or needs a refresh and `specfold next --claim` runs
- **THEN** the action is `none` and `.specfold/run.json` does not exist

### Requirement: Release
`next --release` SHALL delete `.specfold/run.json` and print `released <change>`, or `released a malformed .specfold/run.json` when the file holds no valid claim, or `no claim to release` when there is no file. With `--json` it SHALL print `{"ok": true, "released": <change or null>}`. It SHALL exit with 0 and choose no action.

#### Scenario: Release a claim
- **WHEN** `.specfold/run.json` claims change `a` and `specfold next --release --json` runs
- **THEN** the output is `{"ok": true, "released": "a"}`, the file is gone, and the command exits with 0

#### Scenario: Nothing to release
- **WHEN** `.specfold/run.json` does not exist and `specfold next --release` runs
- **THEN** the output is `no claim to release` and the command exits with 0

### Requirement: Malformed claim
A `.specfold/run.json` that is not a JSON object with the strings `change`, `branch` and `started_at` SHALL make `next` without `--release` exit with 2, naming the file and `specfold next --release`.

#### Scenario: Broken claim file
- **WHEN** `.specfold/run.json` holds `{"change": 3}` and `specfold next` runs
- **THEN** the command exits with 2 naming `.specfold/run.json` and `specfold next --release`

### Requirement: Claim writes guarded
`next --claim` and `next --release` SHALL count as commands that write files for the version-skew guard; `next` without either SHALL count as read-only.

#### Scenario: Old CLI refuses to claim
- **WHEN** `.specfold/manifest.json` records a newer `kit_version` than the running CLI and `specfold next --claim` runs
- **THEN** the command exits with 2 naming `specfold upgrade`, `.specfold/run.json` is not written, and `specfold next` still exits with 0

### Requirement: Claim never committed
The template's `.gitignore` SHALL ignore `.specfold/run.json`.

#### Scenario: Template ignores the claim
- **WHEN** the template's `.gitignore` is read
- **THEN** it holds the line `.specfold/run.json`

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
