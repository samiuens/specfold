## MODIFIED Requirements

### Requirement: G9 touched concept not stale
The gate SHALL report rule `G9` for every changed concept whose `stale_after` has passed, blocking unless `gate.block_on_stale_touched` is false, then warning. A date-only `stale_after` SHALL mean the start of that day in UTC.

#### Scenario: Edited stale reference
- **WHEN** a branch edits a Reference with `stale_after: 2020-01-01T00:00:00Z`
- **THEN** a blocking `G9` finding names it

#### Scenario: Edited reference with a passed date-only value
- **WHEN** a branch edits a Reference with `stale_after: 2020-01-01`
- **THEN** a blocking `G9` finding names it
