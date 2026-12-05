## MODIFIED Requirements

### Requirement: Trust flags
Each result SHALL carry the flags that apply, in this order: `deprecated` when `status` is `deprecated`, `stale` when `stale_after` is before the current time or cannot be parsed, `drift` when the concept is possibly stale by the rules of `specfold drift`, `unverified` when there is no current `human:` verification event. A date-only `stale_after` SHALL mean the start of that day in UTC, and a null or empty value SHALL count as absent. A `verified` entry SHALL be a current event when it has `by` and a parseable `at`, and that `at` is at or after `generated.at`; a missing or unparseable `generated.at` SHALL make every such entry current. Outside a git repository, the `drift` flag SHALL be left out.

#### Scenario: Stale and unverified
- **WHEN** a matching concept has `stale_after: 2020-01-01T00:00:00Z` and no `verified`
- **THEN** its result carries the flags `stale` and `unverified`

#### Scenario: Code changed after verification
- **WHEN** a matching, verified concept's dependent file was committed after its baseline
- **THEN** its result carries the flag `drift`

#### Scenario: Verified before the last meaningful edit
- **WHEN** a matching concept has `generated.at: 2026-11-10T09:00:00Z` and its only `verified` entry has `at: 2026-11-01T09:00:00Z`
- **THEN** its result carries the flag `unverified`

#### Scenario: Verified after the last meaningful edit
- **WHEN** a matching concept has `generated.at: 2026-11-10T09:00:00Z` and a `verified` entry with `by: human:ada` and `at: 2026-11-12T09:00:00Z`
- **THEN** its result does not carry the flag `unverified`

#### Scenario: Incomplete verification event
- **WHEN** a matching concept's only `verified` entry has `by: human:ada` and no `at`
- **THEN** its result carries the flag `unverified`

#### Scenario: Non-human verifier
- **WHEN** a matching concept's only current `verified` entry has `by: team:payments`
- **THEN** its result carries the flag `unverified`

#### Scenario: Unparseable generated.at
- **WHEN** a matching concept has `generated.at: yesterday` and a `verified` entry with `by: human:ada` and `at: 2026-11-12T09:00:00Z`
- **THEN** its result does not carry the flag `unverified`

#### Scenario: Empty verified list
- **WHEN** a matching concept has `verified: []`
- **THEN** its result carries the flag `unverified`

#### Scenario: Unparseable stale_after
- **WHEN** a matching concept has `stale_after: next spring`
- **THEN** its result carries the flag `stale`

#### Scenario: Date-only stale_after
- **WHEN** a matching concept has `stale_after: 2020-01-01`
- **THEN** its result carries the flag `stale`

### Requirement: Human output
Without `--json`, the command SHALL print one line per result: `<repo-relative path> - <title>: <description>`, followed by ` [<flags>]` when flags apply, comma-separated, and by ` superseded by <repo-relative path>` when the concept is deprecated and its `superseded_by` resolves to a concept in the bundle. When nothing matches, it SHALL print `no matches`. The exit code SHALL be 0 in both cases.

#### Scenario: One line per hit
- **WHEN** a deprecated, unverified concept "Old checkout" with description "Replaced." matches
- **THEN** the line reads `knowledge/decisions/old-checkout.md - Old checkout: Replaced. [deprecated, unverified]`

#### Scenario: Replacement shown
- **WHEN** the same concept has `superseded_by: /decisions/new-checkout.md`, which exists
- **THEN** the line reads `knowledge/decisions/old-checkout.md - Old checkout: Replaced. [deprecated, unverified] superseded by knowledge/decisions/new-checkout.md`

#### Scenario: Unresolvable replacement
- **WHEN** a deprecated matching concept has `superseded_by: /decisions/missing.md`, which does not exist
- **THEN** its line ends with its flags and has no ` superseded by` suffix

#### Scenario: Replacement on a current concept ignored
- **WHEN** a matching concept with `status: stable` has `superseded_by: /decisions/new-checkout.md`, which exists
- **THEN** its line has no ` superseded by` suffix

#### Scenario: No hits
- **WHEN** nothing matches
- **THEN** the output is `no matches` and the exit code is 0

### Requirement: JSON output
With `--json`, the command SHALL print one object `{"query": <string>, "results": [{"path", "title", "description", "type", "score", "flags", "superseded_by"}], "context": [{"path", "title", "description", "type", "flags", "superseded_by"}]}` with paths relative to the repository root, `description` as `null` when absent, `flags` as a list, `superseded_by` as the replacement's repository-relative path under the same condition as in the human output and `null` otherwise, and `context` holding the vision and open commitments block.

#### Scenario: Machine-readable hits
- **WHEN** a user runs `specfold lookup token --json` and one concept matches
- **THEN** stdout parses as JSON with one result carrying `path`, `score` and `flags`, and a `context` list

#### Scenario: Replacement in JSON
- **WHEN** a deprecated matching concept has `superseded_by: /decisions/new-checkout.md`, which exists
- **THEN** its result has `"superseded_by": "knowledge/decisions/new-checkout.md"`, and results without a replacement have `"superseded_by": null`
