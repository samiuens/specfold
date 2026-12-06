# Spec Delta

## MODIFIED Requirements

### Requirement: Ready marker
With `--ready --mark`, when no finding is an error, the command SHALL write `x-ready` with `by` (the `--by` actor, else the agent actor from `SPECFOLD_MODEL`, else `process:specfold-change`) and `at` (now, ISO 8601 with offset) into the change's `.openspec.yaml`, keeping its other keys, as a one-line flow map with both values in double quotes, so YAML 1.1 parsers accept it. A missing `x-base` SHALL be computed first as the merge base of HEAD with `origin/HEAD`, else `origin/main`, written, and checked by R4. With an error, it SHALL write nothing.

#### Scenario: Marking a ready change
- **WHEN** a change passes every criterion except a missing `x-base` and `--ready --mark --by human:alice` runs in a clone with `origin/main`
- **THEN** `.openspec.yaml` gains `x-base` with the merge base, and `x-ready` with `by: human:alice` and an `at` timestamp, and the command exits with 0

#### Scenario: Marking a change that is not ready
- **WHEN** a change fails `R2` and `--ready --mark` runs
- **THEN** `.openspec.yaml` is unchanged and the command exits with 1

#### Scenario: Marker readable by YAML 1.1 parsers
- **WHEN** `--ready --mark --by human:alice` marks a ready change
- **THEN** `.openspec.yaml` has the line `x-ready: { by: "human:alice", at: "<timestamp>" }` with both values in double quotes
