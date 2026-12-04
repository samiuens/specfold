## MODIFIED Requirements

### Requirement: A1 stale concept
The command SHALL report rule `A1` for every concept whose `stale_after` is before the current time. A date-only `stale_after` SHALL mean the start of that day in UTC. A null, empty or unparseable `stale_after` SHALL NOT produce an `A1` finding; `specfold validate` reports an unparseable one as `P5`.

#### Scenario: Expired reference
- **WHEN** a Reference has `stale_after: 2020-01-01T00:00:00Z`
- **THEN** an `A1` finding names it

#### Scenario: Expired date-only value
- **WHEN** a Reference has `stale_after: 2020-01-01`
- **THEN** an `A1` finding names it

#### Scenario: Empty or unparseable value
- **WHEN** one Reference has `stale_after:` with no value and another has `stale_after: next spring`
- **THEN** no `A1` finding is reported for either

### Requirement: A2 long unverified
The command SHALL report rule `A2` for every concept without a current `human:` verification event whose `generated.at` is more than `audit.unverified_after_days` days before the current time, defaulting to 30. A `verified` entry SHALL be a current event when it has `by` and a parseable `at`, and that `at` is at or after `generated.at`.

#### Scenario: Old draft
- **WHEN** a concept has no `verified` and `generated.at: 2020-01-01T00:00:00Z`
- **THEN** an `A2` finding names it

#### Scenario: Fresh draft
- **WHEN** a concept has no `verified` and was generated yesterday
- **THEN** no `A2` finding is reported for it

#### Scenario: Verification older than the last edit
- **WHEN** a concept has `generated.at: 2020-06-01T00:00:00Z` and its only `verified` entry has `at: 2020-01-01T00:00:00Z`
- **THEN** an `A2` finding names it

#### Scenario: Current verification
- **WHEN** a concept has `generated.at: 2020-01-01T00:00:00Z` and a `verified` entry with `by: human:ada` and `at: 2020-02-01T00:00:00Z`
- **THEN** no `A2` finding is reported for it

#### Scenario: Only a non-human verification
- **WHEN** a concept has `generated.at: 2020-01-01T00:00:00Z` and its only `verified` entry has `by: process:ci` and `at: 2020-02-01T00:00:00Z`
- **THEN** an `A2` finding names it
