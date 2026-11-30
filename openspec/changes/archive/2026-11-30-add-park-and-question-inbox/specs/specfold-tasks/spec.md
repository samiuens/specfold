## MODIFIED Requirements

### Requirement: Change states
Each active change SHALL have one state: `parked` while it is parked, else `done` when every task of its `tasks.md` is ticked, `in-progress` when some are, `ready` when none is and it carries `x-ready` and passes `specfold change check <change> --ready`, and `planning` otherwise. A change that carries `x-ready` but fails the ready check SHALL show `planning` with the note `ready marker fails:` and the failing rule ids.

#### Scenario: States per change
- **WHEN** change `a` has 2 of 4 tasks ticked, change `b` has no `tasks.md`, and change `c` carries `x-ready`, passes the ready check and has no task ticked
- **THEN** `specfold status --json` gives `a` state `in-progress`, `b` state `planning` and `c` state `ready`

#### Scenario: Marked change that fails
- **WHEN** change `c` carries `x-ready` but its `x-base` is no longer an ancestor of HEAD
- **THEN** status shows `c` as `planning` with `ready marker fails: R4`

#### Scenario: Parked before in progress
- **WHEN** change `a` has 2 of 4 tasks ticked and its `questions.md` holds one open question
- **THEN** `specfold status --json` gives `a` state `parked`

## ADDED Requirements

### Requirement: Open questions in status
For a parked change, `specfold status` SHALL show the number of its open questions, as `<n> open question(s)` in text and as `openQuestions` in JSON, or the note `questions.md malformed` (and `openQuestions: null`) when the file is malformed.

#### Scenario: Parked change with two questions
- **WHEN** change `a` carries `x-ready` and its `questions.md` holds two open questions and one answered question
- **THEN** `specfold status` shows `a` as `parked` with `2 open questions`, and `specfold status --json` gives `a` `"openQuestions": 2`

#### Scenario: Malformed questions file
- **WHEN** change `a`'s `questions.md` has a section without a `yaml` block
- **THEN** `specfold status` shows `a` as `parked` with the note `questions.md malformed`
