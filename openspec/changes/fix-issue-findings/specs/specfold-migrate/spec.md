# Spec Delta

## MODIFIED Requirements

### Requirement: Migration state
The migrate commands SHALL record finished steps in `.specfold/migration/state.json` with the default branch and the base commit: `start`, `inventory` and `install` by themselves, and `plan`, `convert`, `seed` and `report` through `migrate mark <step>`. `migrate start` SHALL also write `.specfold/migration/.gitignore` ignoring `state.json`, so the state is never committed. `migrate status` SHALL print each step as done or open and the next open step, with the step names padded to the longest one plus two spaces before a step's timestamp.

#### Scenario: Resumed migration
- **WHEN** `start`, `inventory` and `mark plan` ran and `specfold migrate status` runs
- **THEN** it lists `start`, `inventory` and `plan` as done and names `install` as the next step

#### Scenario: State not committed
- **WHEN** `migrate start` ran and the user runs `git add .specfold/migration`
- **THEN** `.specfold/migration/.gitignore` is staged and `state.json` is not

#### Scenario: Gap after the longest step name
- **WHEN** `start` and `inventory` ran and `specfold migrate status` runs
- **THEN** the `inventory` line has two spaces between `inventory` and its timestamp, and every timestamp starts in the same column
