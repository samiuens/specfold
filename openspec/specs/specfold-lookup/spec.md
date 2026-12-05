# specfold-lookup Specification

## Purpose
Finds concepts in a knowledge bundle by searching frontmatter only, ranks them deterministically and shows each hit's trust tier in one line.

## Requirements

### Requirement: Command line
The CLI SHALL provide `specfold lookup <query...> [--type <type>] [--limit <n>] [--bundle <dir>] [--json]`. The bundle root SHALL default to `knowledge/` under the repository root and be overridable with `--bundle`. An empty query or a `--limit` that is not a positive integer SHALL be a usage error with exit code 2.

#### Scenario: Missing query
- **WHEN** a user runs `specfold lookup` without words
- **THEN** the command prints a usage error and exits with 2

#### Scenario: Invalid limit
- **WHEN** a user runs `specfold lookup checkout --limit 0`
- **THEN** the command prints a usage error and exits with 2

### Requirement: Frontmatter matching
A concept SHALL match when every query word, compared case-insensitively, is a prefix of a word in its `title`, `tags`, `description` or `type`, where words are split on characters that are not letters or digits. Concept bodies, `index.md`, `log.md` and concepts without parseable frontmatter SHALL NOT be searched.

#### Scenario: All words must match
- **WHEN** one concept's title is "Guest checkout" and another's is "Guest accounts", and a user looks up `guest check`
- **THEN** only "Guest checkout" is returned

#### Scenario: Prefix match
- **WHEN** a concept's description contains "verified" and a user looks up `verif`
- **THEN** the concept is returned

#### Scenario: Body ignored
- **WHEN** a word appears only in a concept's body
- **THEN** looking up that word does not return the concept

### Requirement: Ranking
Each match SHALL score, per query word, the highest weight of the fields it matched: title 3, tags 2, description 1, type 1. Results SHALL be ordered by total score descending, then by path, and cut to `--limit` (default 10).

#### Scenario: Title beats description
- **WHEN** concept A has "token" in its title and concept B only in its description, and a user looks up `token`
- **THEN** A is listed before B

#### Scenario: Ties by path
- **WHEN** two concepts score the same
- **THEN** the one with the lexically smaller path comes first

#### Scenario: Limit applied
- **WHEN** 12 concepts match and no limit is given
- **THEN** 10 results are printed

### Requirement: Type filter
With `--type <type>`, only concepts whose `type` equals the given value, compared case-insensitively, SHALL be returned.

#### Scenario: Only decisions
- **WHEN** a user looks up `checkout --type decision`
- **THEN** only concepts with `type: Decision` are returned

### Requirement: Trust flags
Each result SHALL carry the flags that apply, in this order: `deprecated` when `status` is `deprecated`, `stale` when `stale_after` is before the current time or cannot be parsed, `drift` when the concept is possibly stale by the rules of `specfold drift`, `unverified` when there is no current `human:` verification event. A date-only `stale_after` SHALL mean the start of that day in UTC; a null or empty one SHALL count as absent. Outside a git repository, the `drift` flag SHALL be left out.

#### Scenario: Stale and unverified
- **WHEN** a matching concept has `stale_after: 2020-01-01T00:00:00Z` and no `verified`
- **THEN** its result carries the flags `stale` and `unverified`

#### Scenario: Code changed after verification
- **WHEN** a matching, verified concept's dependent file was committed after its baseline
- **THEN** its result carries the flag `drift`

#### Scenario: Unparseable stale_after
- **WHEN** a matching concept has `stale_after: next spring`
- **THEN** its result carries the flag `stale`

#### Scenario: Date-only stale_after
- **WHEN** a matching concept has `stale_after: 2020-01-01`
- **THEN** its result carries the flag `stale`

### Requirement: Current verification event
A `verified` entry SHALL be a current event when it has `by` and a parseable `at`, and that `at` is at or after `generated.at`; a missing or unparseable `generated.at` SHALL make every such entry current. Only a current event whose `by` is a `human:` actor SHALL clear the `unverified` flag.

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
With `--json`, the command SHALL print one object `{"query": <string>, "results": [{"path", "title", "description", "type", "score", "flags", "superseded_by"}], "context": [<the same keys without "score">]}` with repository-relative paths, `description` and `superseded_by` as `null` when absent, `flags` as a list, and `context` holding the vision and open commitments block. `superseded_by` SHALL be set under the same condition as in the human output.

#### Scenario: Machine-readable hits
- **WHEN** a user runs `specfold lookup token --json` and one concept matches
- **THEN** stdout parses as JSON with one result carrying `path`, `score` and `flags`, and a `context` list

#### Scenario: Replacement in JSON
- **WHEN** a deprecated matching concept has `superseded_by: /decisions/new-checkout.md`, which exists
- **THEN** its result has `"superseded_by": "knowledge/decisions/new-checkout.md"`, and results without a replacement have `"superseded_by": null`

### Requirement: Vision and commitments
After the results, the command SHALL list every `Vision` concept and every `Deferred Commitment` with `state: open` whose frontmatter matches at least one query word, leaving out concepts already among the results and ignoring `--type` and `--limit`. Without `--json`, the block SHALL start with the line `vision and open commitments:` followed by one line per concept in the result format; it SHALL be left out when empty.

#### Scenario: Vision always shown
- **WHEN** a user looks up `checkout` and the bundle has one `Vision` concept that does not mention checkout
- **THEN** the output ends with the `vision and open commitments:` block listing that vision

#### Scenario: Matching commitment
- **WHEN** an open commitment titled "Keep checkout EU-hostable" exists and the query is `checkout`
- **THEN** the commitment appears either among the results or in the block, but not in both
