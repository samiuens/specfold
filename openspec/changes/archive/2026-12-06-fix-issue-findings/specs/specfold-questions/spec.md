# Spec Delta

## ADDED Requirements

### Requirement: List commands read an archived change
`specfold assumptions list <change>` and `specfold questions list <change>` SHALL read the change's log files from `openspec/changes/<change>/` when that folder exists, else from the one folder `openspec/changes/archive/<YYYY-MM-DD>-<change>/`, and SHALL name the change `<change>` in their output. When several archive folders match, they SHALL exit with 2 and name them. `assumptions add`, `questions add` and `questions answer` SHALL keep refusing a change without an active folder with exit 2.

#### Scenario: Assumptions after the archive
- **WHEN** change `my-change` was archived to `openspec/changes/archive/2026-12-02-my-change/` with assumption `A1`, and `specfold assumptions list my-change --markdown` runs
- **THEN** the output starts with `## Assumptions`, has one list item naming `A1`, and the command exits with 0

#### Scenario: Questions of an archived change
- **WHEN** change `my-change` was archived with an open question `Q1`, and `specfold questions list my-change --json` runs
- **THEN** stdout parses as JSON with one entry in `questions`, whose `change` is `my-change` and `id` is `Q1`

#### Scenario: No writing into the archive
- **WHEN** change `my-change` exists only in the archive and `specfold assumptions add my-change` runs with every option
- **THEN** the command exits with 2, names the unknown change, and writes nothing

#### Scenario: Archived twice
- **WHEN** both `openspec/changes/archive/2026-12-01-my-change/` and `2026-12-02-my-change/` exist, no active `my-change` exists, and `specfold assumptions list my-change` runs
- **THEN** the command exits with 2 and names both folders
