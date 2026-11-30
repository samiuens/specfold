## MODIFIED Requirements

### Requirement: Status command
The CLI SHALL provide `specfold status [<change>] [--ready] [--json]`. For one change it SHALL list each group with done and total tasks and a state (`done`, `in progress`, `ready`, or `blocked` with the open dependencies), then the next open task. Without a change, it SHALL print one line per active change with its change state, done/total and its next open task. `--ready` together with a change SHALL be a usage error.

#### Scenario: Progress per group
- **WHEN** group 1 is fully ticked, group 2 has 1 of 3 tasks ticked, and group 3 depends on group 2
- **THEN** status shows group 1 `done`, group 2 `in progress` 1/3, group 3 `blocked` by 2, and the next open task is 2.2

#### Scenario: Ready with a change
- **WHEN** `specfold status my-change --ready` runs
- **THEN** the command prints a usage error and exits with 2

## ADDED Requirements

### Requirement: Change states
Each active change SHALL have one state: `done` when every task of its `tasks.md` is ticked, `in-progress` when some are, `ready` when none is and it carries `x-ready` and passes `specfold change check <change> --ready`, and `planning` otherwise. A change that carries `x-ready` but fails the ready check SHALL show `planning` with the note `ready marker fails:` and the failing rule ids.

#### Scenario: States per change
- **WHEN** change `a` has 2 of 4 tasks ticked, change `b` has no `tasks.md`, and change `c` carries `x-ready`, passes the ready check and has no task ticked
- **THEN** `specfold status --json` gives `a` state `in-progress`, `b` state `planning` and `c` state `ready`

#### Scenario: Marked change that fails
- **WHEN** change `c` carries `x-ready` but its `x-base` is no longer an ancestor of HEAD
- **THEN** status shows `c` as `planning` with `ready marker fails: R4`

### Requirement: Ready list
`specfold status --ready [--json]` SHALL list only the changes in state `ready`, each with the entries of its `x-depends-on` that are not archived yet, ordered so that a change comes after every listed change it depends on, ties by name. Without ready changes it SHALL print `no ready changes` and exit with 0.

#### Scenario: Dependencies first
- **WHEN** ready changes `a-first` and `b-second` exist and `a-first` declares `x-depends-on: [b-second]`
- **THEN** `specfold status --ready` lists `b-second` before `a-first`
