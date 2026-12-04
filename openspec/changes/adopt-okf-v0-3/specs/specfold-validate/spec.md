## MODIFIED Requirements

### Requirement: OKF-1 parseable frontmatter
Every Markdown file in the bundle other than `index.md` and `log.md` SHALL start with a YAML frontmatter block that parses to a mapping. A frontmatter block that does not parse to a mapping SHALL be an error with rule `OKF-1` in every mode. A missing frontmatter block SHALL be an error with rule `OKF-1` in profile mode and a warning with rule `OKF-1` with `--okf-only`.

#### Scenario: Missing frontmatter
- **WHEN** `domain/term.md` has no frontmatter block and profile rules are active
- **THEN** an `OKF-1` error is reported for `domain/term.md`

#### Scenario: Missing frontmatter in OKF-only mode
- **WHEN** `domain/term.md` has no frontmatter block and the bundle is checked with `--okf-only`
- **THEN** an `OKF-1` warning is reported for `domain/term.md` and the exit code is unaffected

#### Scenario: Invalid YAML
- **WHEN** a concept's frontmatter is not valid YAML
- **THEN** an `OKF-1` error is reported with the line of the parse error, with or without `--okf-only`

### Requirement: OKF-2 non-empty type
Every frontmatter block of a concept SHALL contain a non-empty string `type`. A missing, null or empty `type` SHALL be an error with rule `OKF-2` in profile mode and a warning with rule `OKF-2` with `--okf-only`.

#### Scenario: Empty type
- **WHEN** a concept has `type: ""` and profile rules are active
- **THEN** an `OKF-2` error is reported

#### Scenario: Missing type in OKF-only mode
- **WHEN** a file's frontmatter has no `type` and the bundle is checked with `--okf-only`
- **THEN** an `OKF-2` warning is reported and the exit code is unaffected

### Requirement: OKF-3 index and log files
Each `index.md` below the bundle root SHALL have no frontmatter; the bundle-root `index.md` MAY have frontmatter containing only the keys `okf_version`, `title`, `description`, `license` and keys starting with `x-`. Each `log.md` SHALL have no frontmatter, and its `##` headings SHALL be valid `YYYY-MM-DD` dates in descending order. Violations SHALL be errors with rule `OKF-3`.

#### Scenario: Frontmatter in a folder index
- **WHEN** `decisions/index.md` starts with a frontmatter block
- **THEN** an `OKF-3` error is reported

#### Scenario: Bundle metadata in root index
- **WHEN** the root `index.md` frontmatter contains `okf_version`, `title`, `description`, `license` and `x-acme-owner`
- **THEN** no `OKF-3` finding is reported

#### Scenario: Extra key in root index
- **WHEN** the root `index.md` frontmatter contains `okf_version` and `kit_version`
- **THEN** an `OKF-3` error is reported naming `kit_version`

#### Scenario: Log out of order
- **WHEN** `log.md` has `## 2026-10-01` before `## 2026-10-20`
- **THEN** an `OKF-3` error is reported

#### Scenario: Frontmatter in log
- **WHEN** `log.md` starts with a frontmatter block containing `type: Log`
- **THEN** an `OKF-3` error is reported

### Requirement: P4 trust fields
In profile mode, every concept SHALL have `generated` or `verified`. `generated` SHALL be a mapping with `by` and `at`; `verified` SHALL be a list of such mappings or a single one. Each `by` SHALL match `<producer>/<version>` or `<scheme>:<id>`, where `<scheme>` is a lowercase word such as `human`, `process` or `team` and `<id>` is not empty. Violations SHALL be errors with rule `P4`.

#### Scenario: Neither field
- **WHEN** a concept has neither `generated` nor `verified`
- **THEN** a `P4` error is reported

#### Scenario: Bare verified mapping accepted
- **WHEN** a concept has `verified: { by: human:ada, at: 2026-10-26T10:00:00Z }`
- **THEN** no `P4` finding is reported for it

#### Scenario: Other actor schemes accepted
- **WHEN** a concept has `verified: [{ by: team:payments, at: 2026-10-26T10:00:00Z }]`
- **THEN** no `P4` finding is reported for it

#### Scenario: Malformed actor
- **WHEN** a concept has `generated: { by: claude, at: 2026-10-26T10:00:00Z }`
- **THEN** a `P4` error is reported for the actor `claude`

### Requirement: P5 timestamps with offset
In profile mode, `generated.at` and every `verified[].at` SHALL be an ISO 8601 date-time with an explicit offset (`Z` or `±hh:mm`). `stale_after`, every `sources[].last_modified` and `usage_window.from` and `usage_window.to` (top-level and in a `sources` entry) SHALL be such a date-time or a date-only value `YYYY-MM-DD`. Other values SHALL be errors with rule `P5`.

#### Scenario: Offset missing
- **WHEN** a concept has `stale_after: 2026-11-25T00:00:00`
- **THEN** a `P5` error is reported

#### Scenario: Z and numeric offsets accepted
- **WHEN** timestamps use `2026-10-26T10:00:00Z` and `2026-10-26T10:00:00+01:00`
- **THEN** no `P5` finding is reported

#### Scenario: Date-only stale_after accepted
- **WHEN** a concept has `stale_after: 2027-03-01` or a source with `last_modified: 2026-08-21`
- **THEN** no `P5` finding is reported

#### Scenario: Date-only generated.at rejected
- **WHEN** a concept has `generated: { by: claude-code/x, at: 2026-10-26 }`
- **THEN** a `P5` error is reported

#### Scenario: Usage window checked
- **WHEN** a concept has `usage_window: { from: 2026-01-01, to: last week }`
- **THEN** a `P5` error is reported for `usage_window.to`

## ADDED Requirements

### Requirement: OKF-only rules
With `--okf-only`, the command SHALL apply only rules `OKF-1` to `OKF-3` and SHALL NOT read `specfold.yaml`. Unknown keys, unknown types, missing optional fields and broken links SHALL NOT produce findings in this mode.

#### Scenario: Plain OKF bundle passes
- **WHEN** a bundle whose concepts carry only `type` and arbitrary extra keys is checked with `--okf-only`
- **THEN** no findings are reported and the command exits with 0

#### Scenario: OKF v0.3 sample passes
- **WHEN** the unpatched `acme_retail` fixture, copied from `bundles/acme_retail/` of the OKF repository at commit 527e81a, is checked with `--okf-only`
- **THEN** no findings are reported and the command exits with 0

### Requirement: Empty values count as absent
In every mode, a top-level frontmatter key whose value is null, an empty string or an empty list SHALL be treated like an absent key by every rule. Nested values SHALL keep the rules that check them.

#### Scenario: Null stale_after on a Runbook
- **WHEN** a `Runbook` has `stale_after:` with no value
- **THEN** a `P7` error is reported as if the key were missing, and no `P5` finding is reported

#### Scenario: Empty verified list
- **WHEN** a concept has `verified: []` and no `generated`
- **THEN** a `P4` error is reported for a concept with neither field

#### Scenario: Nested empty value keeps its rule
- **WHEN** a concept has a `sources` entry with `resource: ""`
- **THEN** a `P6` error is reported

### Requirement: P15 superseded_by
In profile mode, a `superseded_by` value SHALL be a single string path, bundle-absolute or relative to the concept file's folder, that resolves inside the bundle to another file with frontmatter and a non-empty `type`, and a concept with `superseded_by` SHALL have `status: deprecated`. Violations SHALL be errors with rule `P15`.

#### Scenario: Valid replacement
- **WHEN** a concept has `status: deprecated` and `superseded_by: /decisions/new.md`, and that concept exists
- **THEN** no `P15` finding is reported

#### Scenario: Relative path
- **WHEN** `decisions/old.md` has `status: deprecated` and `superseded_by: new.md`, and `decisions/new.md` exists
- **THEN** no `P15` finding is reported

#### Scenario: Missing target
- **WHEN** a deprecated concept has `superseded_by: /decisions/missing.md`
- **THEN** a `P15` error is reported

#### Scenario: Not deprecated
- **WHEN** a concept with `status: stable` has `superseded_by: /decisions/new.md`
- **THEN** a `P15` error is reported

#### Scenario: List value
- **WHEN** a deprecated concept has `superseded_by: [/decisions/a.md, /decisions/b.md]`
- **THEN** a `P15` error is reported

#### Scenario: Target is not a concept
- **WHEN** a deprecated concept has `superseded_by: /decisions/` or names a file without frontmatter or without `type`
- **THEN** a `P15` error is reported

#### Scenario: Target outside the bundle
- **WHEN** `decisions/old.md` is deprecated and has `superseded_by: ../../docs/plan.md`
- **THEN** a `P15` error is reported

#### Scenario: Self-reference
- **WHEN** `decisions/old.md` is deprecated and has `superseded_by: /decisions/old.md`
- **THEN** a `P15` error is reported

## REMOVED Requirements

### Requirement: OKF-only mode
**Reason**: Its sample scenario compares a patched and an unpatched copy of acme_retail; the OKF v0.3 sample needs no patches, so the requirement is replaced by "OKF-only rules" with a single unpatched copy.
**Migration**: None for users; `--okf-only` behaves as before apart from the OKF-1 and OKF-2 severities. See "OKF-only rules".
