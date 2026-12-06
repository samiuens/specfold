# Spec Delta

## ADDED Requirements

### Requirement: Migration status layout
`migrate status` SHALL pad the step names to the longest one plus two spaces before a step's timestamp.

#### Scenario: Gap after the longest step name
- **WHEN** `start` and `inventory` ran and `specfold migrate status` runs
- **THEN** the `inventory` line has two spaces between `inventory` and its timestamp, and every timestamp starts in the same column
