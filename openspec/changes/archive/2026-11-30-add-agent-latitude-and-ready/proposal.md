# Proposal

## Why

The workflow assumes a person is present for every change: the interview runs just in time, and on any ambiguity during implementation the agent stops and asks ([rather ask than assume](/decisions/rather-ask-than-assume.md)). Planning ahead is not possible and runs stall. Unattended runs need two things first: a frame, set by the user beforehand, of what agents may decide alone, and a checkable state that says a change is planned well enough to implement without the user. This change adds both; acting on the frame (assumption log, parking, question inbox) follows in `add-park-and-question-inbox`. It builds on [specfold change check](/capabilities/specfold-change-check.md), [specfold tasks](/capabilities/specfold-tasks.md), [specfold gate](/capabilities/specfold-gate.md) and [specfold parallel](/capabilities/specfold-parallel.md) (the personal `.specfold/local.yaml`). No rejected decision covers this idea.

## What Changes

- New `autonomy:` block in `specfold.yaml`: `level` (`off`, `strict`, `balanced`, `broad`; default `off`), `decide`, `park` and `max_assumptions`, with fixed category ids and a hard floor (`scope`, `foreign-files`, `security`, `secrets`, `permissions`) that can never be delegated. The settings loader rejects unknown levels and ids, a category in both lists and a floor category in `decide`, so `doctor` D2 reports them too.
- A personal `autonomy:` block in `.specfold/local.yaml` that may only tighten the frame.
- An optional `## Agent latitude` section in the brief template; `specfold change check` validates it as rule B5.
- New command `specfold autonomy show [<change>]` and `specfold autonomy set <level>`.
- The ready state: `specfold change check <change> --ready [--mark]` with rules R1-R5, the new `.openspec.yaml` keys `x-depends-on`, `x-base` and `x-ready`.
- `specfold status` shows a state per change (`planning`, `ready`, `in-progress`, `done`) and lists ready changes with `--ready`, dependencies first.
- Gate rule G20 warns when a touched change marked ready fails the ready check; B5 errors are `G13` warnings.
- `template/specfold.yaml` ships `autonomy: level: off`; `sf-interview`, `sf-plan` and the `planner` role ask once per change about deviating from the frame and show the effective frame in the plan.

## Capabilities

### New Capabilities
- `specfold-autonomy`: the `autonomy` setting, its personal override, the brief's latitude section, how the effective frame resolves, and the `specfold autonomy` command.

### Modified Capabilities
- `specfold-change-check`: rule B5 and the `--ready` and `--mark` options with rules R1-R5.
- `specfold-tasks`: change states and `--ready` in `specfold status`.
- `specfold-gate`: rule G20, and B5 errors reported by G13 as warnings.
- `specfold-schema`: the optional `Agent latitude` section in the brief template.
- `specfold-doctor`: D2 names autonomy setting errors.

## Impact

- Code: new `tools/specfold/src/autonomy/` (frame, local override, brief section, command); `repo.ts` (config), `change/brief.ts`, `change/command.ts`, new `change/ready.ts`, `tasks/progress-command.ts`, `gate/rules.ts`; the bundles are rebuilt and `docs/commands.md` regenerated.
- Template: `template/specfold.yaml`, `template/openspec/schemas/specfold/` (brief template and instruction), `sf-interview` and `sf-plan` skills and the `planner` agent, mirrored in the kit copies; the template manifest is refreshed.
- Kit repo: `openspec/schemas/specfold/`, `specfold.yaml` gains no block (the default `off` applies).
- No dependency changes. Repositories without `autonomy:` behave as today; the gate gains warnings only.
