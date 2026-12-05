# Spec Delta

## MODIFIED Requirements

### Requirement: T7 known agent role
The command SHALL report a warning with rule `T7` when `agent` names a role that has no definition in `.claude/agents/` and is neither `implementer` nor the reserved value `main-session`.

#### Scenario: Unknown role
- **WHEN** a group sets `agent: designer` and no such role is defined
- **THEN** a `T7` warning is reported

#### Scenario: Main-session group accepted
- **WHEN** a group sets `agent: main-session`, `.claude/agents/main-session.md` does not exist, and `specfold tasks check` runs
- **THEN** no `T7` warning is reported for that group

## ADDED Requirements

### Requirement: Change branch in a packet
`specfold tasks packet` SHALL name as base the branch checked out where it runs, or HEAD's commit id when HEAD is detached, as `base` in JSON. Its rules SHALL tell the implementer, before the first task, to check that its HEAD contains the base, to reset a worktree without commits of its own to the base, and otherwise to stop without changing files. Outside a git repository it SHALL name no base.

#### Scenario: Packet names the change branch
- **WHEN** `specfold tasks packet add-guest-checkout 2` runs on branch `feat/add-guest-checkout`
- **THEN** the output names `feat/add-guest-checkout` as base, and its rules say to check that HEAD contains `feat/add-guest-checkout` and to reset a fresh worktree to it before the first task

#### Scenario: Base in packet JSON
- **WHEN** `specfold tasks packet add-guest-checkout 2 --json` runs on branch `feat/add-guest-checkout`
- **THEN** the output holds `"base": "feat/add-guest-checkout"`

#### Scenario: Detached HEAD
- **WHEN** `specfold tasks packet add-guest-checkout 2` runs with HEAD detached at commit `abc1234`
- **THEN** the output names HEAD's full commit id as base

#### Scenario: Outside git names no base
- **WHEN** `specfold tasks packet add-guest-checkout 2 --json` runs in a folder with `specfold.yaml` that is not in a git repository
- **THEN** the output holds `"base": null`, and the text output has no `## Base` section and no base-check rule

### Requirement: Main-session groups
`agent: main-session` SHALL be a reserved group value: the orchestrator works such a group itself, in the main session with the user. `tasks packet` for such a group SHALL say so and that no subagent takes it.

#### Scenario: Packet for a main-session group
- **WHEN** group 8 sets `agent: main-session` and `specfold tasks packet add-guest-checkout 8` runs
- **THEN** the output says that the orchestrator runs group 8 in the main session with the user and that no subagent takes it
