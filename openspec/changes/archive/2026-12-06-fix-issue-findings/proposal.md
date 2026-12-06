# Proposal

## Why

Two GitHub issues report three bugs. `sf-apply` runs `assumptions list <change> --markdown` after it archives the change, but by then the change folder has moved and the command fails (#120). `change check --ready --mark` writes `x-ready` as an unquoted flow map: valid YAML 1.2, but PyYAML's `check-yaml` pre-commit hook rejects it, so the commit of every change marked ready fails (#120). `migrate status` prints `inventory` with no space before its timestamp (#107).

## What Changes

- **questions:** `assumptions list <change>` and `questions list <change>` read an archived change when no active one exists: the single `openspec/changes/archive/<date>-<change>/` folder. Writing commands (`assumptions add`, `questions add`, `questions answer`) still refuse a change that is not active.
- **change-check:** `--mark` writes `x-ready` as a one-line flow map with `by` and `at` double-quoted.
- **migrate:** `migrate status` pads the step column to the longest step name plus two spaces.

## Capabilities

### New Capabilities

### Modified Capabilities
- `specfold-questions`: the list commands read an archived change.
- `specfold-change-check`: the ready marker's values are quoted.
- `specfold-migrate`: status output keeps a gap after every step name.

## Impact

- Code: `tools/specfold/src/tasks/command.ts`, `questions/assumptions-command.ts`, `questions/questions-command.ts`, `questions/files.ts` (or where the log files are read), `change/ready.ts`, `migrate/command.ts`, plus tests. The bundle `scripts/specfold.mjs` is rebuilt.
- No breaking change: existing unquoted markers still parse, and active changes resolve as before.
