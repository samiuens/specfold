## MODIFIED Requirements

### Requirement: Change check command
The CLI SHALL provide `specfold change check <change> [--ready [--mark] [--by <actor>]] [--json]`, which checks `openspec/changes/<change>/` against the brief rules B0-B5, the knowledge rules K0-K6 and the tasks rules, with `--ready` also the ready rules R1-R5, and SHALL exit with 0 when no finding is an error, 1 when one is, and 2 on usage or environment errors such as a missing argument or an unknown change.

#### Scenario: Clean change
- **WHEN** a change has a valid `brief.md`, `knowledge.md` and `tasks.md`
- **THEN** `specfold change check <change>` exits with 0

#### Scenario: Unknown change
- **WHEN** `specfold change check missing-change` runs and no active change has that name
- **THEN** the command prints an environment error and exits with 2

#### Scenario: Mark without ready
- **WHEN** `specfold change check <change> --mark` runs without `--ready`
- **THEN** the command prints a usage error and exits with 2

## ADDED Requirements

### Requirement: B5 agent latitude
When `brief.md` has an `Agent latitude` section, the check SHALL report an error with rule `B5` for each filled line other than `decide: [<ids>]` or `park: [<ids>]`, each unknown category id, each hard-floor category in `decide`, and each category listed in both.

#### Scenario: Floor category delegated in a brief
- **WHEN** the brief's `Agent latitude` section has `decide: [naming, security]`
- **THEN** `specfold change check <change>` reports a `B5` error naming `security` and exits with 1

#### Scenario: Unknown id in a brief
- **WHEN** the brief's `Agent latitude` section has `park: [colours]`
- **THEN** a `B5` error names `colours` and the line

### Requirement: Ready check
With `--ready`, the check SHALL add the ready rules R1-R5 to its findings, each as an error. A change is ready when the check with `--ready` reports no error.

#### Scenario: Ready change
- **WHEN** a change passes the change check, `openspec validate --strict`, declares `x-depends-on: []`, records an `x-base` that is an ancestor of HEAD, and every `Done when:` holds a code span
- **THEN** `specfold change check <change> --ready` exits with 0

#### Scenario: Each missing criterion reported
- **WHEN** a change has no `x-depends-on` and no `x-base` and `--ready --json` is set
- **THEN** the findings include an `R3` and an `R4` error, and the command exits with 1

### Requirement: R1 OpenSpec validates
With `--ready`, the check SHALL run `openspec validate <change> --strict` and report an error with rule `R1` when it fails. When OpenSpec is not installed, it SHALL exit with an environment error.

#### Scenario: Strict validation fails
- **WHEN** a requirement of the change's delta spec has no scenario
- **THEN** `specfold change check <change> --ready` reports an `R1` error

### Requirement: R2 done criteria checkable
With `--ready`, the check SHALL report an error with rule `R2` for every task whose `Done when:` holds neither a code span nor a scenario id `<capability>#<scenario>` that exists in the change's delta specs or the main specs.

#### Scenario: Prose-only done criterion
- **WHEN** task 1.2 has `- Done when: it works`
- **THEN** an `R2` error names task 1.2

#### Scenario: Scenario id as done criterion
- **WHEN** task 1.3 has `- Done when: specfold-autonomy#unknown-level passes` and that scenario exists
- **THEN** no `R2` error names task 1.3

### Requirement: R3 dependencies declared
With `--ready`, the check SHALL report an error with rule `R3` when the change's `.openspec.yaml` has no `x-depends-on` list, for every entry that names neither an active nor an archived change, and when the declared dependencies between active changes form a cycle. An empty list SHALL declare that the change depends on none.

#### Scenario: Unknown dependency
- **WHEN** `.openspec.yaml` has `x-depends-on: [add-nothing]` and no such change exists
- **THEN** an `R3` error names `add-nothing`

#### Scenario: Archived dependency
- **WHEN** `x-depends-on` names a change that exists only under `openspec/changes/archive/` with a date prefix
- **THEN** no `R3` error is reported for it

### Requirement: R4 base commit recorded
With `--ready`, the check SHALL report an error with rule `R4` when the change's `.openspec.yaml` has no `x-base`, or when `x-base` is not a commit that is an ancestor of HEAD.

#### Scenario: Base not in history
- **WHEN** `x-base` names a commit that HEAD does not contain
- **THEN** an `R4` error names the commit

### Requirement: R5 frame resolves
With `--ready`, the check SHALL report an error with rule `R5` for every error of the change's effective autonomy frame that is not already a `B5` finding, such as a personal override that loosens the frame.

#### Scenario: Loosening personal override
- **WHEN** `.specfold/local.yaml` sets an autonomy level above the repository's
- **THEN** an `R5` error names `.specfold/local.yaml`

### Requirement: Ready marker
With `--ready --mark`, when no finding is an error, the command SHALL write `x-ready` with `by` (the `--by` actor, else the agent actor from `SPECFOLD_MODEL`, else `process:specfold-change`) and `at` (now, ISO 8601 with offset) into the change's `.openspec.yaml`, keeping its other keys. A missing `x-base` SHALL be computed first as the merge base of HEAD with `origin/HEAD`, else `origin/main`, written, and checked by R4. With an error, it SHALL write nothing.

#### Scenario: Marking a ready change
- **WHEN** a change passes every criterion except a missing `x-base` and `--ready --mark --by human:alice` runs in a clone with `origin/main`
- **THEN** `.openspec.yaml` gains `x-base` with the merge base, and `x-ready` with `by: human:alice` and an `at` timestamp, and the command exits with 0

#### Scenario: Marking a change that is not ready
- **WHEN** a change fails `R2` and `--ready --mark` runs
- **THEN** `.openspec.yaml` is unchanged and the command exits with 1
