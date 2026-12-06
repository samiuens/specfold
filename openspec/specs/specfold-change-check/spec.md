# specfold-change-check Specification

## Purpose
Defines `specfold change check`, the deterministic check of an active change's `brief.md` and `knowledge.md`, which also reports the change's tasks check findings so hooks, the gate and `specfold sync` share one verdict.

## Requirements

### Requirement: Change check command
The CLI SHALL provide `specfold change check <change> [--ready [--mark [--refresh]] [--by <actor>]] [--json]`, which checks `openspec/changes/<change>/` against the brief rules B0-B5, the knowledge rules K0-K6 and the tasks rules, with `--ready` also the ready rules R1-R7, and SHALL exit with 0 when no finding is an error, 1 when one is, and 2 on usage or environment errors such as a missing argument or an unknown change.

#### Scenario: Clean change
- **WHEN** a change has a valid `brief.md`, `knowledge.md` and `tasks.md`
- **THEN** `specfold change check <change>` exits with 0

#### Scenario: Unknown change
- **WHEN** `specfold change check missing-change` runs and no active change has that name
- **THEN** the command prints an environment error and exits with 2

#### Scenario: Mark without ready
- **WHEN** `specfold change check <change> --mark` runs without `--ready`
- **THEN** the command prints a usage error and exits with 2

#### Scenario: Refresh without mark
- **WHEN** `specfold change check <change> --ready --refresh` runs without `--mark`
- **THEN** the command prints a usage error and exits with 2

### Requirement: Change check output
Every finding SHALL carry a rule id, a severity, the file relative to the repository root, a line number when one applies, a message and a fix hint; tasks findings keep their group and task fields. With `--json`, the command SHALL print one object `{"ok", "change", "errors", "warnings", "findings"}`; without it, error lines, ready-rule warning lines and a summary line.

#### Scenario: JSON output
- **WHEN** `brief.md` has no `Confirmation` section and `--json` is set
- **THEN** stdout parses as JSON with `"ok": false` and a finding with `"rule": "B1"`, `"severity": "error"` and `"file"` ending in `brief.md`

### Requirement: Tasks check included
`specfold change check <change>` SHALL run the tasks check for the same change and include its findings, rule ids and exit-code effect in its own result.

#### Scenario: Tasks error fails change check
- **WHEN** a change's `knowledge.md` is valid but its `tasks.md` has a `T4` cycle
- **THEN** `specfold change check <change>` reports the `T4` error and exits with 1

### Requirement: Skip-specs changes
For a change whose `.openspec.yaml` sets `skip_specs: true`, the brief rules SHALL require only the `Wish` and `Confirmation` sections, and K5 SHALL not apply.

#### Scenario: Short brief for tooling
- **WHEN** a `skip_specs` change has a brief with only `Wish` and a filled-in `Confirmation`
- **THEN** no B1 finding is reported

### Requirement: B0 brief present
The command SHALL report an error with rule `B0` when the change has no `brief.md`.

#### Scenario: Missing brief
- **WHEN** the change folder has no `brief.md`
- **THEN** a `B0` error is reported

### Requirement: B1 brief sections
The command SHALL report an error with rule `B1` for every missing level-2 section among `Wish`, `Decisions`, `Out of scope`, `Open questions` and `Confirmation`, and when `Wish` is empty.

#### Scenario: Empty wish
- **WHEN** `## Wish` is followed directly by `## Decisions`
- **THEN** a `B1` error is reported for `Wish`

### Requirement: B2 confirmation
The command SHALL report an error with rule `B2` when `Confirmation` lacks a `confirmed_by:` value of the form `human:<login>` or a `confirmed_at:` value in ISO 8601 with a UTC offset.

#### Scenario: Agent confirmation
- **WHEN** `confirmed_by: claude-code/claude-opus-5-5`
- **THEN** a `B2` error is reported

#### Scenario: Timestamp without offset
- **WHEN** `confirmed_at: 2026-10-26T10:00:00`
- **THEN** a `B2` error is reported

### Requirement: B3 open questions owned
The command SHALL report an error with rule `B3` for every list item in `Open questions` that does not contain `(owner: <actor>)` followed by a non-empty reason. A section with no list items, or holding only `none`, SHALL pass.

#### Scenario: Unowned question
- **WHEN** `Open questions` contains `- Which retention period?`
- **THEN** a `B3` error is reported for that line

#### Scenario: Owned question
- **WHEN** `Open questions` contains `- Which retention period? (owner: human:samiuens) No requirement depends on it.`
- **THEN** no `B3` finding is reported for that line

### Requirement: B4 decisions sourced
The command SHALL report an error with rule `B4` for every row of the `Decisions` table with an empty `Question` or `Answer`, or a `Source` other than `user`, `delegated` or `knowledge:/<path>.md` naming an existing concept.

#### Scenario: Unknown knowledge source
- **WHEN** a row's source is `knowledge:/decisions/missing.md` and no such concept exists
- **THEN** a `B4` error is reported for that row

### Requirement: K0 knowledge present
The command SHALL report an error with rule `K0` when the change has no `knowledge.md`.

#### Scenario: Missing knowledge delta
- **WHEN** the change folder has no `knowledge.md`
- **THEN** a `K0` error is reported

### Requirement: K1 delta block
The command SHALL report an error with rule `K1` when `knowledge.md` has no `## Delta` section holding exactly one fenced `yaml` block, the block is not valid YAML, or `ops` is not a list.

#### Scenario: Broken YAML
- **WHEN** the delta block contains `ops: [`
- **THEN** a `K1` error is reported with the block's line

### Requirement: K2 op entries
The command SHALL report an error with rule `K2` for every op whose `op` is not `create`, `update` or `deprecate`, whose `path` is not a bundle-relative `.md` path without a leading `/` or `..` segment, whose `type` is not a configured type, or whose `summary` is missing, empty or longer than 160 characters.

#### Scenario: Unknown op
- **WHEN** an op has `op: rename`
- **THEN** a `K2` error is reported for that op

### Requirement: K3 empty delta reason
The command SHALL report an error with rule `K3` when `ops` is empty and `empty_reason` is missing or empty.

#### Scenario: Empty delta without reason
- **WHEN** `ops: []` and `empty_reason: ""`
- **THEN** a `K3` error is reported

### Requirement: K4 targets match the bundle
The command SHALL report an error with rule `K4` when an `update` or `deprecate` op names a file missing from the bundle, or when any op names an existing file whose `type` differs from the op's `type`.

#### Scenario: Update of a missing concept
- **WHEN** an op is `update` for `decisions/missing.md` and that file does not exist
- **THEN** a `K4` error is reported

#### Scenario: Concept written before archive
- **WHEN** an op is `create` for `capabilities/guest-checkout.md` and that file exists with `type: Capability`
- **THEN** no `K4` finding is reported

### Requirement: K5 capability coverage
The command SHALL report an error with rule `K5` for every capability `<cap>` with a delta spec under `specs/<cap>/spec.md` that has no op with `type: Capability` and `path: capabilities/<cap>.md`, using `op: create` when `openspec/specs/<cap>/spec.md` does not exist yet and `op: update` when it does.

#### Scenario: New capability without card
- **WHEN** the change adds `specs/guest-checkout/spec.md` and the delta has no op for `capabilities/guest-checkout.md`
- **THEN** a `K5` error is reported naming `guest-checkout`

### Requirement: K6 unique paths
The command SHALL report an error with rule `K6` when two ops name the same path.

#### Scenario: Duplicate path
- **WHEN** two ops both name `decisions/guest-orders.md`
- **THEN** a `K6` error is reported for the second op

### Requirement: B5 agent latitude
When `brief.md` has an `Agent latitude` section, the check SHALL report an error with rule `B5` for each filled line other than `decide: [<ids>]` or `park: [<ids>]`, each unknown category id, each hard-floor category in `decide`, and each category listed in both.

#### Scenario: Floor category delegated in a brief
- **WHEN** the brief's `Agent latitude` section has `decide: [naming, security]`
- **THEN** `specfold change check <change>` reports a `B5` error naming `security` and exits with 1

#### Scenario: Unknown id in a brief
- **WHEN** the brief's `Agent latitude` section has `park: [colours]`
- **THEN** a `B5` error names `colours` and the line

### Requirement: Ready check
With `--ready`, the check SHALL add the ready rules R1-R7 to its findings, each as an error, except the R7 warning when no default branch can be resolved. A change is ready when the check with `--ready` reports no error.

#### Scenario: Ready change
- **WHEN** a change passes the change check, `openspec validate --strict`, declares `x-depends-on: []`, records an `x-base` that is an ancestor of HEAD, has no open question, no merge since `x-base` touched what it plans, and every `Done when:` holds a code span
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

### Requirement: R6 no open question
With `--ready`, the check SHALL report an error with rule `R6` for every question without an answer in the change's `questions.md`, naming its id, and one error naming the file and line when `questions.md` is malformed.

#### Scenario: Open question blocks ready
- **WHEN** a change's `questions.md` holds the open question `Q2` and `specfold change check <change> --ready` runs
- **THEN** an `R6` error names `Q2` and the command exits with 1

#### Scenario: Answered questions pass
- **WHEN** every question in the change's `questions.md` has an answer
- **THEN** no `R6` error is reported

### Requirement: R7 plan still current
With `--ready`, for a change that carries `x-ready` or is being marked with `--mark`, has no ticked task and whose `x-base` is a commit, the check SHALL report an error with rule `R7` for every path the plan covers that a commit in `x-base..<default>` changed, naming the path and the short ids of those commits. `<default>` SHALL be `origin/HEAD`, else `origin/main`; the check SHALL never fetch.

#### Scenario: Merge touches an owned file
- **WHEN** a marked change's group 1 owns `src/mail/**` and a commit on `origin/main` after `x-base` changes `src/mail/send.ts`
- **THEN** `specfold change check <change> --ready` reports an `R7` error naming `src/mail/send.ts` and that commit's short id, and exits with 1

#### Scenario: Unrelated merge
- **WHEN** a marked change owns `src/mail/**` and the only commit on `origin/main` after `x-base` changes `src/billing/pay.ts`
- **THEN** no `R7` finding is reported

#### Scenario: Started change not checked
- **WHEN** a marked change has task 1.1 ticked and a commit on `origin/main` after `x-base` changes a file its group 1 owns
- **THEN** no `R7` finding is reported

#### Scenario: Unmarked change not checked
- **WHEN** a change without `x-ready` owns a file that a commit on `origin/main` after `x-base` changes, and `specfold change check <change> --ready` runs without `--mark`
- **THEN** no `R7` finding is reported

### Requirement: Paths a plan covers
For R7, a path SHALL count when it matches a `files` glob of a task group in `tasks.md`, is `openspec/specs/<capability>/spec.md` of a capability with a delta spec in the change, or is `knowledge/<path>` for an op path in `knowledge.md`. A path inside the knowledge bundle folder SHALL count only through `knowledge.md`, never through a `files` glob. Paths SHALL be relative to the directory holding `specfold.yaml`.

#### Scenario: Main spec of a modified capability
- **WHEN** a marked change has a delta spec `specs/checkout/spec.md` and a commit on `origin/main` after `x-base` changes `openspec/specs/checkout/spec.md`
- **THEN** an `R7` error names `openspec/specs/checkout/spec.md`

#### Scenario: Concept in the knowledge delta
- **WHEN** a marked change's `knowledge.md` has an op for `decisions/guest-orders.md` and a commit on `origin/main` after `x-base` changes `knowledge/decisions/guest-orders.md`
- **THEN** an `R7` error names `knowledge/decisions/guest-orders.md`

#### Scenario: Knowledge group glob ignored
- **WHEN** a marked change's Knowledge group owns `knowledge/**`, its `knowledge.md` names no op for `decisions/other.md`, and a commit on `origin/main` after `x-base` changes `knowledge/decisions/other.md`
- **THEN** no `R7` finding is reported

### Requirement: Ignored paths
R7 SHALL never count a path that matches `knowledge/**/index.md`, `knowledge/log.md` or a glob of `refresh.ignore` in `specfold.yaml`. `refresh.ignore` SHALL be a list of glob strings, empty when unset; any other value SHALL make every command that loads the settings exit with 2, naming the key.

#### Scenario: Generated index ignored
- **WHEN** a marked change's group owns `docs/**` and the only commits on `origin/main` after `x-base` change `knowledge/decisions/index.md` and `docs/commands.md`, and `refresh.ignore` is `["docs/commands.md"]`
- **THEN** no `R7` finding is reported

#### Scenario: Ignore list that is not a list
- **WHEN** `specfold.yaml` sets `refresh.ignore: docs/commands.md` and `specfold change check <change>` runs
- **THEN** the command exits with 2 naming `refresh.ignore`

### Requirement: Dependency and own commits exempt
R7 SHALL skip every commit whose `Task:` trailer names the change itself or a change listed in `x-depends-on`, or that changes a file in the folder of either under `openspec/changes/`, or in a dependency's archive folder under `openspec/changes/archive/`. Other commits SHALL count even when they belong to a dependency's sync or retro.

#### Scenario: Dependency task commit skipped
- **WHEN** a marked change declares `x-depends-on: [add-mail]` and owns `src/mail/**`, and the only commit on `origin/main` after `x-base` changes `src/mail/send.ts` with the trailer `Task: add-mail#2.1`
- **THEN** no `R7` finding is reported

#### Scenario: Dependency archive commit skipped
- **WHEN** a marked change declares `x-depends-on: [add-mail]` and has a delta spec for `mail`, and a commit on `origin/main` after `x-base` moves `add-mail` to `openspec/changes/archive/2026-11-30-add-mail/` and changes `openspec/specs/mail/spec.md`
- **THEN** no `R7` finding is reported

#### Scenario: Own planning commit skipped
- **WHEN** a marked change `add-mail-retry` owns `src/mail/**`, and the only commit on `origin/main` after `x-base` changes `openspec/changes/add-mail-retry/tasks.md` and `src/mail/send.ts`
- **THEN** no `R7` finding is reported

### Requirement: No default branch to compare
When a change that R7 applies to has a commit as `x-base` but neither `origin/HEAD` nor `origin/main` exists, the check SHALL report one `R7` warning saying that it cannot check for merges since `x-base`, and SHALL print it as a line without `--json` too. The change SHALL still pass the ready check.

#### Scenario: Clone without origin
- **WHEN** a marked change passes every other ready rule in a repository without `origin/HEAD` and `origin/main`
- **THEN** `specfold change check <change> --ready` prints an `R7` warning that it cannot check and exits with 0

### Requirement: Refreshing the ready marker
With `--ready --mark --refresh`, the command SHALL replace a recorded `x-base` by the merge base of HEAD with `origin/HEAD`, else `origin/main`, judge the ready rules against it, and on success write it and `x-ready` as `--mark` does. When that merge base equals the recorded `x-base`, it SHALL exit with 1, write nothing, and say to merge the default branch first; with `--json` as `{"ok": false, "change", "errors": 0, "warnings": 0, "findings": [], "marked": false, "message"}`.

#### Scenario: Refresh after merging the default branch
- **WHEN** a marked change fails R7, the default branch was merged into HEAD since, and `specfold change check <change> --ready --mark --refresh --by human:alice` runs
- **THEN** `.openspec.yaml` holds the new merge base as `x-base` and `x-ready` with `by: human:alice` and a new `at`, and the command exits with 0

#### Scenario: Refresh without a new merge base
- **WHEN** a change's recorded `x-base` is still the merge base of HEAD with `origin/main` and `--ready --mark --refresh --json` runs
- **THEN** the command exits with 1, stdout parses as JSON with `"ok": false`, `"errors": 0`, `"warnings": 0`, `"findings": []`, `"marked": false` and a `message` saying to merge the default branch first, and `.openspec.yaml` is unchanged

### Requirement: Ready marker format
`--mark` SHALL write `x-ready` as a one-line flow map with `by` and `at` in double quotes, so YAML 1.1 parsers such as the one behind the `check-yaml` pre-commit hook accept it. Reading `x-ready` SHALL accept quoted and plain values.

#### Scenario: Marker readable by YAML 1.1 parsers
- **WHEN** `--ready --mark --by human:alice` marks a ready change
- **THEN** `.openspec.yaml` has the line `x-ready: { by: "human:alice", at: "<timestamp>" }` with both values in double quotes
