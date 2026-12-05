# specfold-gate Specification

## Purpose
Defines `specfold gate`, the single merge verdict: it runs the merge-gate rules on what a branch changes against a base, blocks on failing blocking rules and reports the rest as warnings.

## Requirements

### Requirement: Gate command
The CLI SHALL provide `specfold gate --base <ref> [--local] [--label <name>]... [--pr-body <file>] [--json]`. It SHALL exit with 0 when no blocking rule fails, 1 when one does, and 2 on usage or environment errors such as a missing `--base` or a base git cannot resolve.

#### Scenario: Clean branch
- **WHEN** a branch changes a source file together with a valid active change, and nothing else is wrong
- **THEN** `specfold gate --base main` exits with 0

#### Scenario: Unknown base
- **WHEN** `specfold gate --base nope` runs and `nope` is not a git ref
- **THEN** the command prints an environment error and exits with 2

### Requirement: Diff under review
The gate SHALL judge the files changed between the merge base of `<ref>` and `HEAD` and `HEAD`. With `--local`, it SHALL also count uncommitted and untracked files.

#### Scenario: Uncommitted file counts locally
- **WHEN** a source file is modified but not committed and `specfold gate --base main --local` runs
- **THEN** the file counts as changed for every rule

### Requirement: Gate output
Every finding SHALL carry a rule id, an effect (`block` or `warn`), a repository-relative path when one applies, a line number when one applies, a message and a fix hint. With `--json`, the command SHALL print `{"ok", "base", "findings", "counts"}`; without it, blocking findings first, then warnings, then a summary line naming the blocking rules.

#### Scenario: JSON verdict
- **WHEN** G2 fails and `--json` is set
- **THEN** stdout parses as JSON with `"ok": false` and a finding with `"rule": "G2"` and `"effect": "block"`

### Requirement: G1 bundle conforms
The gate SHALL block with rule `G1` for every `specfold validate` error on the bundle other than the link rules L1 and L2.

#### Scenario: Missing frontmatter key
- **WHEN** a concept lacks `type`
- **THEN** a blocking `G1` finding names it

### Requirement: G2 indexes current
The gate SHALL block with rule `G2` for every `index.md` that `specfold index --check` reports as outdated.

#### Scenario: Stale index
- **WHEN** a new concept was added without regenerating its folder's `index.md`
- **THEN** a blocking `G2` finding names that `index.md`

### Requirement: G3 OpenSpec validates
The gate SHALL run `openspec validate --all --strict` and block with rule `G3` when it fails. When OpenSpec is not installed, it SHALL exit with an environment error, or report a `G3` warning with `--local`.

#### Scenario: Invalid delta spec
- **WHEN** a change's delta spec has a requirement without a scenario
- **THEN** a blocking `G3` finding is reported

### Requirement: G4 source changes need a change
When the diff touches a file matching `source_globs`, the gate SHALL block with rule `G4` unless the diff also changes a file in an active change folder, adds an archived change, or `--label no-spec` is given and the `--pr-body` file contains a non-empty `No-spec reason:` line. With `--local`, an unsatisfied G4 SHALL warn instead of block.

#### Scenario: Code without change
- **WHEN** a branch only changes `src/app.ts`, which matches `source_globs`
- **THEN** a blocking `G4` finding is reported

#### Scenario: Escape with reason
- **WHEN** the same branch is gated with `--label no-spec` and a PR body containing `No-spec reason: dependency bump`
- **THEN** no `G4` finding is reported

### Requirement: G5 knowledge delta valid
For every active change the diff touches that has a `tasks.md`, the gate SHALL block with rule `G5` for each knowledge-rule error (K0-K6) of `specfold change check`. A touched change without `tasks.md` is still being planned and SHALL be skipped by G5 and G18.

#### Scenario: Missing knowledge delta
- **WHEN** a touched change has no `knowledge.md`
- **THEN** a blocking `G5` finding names the change

#### Scenario: Change being planned
- **WHEN** a touched change has a brief and a proposal but no `knowledge.md` and no `tasks.md`
- **THEN** no `G5` and no `G18` finding is reported for it

### Requirement: G6 archived delta applied
For every change the diff archives, the gate SHALL block with rule `G6` when its knowledge rules fail or `specfold sync <change> --dry-run` reports anything left to change.

#### Scenario: Archived without sync
- **WHEN** a branch archives a change whose capability card lacks its `spec` key
- **THEN** a blocking `G6` finding names the change and the missing action

### Requirement: G8 no claimed human actor
The gate SHALL block with rule `G8` for every changed concept whose `generated.by` is a `human:` actor.

#### Scenario: Agent claims a human
- **WHEN** a changed concept has `generated: { by: human:ana, at: ... }`
- **THEN** a blocking `G8` finding names it

### Requirement: G9 touched concept not stale
The gate SHALL report rule `G9` for every changed concept whose `stale_after` has passed, blocking unless `gate.block_on_stale_touched` is false, then warning. A date-only `stale_after` SHALL mean the start of that day in UTC.

#### Scenario: Edited stale reference
- **WHEN** a branch edits a Reference with `stale_after: 2020-01-01T00:00:00Z`
- **THEN** a blocking `G9` finding names it

#### Scenario: Edited reference with a passed date-only value
- **WHEN** a branch edits a Reference with `stale_after: 2020-01-01`
- **THEN** a blocking `G9` finding names it

### Requirement: G10 links resolve
The gate SHALL report rule `G10` for every link error (L1, L2) of `specfold validate`, blocking unless `gate.block_on_broken_links` is false, then warning.

#### Scenario: Broken link
- **WHEN** a concept links to `/decisions/missing.md`
- **THEN** a blocking `G10` finding is reported

### Requirement: G12 bundle health
The gate SHALL warn with rule `G12` for every finding of audit rules A1 and A2 in the bundle.

#### Scenario: Old draft elsewhere
- **WHEN** an untouched concept has been unverified for longer than the audit limit
- **THEN** a `G12` warning is reported and the gate still exits with 0

### Requirement: G13 brief confirmed
For every active change the diff touches, the gate SHALL block with rule `G13` for each brief-rule error B0-B4 of `specfold change check`, and warn with rule `G13` for each `B5` error.

#### Scenario: Unconfirmed brief
- **WHEN** a touched change's brief has an empty `confirmed_by`
- **THEN** a blocking `G13` finding is reported

#### Scenario: Latitude error warns
- **WHEN** the diff touches an active change whose brief delegates `security` in its `Agent latitude` section
- **THEN** a `G13` warning names `security` and no blocking `G13` finding is reported for it

### Requirement: G14 code references resolve
The gate SHALL block with rule `G14` for every `see knowledge:` reference in a changed file that names a missing concept, and warn for one naming a deprecated concept. Dangling references in unchanged files SHALL only warn.

#### Scenario: New dangling reference
- **WHEN** a changed source file contains `// see knowledge: /decisions/missing.md`
- **THEN** a blocking `G14` finding names the file and line

#### Scenario: Old dangling reference
- **WHEN** an unchanged file contains a reference to a missing concept
- **THEN** a `G14` warning is reported

### Requirement: G18 task breakdown
For every active change the diff touches that has a `tasks.md`, the gate SHALL run `specfold tasks check <change> --base <ref>`, block with rule `G18` for its errors and warn for its warnings.

#### Scenario: Overlapping parallel groups
- **WHEN** a touched change has two independent groups owning `src/**`
- **THEN** a blocking `G18` finding carries the `T5` message

### Requirement: G7 human claims match the PR
With `--pr <number>`, the gate SHALL read the pull request's author and reviews from the GitHub REST API and block with rule `G7` for every `human:<login>` that the diff adds to a concept's `verified` or `committed_by` or a brief's `confirmed_by`, unless the login is the PR author or a reviewer whose latest review, ignoring `COMMENTED` reviews, is `APPROVED`. Logins SHALL be compared case-insensitively.

#### Scenario: Approver verified
- **WHEN** a PR by `ana` adds `verified: { by: human:ben, ... }` and `ben`'s latest review is `APPROVED`
- **THEN** no `G7` finding is reported

#### Scenario: Claimed stranger
- **WHEN** a PR by `ana` adds `confirmed_by: human:carl` and `carl` has not approved
- **THEN** a blocking `G7` finding names `carl` and the file

#### Scenario: Approval withdrawn
- **WHEN** `ben` first approved and later requested changes
- **THEN** `ben` does not count as an approver

#### Scenario: Comment after approval
- **WHEN** `ben` first approved and later left a review with state `COMMENTED`
- **THEN** `ben` still counts as an approver

#### Scenario: Commitment claimed for someone else
- **WHEN** a PR by `ana` adds a commitment with `committed_by: human:carl` and `carl` has not approved
- **THEN** a blocking `G7` finding names `carl` and the file

### Requirement: G7 GitHub access
The gate SHALL authenticate with `GITHUB_TOKEN`, take the repository from `GITHUB_REPOSITORY` and the API base from `GITHUB_API_URL` (default `https://api.github.com`), and SHALL exit with an environment error when any request fails or the token or repository is missing.

#### Scenario: Missing token
- **WHEN** `specfold gate --base main --pr 7` runs without `GITHUB_TOKEN`
- **THEN** the command exits with 2 and says that `GITHUB_TOKEN` is required for `--pr`

### Requirement: G7 without a PR
Without `--pr`, the gate SHALL warn with rule `G7` once when the diff adds any `human:` claim, saying that the claim is checked in CI.

#### Scenario: Local verification
- **WHEN** a branch adds a `verified` entry and the gate runs with `--local` and no `--pr`
- **THEN** a `G7` warning is reported and no request is made

### Requirement: Gate summary
With `--summary <file>`, the gate SHALL also write a Markdown summary to that file: a heading with the verdict, one table with rule, effect, path, message and fix for every finding in output order (left out when there are none), and a line with the number of warnings per rule. The summary SHALL be written whether or not the gate blocks.

#### Scenario: Summary of a blocked branch
- **WHEN** G4 blocks, G12 warns twice and `--summary summary.md` is set
- **THEN** `summary.md` starts with a heading naming G4, has one table row per finding with `|` in messages escaped, and ends with `Warnings: G12 2`

### Requirement: G15 scenarios traced
For every change with a `tasks.md` that the diff touches or archives, the gate SHALL block with rule `G15` for each scenario of the change's `ADDED` and `MODIFIED` requirements that has no test reference (`specfold trace`). It SHALL block for every test reference that names no known scenario. When main-spec scenarios outside those changes have no test reference, it SHALL report one `G15` warning with their number.

#### Scenario: New scenario without test
- **WHEN** a touched change with `tasks.md` adds the scenario `Guest pays` and no test references it
- **THEN** a blocking `G15` finding names the scenario id and the change's spec file

#### Scenario: Planned change skipped
- **WHEN** a touched change has delta specs but no `tasks.md`
- **THEN** no `G15` finding is reported for its scenarios

#### Scenario: Renamed scenario
- **WHEN** the PR archives a change that renamed a scenario and a test still references the old id
- **THEN** a blocking `G15` finding names the test file and line

#### Scenario: Old gaps
- **WHEN** three main-spec scenarios the PR does not change have no test reference
- **THEN** one `G15` warning reports 3 uncovered scenarios and the gate can still pass

### Requirement: G16 drift on changed files
For every changed file that is a dependent path of a concept (`specfold drift`) while the diff does not change that concept's file, the gate SHALL warn with rule `G16`, naming the file and the concept. With `gate.block_on_drift: true` in `specfold.yaml`, these findings SHALL block instead.

#### Scenario: Code changed, concept untouched
- **WHEN** a PR changes `src/retry.ts`, which `decisions/retries.md` depends on, and does not change that concept
- **THEN** a `G16` warning names `src/retry.ts` and `decisions/retries.md`

#### Scenario: Concept updated in the same PR
- **WHEN** the PR also changes `knowledge/decisions/retries.md`
- **THEN** no `G16` finding is reported for it

#### Scenario: Blocking configured
- **WHEN** `gate.block_on_drift` is `true` and a dependent file changes without its concept
- **THEN** the `G16` finding blocks

### Requirement: G17 design treats open commitments
For every active change the diff touches that has a `design.md`, the gate SHALL warn with rule `G17` when the design's `## Commitments` section lists a commitment as `blocked`, when it links to a commitment that does not exist or is not `open`, and when the section is missing while the bundle holds at least one open commitment.

#### Scenario: Blocked commitment
- **WHEN** a touched change's design lists `- [EU hosting](/commitments/eu-hosting.md): blocked: needs a US-only queue`
- **THEN** a `G17` warning names the change and the commitment

#### Scenario: Section missing
- **WHEN** the bundle has an open commitment and a touched change's `design.md` has no `## Commitments` section
- **THEN** a `G17` warning names the design file

#### Scenario: All kept
- **WHEN** every listed commitment is open and marked `kept`
- **THEN** no `G17` finding is reported for the change

### Requirement: G17 withdrawal signed by a human
The gate SHALL block with rule `G17` for every `Deferred Commitment` whose `state` the diff changes to `withdrawn` unless the diff also adds a `verified` entry with a `human:` actor to that concept.

#### Scenario: Withdrawn by hand
- **WHEN** a PR changes a commitment to `state: withdrawn` with a `reason` but adds no `verified` entry
- **THEN** a blocking `G17` finding names the commitment

#### Scenario: Withdrawn with the command
- **WHEN** a PR carries the result of `specfold commitments withdraw`, which adds `verified: { by: human:ana, ... }`
- **THEN** no `G17` finding is reported, and G7 checks `ana` against the PR

### Requirement: Adoption PR
When the base commit has no `specfold.yaml`, the gate SHALL skip G4 and add a line to its output and summary naming the branch an adoption PR; every other rule SHALL run as usual.

#### Scenario: Migration PR
- **WHEN** the base has no `specfold.yaml` and the branch adds it together with a change to `src/app.ts`
- **THEN** no `G4` finding is reported and the output names the branch an adoption PR

#### Scenario: Later PR
- **WHEN** the base already has `specfold.yaml` and the branch only changes `src/app.ts`
- **THEN** G4 blocks as usual

### Requirement: G11 always-loaded budget
When the diff changes `AGENTS.md`, `CLAUDE.md`, a file either imports with `@`, `openspec/config.yaml`, a `SKILL.md` in `.agents/skills/` or `.claude/settings.json`, the gate SHALL warn with rule `G11` for each budget `specfold stats` reports as exceeded at the head. G11 SHALL never block.

#### Scenario: AGENTS.md grows past its budget
- **WHEN** a PR adds text that brings `AGENTS.md` to 2300 tokens
- **THEN** a `G11` warning names `AGENTS.md`, 2300 tokens and the budget 2000, and the gate still passes

#### Scenario: Set untouched
- **WHEN** `AGENTS.md` is already over its budget and a PR changes only `src/app.ts`
- **THEN** no `G11` finding is reported

### Requirement: Require command
The CLI SHALL provide `specfold gate require [--dry-run] [--json]`, which works through the `gh` CLI on the github.com repository of the current checkout. It SHALL exit with 0 when the ruleset of the requirement "Required gate ruleset" exists afterwards and with 2 when it can't be read or written. With `--dry-run` it SHALL report what it would do and write nothing.

#### Scenario: Created
- **WHEN** `specfold gate require` runs with an admin gh login on a repository without a `specfold-gate` ruleset
- **THEN** a ruleset `specfold-gate` requiring the check `specfold-gate` on the default branch exists, and the command exits with 0

#### Scenario: Dry run
- **WHEN** `specfold gate require --dry-run` runs on a repository without the ruleset
- **THEN** the output says the ruleset would be created, and no ruleset is written

### Requirement: Required gate ruleset
The ruleset SHALL be one repository ruleset named `specfold-gate` with enforcement `active`, targeting the default branch, with no bypass actors and one rule: the required status check `specfold-gate` from GitHub Actions, with "branches must be up to date" off. `gate require` SHALL create it when missing, update it when it differs, change nothing when it already matches, and leave every other ruleset untouched.

#### Scenario: Already in place
- **WHEN** the ruleset `specfold-gate` already matches and `specfold gate require` runs again
- **THEN** no ruleset is written, the output says the check is already required, and the command exits with 0

#### Scenario: Ruleset changed by hand
- **WHEN** someone added a bypass actor to the ruleset `specfold-gate` and `specfold gate require` runs
- **THEN** the ruleset is updated back to no bypass actors

#### Scenario: Other rulesets kept
- **WHEN** the repository has another ruleset on the default branch and `specfold gate require` runs
- **THEN** that ruleset is unchanged

### Requirement: Require command cannot set the check
When gh is missing or not logged in, the login lacks admin rights on the repository, or the repository cannot use rulesets, `specfold gate require` SHALL exit with 2 and print the reason and the manual steps: in the repository's settings, add a ruleset for the default branch that requires the status check `specfold-gate`.

#### Scenario: No admin rights
- **WHEN** GitHub refuses to create the ruleset because the login is not an admin of the repository
- **THEN** the command exits with 2 and prints the reason and the manual steps

### Requirement: OpenSpec rules in the knowledge profile
When `specfold.yaml` at the head sets `profile: knowledge`, the gate SHALL run neither `openspec validate` nor `specfold change check`, `tasks check` or `trace`, and SHALL report no `G3`, `G4`, `G5`, `G6`, `G13`, `G15` or `G18` finding and no design-section `G17` finding. Every other rule SHALL run as for the full profile.

#### Scenario: Knowledge repository without OpenSpec
- **WHEN** the gate runs in a knowledge-profile repository where OpenSpec is not installed
- **THEN** it does not exit with an environment error and reports no `G3` finding

#### Scenario: Knowledge rules still run
- **WHEN** a knowledge-profile branch adds a concept with a broken link
- **THEN** a `G10` finding is reported

### Requirement: G19 source changes need knowledge
In the knowledge profile, when the diff touches a file matching `source_globs`, the gate SHALL block with rule `G19` unless the diff also changes a file under the bundle root, or the label in `gate.escape_label` is given and the `--pr-body` file contains a non-empty `No-knowledge reason:` line. With `--local`, an unsatisfied G19 SHALL warn instead of block. G19 SHALL never run in the full profile.

#### Scenario: Code without knowledge
- **WHEN** a knowledge-profile branch only changes `ansible/site.yml`, which matches `source_globs`
- **THEN** a blocking `G19` finding is reported with a fix naming `knowledge/` and the escape label

#### Scenario: Code with a log entry
- **WHEN** the same branch also changes `knowledge/log.md`
- **THEN** no `G19` finding is reported

#### Scenario: Knowledge escape with reason
- **WHEN** the branch is gated with `--label no-knowledge`, `gate.escape_label` is `no-knowledge`, and the PR body contains `No-knowledge reason: dependency bump`
- **THEN** no `G19` finding is reported

#### Scenario: Full profile
- **WHEN** a full-profile branch only changes `src/app.ts`
- **THEN** `G4` blocks and no `G19` finding is reported

### Requirement: G19 adoption PR
When the base commit has no `specfold.yaml`, the gate SHALL skip G19 as it skips G4 and name the branch an adoption PR.

#### Scenario: Knowledge migration PR
- **WHEN** the base has no `specfold.yaml` and the branch adds it with `profile: knowledge` together with a change to `ansible/site.yml`
- **THEN** no `G19` finding is reported and the output names the branch an adoption PR

### Requirement: G20 ready changes stay ready
For every active change the diff adds or changes that carries `x-ready` in its `.openspec.yaml`, the gate SHALL warn with rule `G20` for each error of `specfold change check <change> --ready`, naming the change and the failing rule.

#### Scenario: Marked change no longer ready
- **WHEN** the diff changes a task of a change marked ready so that its `Done when:` holds no code span or scenario id
- **THEN** a `G20` warning names the change and `R2`, and the gate does not block for it

#### Scenario: Unmarked change ignored
- **WHEN** the diff touches an active change without `x-ready` that has no `x-base`
- **THEN** no `G20` finding is reported

### Requirement: G21 parked changes and log files
For every active change the diff adds or changes, the gate SHALL warn with rule `G21` when the change is parked, naming the change and its number of open questions, and for each error that makes its `assumptions.md` or `questions.md` malformed, naming the file and line. G21 SHALL only warn.

#### Scenario: Parked change warns
- **WHEN** the diff touches an active change whose `questions.md` holds one open question
- **THEN** a `G21` warning names the change and 1 open question, and the gate does not block for it

#### Scenario: Malformed assumption log warns
- **WHEN** the diff touches an active change whose `assumptions.md` has a section `## A2` without a `yaml` block
- **THEN** a `G21` warning names `assumptions.md` and the line of `## A2`

#### Scenario: Answered questions quiet
- **WHEN** the diff touches an active change whose questions all have answers and whose log files are well-formed
- **THEN** no `G21` finding is reported
