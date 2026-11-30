## MODIFIED Requirements

### Requirement: Change states
Each active change SHALL have one state: `parked` while it is parked, else `done` when every task of its `tasks.md` is ticked, `in-progress` when some are; when none is and it carries `x-ready`, `needs-refresh` when `specfold change check <change> --ready` reports an `R7` error, `ready` when it reports no error, else `planning`; and `planning` otherwise. A marked change that fails the ready check SHALL show the note `ready marker fails:` and the failing rule ids.

#### Scenario: States per change
- **WHEN** change `a` has 2 of 4 tasks ticked, change `b` has no `tasks.md`, and change `c` carries `x-ready`, passes the ready check and has no task ticked
- **THEN** `specfold status --json` gives `a` state `in-progress`, `b` state `planning` and `c` state `ready`

#### Scenario: Marked change that fails
- **WHEN** change `c` carries `x-ready` but its `x-base` is no longer an ancestor of HEAD
- **THEN** status shows `c` as `planning` with `ready marker fails: R4`

#### Scenario: Parked before in progress
- **WHEN** change `a` has 2 of 4 tasks ticked and its `questions.md` holds one open question
- **THEN** `specfold status --json` gives `a` state `parked`

#### Scenario: Stale plan needs refresh
- **WHEN** change `c` carries `x-ready`, has no task ticked, and a commit on `origin/main` after its `x-base` changes a file its group 1 owns
- **THEN** `specfold status` shows `c` as `needs-refresh` with `ready marker fails: R7`, and `specfold status --ready` does not list `c`

#### Scenario: Parked before needs refresh
- **WHEN** change `c` would need a refresh and its `questions.md` holds one open question
- **THEN** `specfold status --json` gives `c` state `parked`
