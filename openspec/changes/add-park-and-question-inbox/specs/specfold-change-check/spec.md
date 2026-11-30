## MODIFIED Requirements

### Requirement: Change check command
The CLI SHALL provide `specfold change check <change> [--ready [--mark] [--by <actor>]] [--json]`, which checks `openspec/changes/<change>/` against the brief rules B0-B5, the knowledge rules K0-K6 and the tasks rules, with `--ready` also the ready rules R1-R6, and SHALL exit with 0 when no finding is an error, 1 when one is, and 2 on usage or environment errors such as a missing argument or an unknown change.

#### Scenario: Clean change
- **WHEN** a change has a valid `brief.md`, `knowledge.md` and `tasks.md`
- **THEN** `specfold change check <change>` exits with 0

#### Scenario: Unknown change
- **WHEN** `specfold change check missing-change` runs and no active change has that name
- **THEN** the command prints an environment error and exits with 2

#### Scenario: Mark without ready
- **WHEN** `specfold change check <change> --mark` runs without `--ready`
- **THEN** the command prints a usage error and exits with 2

### Requirement: Ready check
With `--ready`, the check SHALL add the ready rules R1-R6 to its findings, each as an error. A change is ready when the check with `--ready` reports no error.

#### Scenario: Ready change
- **WHEN** a change passes the change check, `openspec validate --strict`, declares `x-depends-on: []`, records an `x-base` that is an ancestor of HEAD, has no open question, and every `Done when:` holds a code span
- **THEN** `specfold change check <change> --ready` exits with 0

#### Scenario: Each missing criterion reported
- **WHEN** a change has no `x-depends-on` and no `x-base` and `--ready --json` is set
- **THEN** the findings include an `R3` and an `R4` error, and the command exits with 1

## ADDED Requirements

### Requirement: R6 no open question
With `--ready`, the check SHALL report an error with rule `R6` for every question without an answer in the change's `questions.md`, naming its id, and one error naming the file and line when `questions.md` is malformed.

#### Scenario: Open question blocks ready
- **WHEN** a change's `questions.md` holds the open question `Q2` and `specfold change check <change> --ready` runs
- **THEN** an `R6` error names `Q2` and the command exits with 1

#### Scenario: Answered questions pass
- **WHEN** every question in the change's `questions.md` has an answer
- **THEN** no `R6` error is reported
