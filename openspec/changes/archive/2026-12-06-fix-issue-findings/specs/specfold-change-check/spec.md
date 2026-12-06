# Spec Delta

## ADDED Requirements

### Requirement: Ready marker format
`--mark` SHALL write `x-ready` as a one-line flow map with `by` and `at` in double quotes, so YAML 1.1 parsers such as the one behind the `check-yaml` pre-commit hook accept it. Reading `x-ready` SHALL accept quoted and plain values.

#### Scenario: Marker readable by YAML 1.1 parsers
- **WHEN** `--ready --mark --by human:alice` marks a ready change
- **THEN** `.openspec.yaml` has the line `x-ready: { by: "human:alice", at: "<timestamp>" }` with both values in double quotes
