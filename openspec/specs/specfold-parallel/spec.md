# specfold-parallel Specification

## Purpose
Defines `specfold parallel`, which keeps each person's limit on concurrently running subagents in files git ignores.

## Requirements

### Requirement: Parallel command
The CLI SHALL provide `specfold parallel set [<n>] [--changes <n>] | show [--json]`, run inside a repository with `specfold.yaml`. `set` SHALL take `<n>`, `--changes <n>` or both, and accept only positive whole numbers. The command SHALL exit with 0 on success and 2 on usage or environment errors.

#### Scenario: Not a number
- **WHEN** `specfold parallel set many` runs
- **THEN** the command exits with 2 and changes no file

#### Scenario: Set without a value
- **WHEN** `specfold parallel set` runs without `<n>` and without `--changes`
- **THEN** the command exits with 2 and changes no file

#### Scenario: Change limit not a number
- **WHEN** `specfold parallel set --changes 0` runs
- **THEN** the command exits with 2 and changes no file

#### Scenario: Both limits set
- **WHEN** neither `.specfold/local.yaml` nor `.claude/settings.local.json` exists and `specfold parallel set 6 --changes 2` runs
- **THEN** `.specfold/local.yaml` holds `max_subagents: 6` and `max_changes: 2` under `parallel`, `.claude/settings.local.json` holds `"CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "6"` under `env`, and the command exits with 0

### Requirement: Personal limit
`parallel set <n>` SHALL write `n` to `env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` in `.claude/settings.local.json` and to `parallel.max_subagents` in `.specfold/local.yaml`, creating either file when missing and keeping every other key.

#### Scenario: Existing local settings
- **WHEN** `.claude/settings.local.json` holds a `permissions` block and `specfold parallel set 2` runs
- **THEN** the file keeps its `permissions` block and holds `"CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "2"` under `env`, and `.specfold/local.yaml` holds `max_subagents: 2` under `parallel`

### Requirement: Show the limit
`parallel show` SHALL print the effective subagent limit and its source, in this order of precedence: the `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` environment variable, `.claude/settings.local.json`, `.specfold/local.yaml`; with none set, it SHALL say the tool's own default applies. It SHALL also print the change limit as `change limit: <n> (from <source>)`, or `change limit: 1 (default)`, the spawn depth, the slots and the load.

#### Scenario: From local settings
- **WHEN** only `.claude/settings.local.json` sets the limit to 2 and `.specfold/local.yaml` sets `parallel.max_changes: 3`
- **THEN** `parallel show` prints 2 and names `.claude/settings.local.json`, and prints the line `change limit: 3 (from .specfold/local.yaml)`

### Requirement: Local settings keep long lines
When `specfold parallel set` writes `.specfold/local.yaml`, it SHALL keep the file's other values on the lines they had, without folding long lines.

#### Scenario: Long value kept
- **WHEN** `.specfold/local.yaml` holds a 100-character string value and `parallel set 4` runs
- **THEN** that value is still on one line

### Requirement: Personal change limit
`parallel set --changes <n>` SHALL write `n` to `parallel.max_changes` in `.specfold/local.yaml`, creating the file when missing, keeping every other key, and leaving `.claude/settings.local.json` unchanged. Without `parallel.max_changes`, or with a value that is not a positive whole number, the change limit SHALL be 1.

#### Scenario: Change limit written
- **WHEN** `.specfold/local.yaml` holds `parallel.max_subagents: 6` and `specfold parallel set --changes 2` runs
- **THEN** the file holds `max_changes: 2` and `max_subagents: 6` under `parallel`, and `.claude/settings.local.json` is unchanged

#### Scenario: Default change limit
- **WHEN** `.specfold/local.yaml` does not exist and `specfold parallel show --json` runs
- **THEN** the output's `maxChanges` has `value` 1 and `source` `default`

#### Scenario: Invalid change limit falls back to 1
- **WHEN** `.specfold/local.yaml` holds `parallel.max_changes: many` and `specfold parallel show --json` runs
- **THEN** the output's `maxChanges` has `value` 1 and `source` `default`, and the command exits with 0

### Requirement: Spawn depth shown
`parallel show` SHALL print the spawn depth and its source, in this order of precedence: the `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` environment variable, `env` in `.claude/settings.local.json`, `env` in `.claude/settings.json`; with none set, it SHALL name Claude Code's default of 3. The line SHALL read `spawn depth: <n> (from <source>)`, or `spawn depth: 3 (Claude Code default)`.

#### Scenario: Depth from project settings
- **WHEN** only `.claude/settings.json` sets `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` to `"2"`
- **THEN** `parallel show` prints the line `spawn depth: 2 (from .claude/settings.json)`

### Requirement: Slots and load
`parallel show` SHALL print the slots, `min(max_changes, floor(limit / 2))`, the implementers per change runner, `floor((limit - slots) / slots)`, and the load, slots times implementers per runner, as the most implementers running at once; `limit` is the subagent limit, 20 when the tool's default applies. With 0 slots, it SHALL print 0 implementers per runner and say that change runners need a subagent limit of at least 2.

#### Scenario: Three slots
- **WHEN** the subagent limit is 20 and `parallel.max_changes` is 3
- **THEN** `parallel show` prints the lines `slots: 3, 5 implementers per change runner` and `load: 15 implementers at once`

#### Scenario: Slots capped by the limit
- **WHEN** the subagent limit is 4 and `parallel.max_changes` is 5
- **THEN** `parallel show` prints 2 slots and 1 implementer per change runner

#### Scenario: Limit too low for change runners
- **WHEN** the subagent limit is 1
- **THEN** `parallel show` prints the line `slots: 0, 0 implementers per change runner (change runners need a subagent limit of at least 2)`

### Requirement: Show JSON
With `--json`, `parallel show` SHALL print `{"ok": true, "value", "source", "maxChanges": {"value", "source"}, "spawnDepth": {"value", "source"}, "slots", "implementersPerRunner", "load"}`, with `value` and `source` of the subagent limit as before and `value` null when the tool's default applies.

#### Scenario: Show as JSON
- **WHEN** only `.claude/settings.local.json` sets the limit to 8, `.specfold/local.yaml` sets `parallel.max_changes: 2`, and no spawn depth is set
- **THEN** the output holds `"value": 8`, `"maxChanges": {"value": 2, "source": ".specfold/local.yaml"}`, `"spawnDepth": {"value": 3, "source": "Claude Code default"}`, `"slots": 2`, `"implementersPerRunner": 3` and `"load": 6`
