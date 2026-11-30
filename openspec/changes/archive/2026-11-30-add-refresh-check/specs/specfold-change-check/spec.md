## MODIFIED Requirements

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

### Requirement: Ready check
With `--ready`, the check SHALL add the ready rules R1-R7 to its findings, each as an error, except the R7 warning when no default branch can be resolved. A change is ready when the check with `--ready` reports no error.

#### Scenario: Ready change
- **WHEN** a change passes the change check, `openspec validate --strict`, declares `x-depends-on: []`, records an `x-base` that is an ancestor of HEAD, has no open question, no merge since `x-base` touched what it plans, and every `Done when:` holds a code span
- **THEN** `specfold change check <change> --ready` exits with 0

#### Scenario: Each missing criterion reported
- **WHEN** a change has no `x-depends-on` and no `x-base` and `--ready --json` is set
- **THEN** the findings include an `R3` and an `R4` error, and the command exits with 1

## ADDED Requirements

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
