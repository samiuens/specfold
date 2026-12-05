# Spec Delta

## ADDED Requirements

### Requirement: Claude hooks follow the session's folder
`specfold hook claude-session-start`, `claude-post-tool-use`, `claude-stop` and `claude-no-push` SHALL read the hook event JSON from stdin before they load the settings, and SHALL use as the repository root the closest folder at or above the event's `cwd` that holds `specfold.yaml`. When the event is unreadable, has no `cwd`, or no such folder exists, they SHALL use the folder holding `specfold.yaml` found from the current folder, as today.

#### Scenario: PostToolUse in an entered worktree
- **WHEN** the hook runs in the main checkout with an event whose `cwd` is the linked worktree `.claude/worktrees/add-export/` and that names a `Write` of `knowledge/decisions/x.md`, which lacks `type` only in that worktree
- **THEN** the validate error for the worktree's file goes to stderr and the command exits with 2

#### Scenario: Stop in an entered worktree
- **WHEN** Claude tries to stop, the hook runs in the main checkout, the event's `cwd` is the linked worktree `.claude/worktrees/add-export/`, and only that worktree's branch touches a change with an unconfirmed brief
- **THEN** the G13 finding goes to stderr and the command exits with 2

#### Scenario: No cwd falls back
- **WHEN** the hook runs in the main checkout with an event without `cwd` that names a `Write` of `knowledge/decisions/x.md`, which lacks `type` in the main checkout
- **THEN** the validate error for the main checkout's file goes to stderr and the command exits with 2
