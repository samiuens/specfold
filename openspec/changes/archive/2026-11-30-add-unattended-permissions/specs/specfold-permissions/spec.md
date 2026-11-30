## MODIFIED Requirements

### Requirement: Actions and levels
The `permissions` key in `specfold.yaml` SHALL map action names to a level of `allow`, `ask` or `deny`. The actions SHALL be `push`, `force-push`, `delete-remote-branch`, `push-tags`, `open-pr`, `merge-pr` and `close-pr`. An action that is not set SHALL count as `ask`, and a missing `permissions` key SHALL mean `ask` for every action. The key `unattended` SHALL hold the unattended profile and never count as an action.

#### Scenario: No permissions key
- **WHEN** `specfold.yaml` has no `permissions` key and the sync runs
- **THEN** the rules of all seven actions are in `permissions.ask`

#### Scenario: Unknown action
- **WHEN** `permissions` sets `publish-release: ask`
- **THEN** the sync names the unknown action, writes nothing and exits with 1

#### Scenario: Unknown level
- **WHEN** `permissions` sets `push: sometimes`
- **THEN** the sync names the action and the allowed levels, writes nothing and exits with 1

#### Scenario: Unattended key is no action
- **WHEN** `permissions` sets `push: ask` and `unattended: { push: deny }`, and the sync runs
- **THEN** no problem names `unattended`, the `push` rules are in `permissions.ask` of `.claude/settings.json`, and the command exits with 0

## ADDED Requirements

### Requirement: Unattended profile
`permissions.unattended` in `specfold.yaml` SHALL map the same actions to the same levels as `permissions`, for runs without a user. Without the block, or when it is empty, every action SHALL be `deny`. Within the block, an action that is not set SHALL be `deny`.

#### Scenario: No unattended block
- **WHEN** `permissions` has no `unattended` key, `agents.targets` includes `.claude/skills`, and the sync runs
- **THEN** `permissions.deny` of `.claude/settings.unattended.json` holds the rules of all seven actions

#### Scenario: Action not set in the block
- **WHEN** `permissions` sets `push: allow` and `open-pr: allow`, `permissions.unattended` sets only `push: allow`, and the sync runs
- **THEN** `.claude/settings.unattended.json` holds the `push` rules in `permissions.allow` and the `open-pr` rules in `permissions.deny`

### Requirement: Unattended profile only tightens
Each action's level in `permissions.unattended` SHALL be at least as strict as its level under `permissions`, where `deny` is stricter than `ask` and `ask` stricter than `allow`. Within the block, `force-push`, `delete-remote-branch` and `push-tags` SHALL be at least as strict as `push`.

#### Scenario: Looser unattended level
- **WHEN** `permissions` sets `push: ask` and `permissions.unattended` sets `push: allow`
- **THEN** `specfold permissions sync` exits with 2 naming `permissions.unattended.push`, `allow` and `ask`, and writes nothing

#### Scenario: Looser sub-action in the block
- **WHEN** `permissions` sets `push: allow` and `force-push: allow`, and `permissions.unattended` sets `push: deny` and `force-push: allow`
- **THEN** `specfold permissions sync` exits with 2 naming `permissions.unattended.force-push` and `push`

#### Scenario: Tighter unattended level
- **WHEN** `permissions` sets `push: allow` and `permissions.unattended` sets `push: ask`, and the sync runs
- **THEN** the command exits with 0, with the `push` rules in `permissions.allow` of `.claude/settings.json` and in `permissions.deny` of `.claude/settings.unattended.json`

### Requirement: Unattended setting errors
A `permissions.unattended` value that is not a mapping, an unknown action or level in it, or a level that breaks the tightening rule SHALL be a settings error: every command that loads the settings SHALL exit with 2 naming the key, and the sync SHALL write nothing.

#### Scenario: Unknown unattended action
- **WHEN** `permissions.unattended` sets `publish-release: deny` and `specfold permissions sync` runs
- **THEN** the command exits with 2 naming `permissions.unattended.publish-release`, and no settings file is written

#### Scenario: Unattended block that is not a mapping
- **WHEN** `specfold.yaml` sets `permissions.unattended: deny` and `specfold status` runs
- **THEN** the command exits with 2 naming `permissions.unattended`

### Requirement: Unattended rules file
When `agents.targets` includes `.claude/skills`, the sync SHALL also render the unattended profile into `.claude/settings.unattended.json`: the patterns of each `allow` action into `permissions.allow`, of each `ask` or `deny` action into `permissions.deny`, each removed from the other two lists. Otherwise it SHALL write no such file. It SHALL write nothing for the profile under `.omp/`.

#### Scenario: Ask rendered as deny
- **WHEN** `permissions.unattended` sets `open-pr: ask` and the sync runs
- **THEN** `permissions.deny` of `.claude/settings.unattended.json` holds `Bash(gh pr create *)`, and its `permissions.ask` does not

#### Scenario: omp only without unattended rules
- **WHEN** `agents.targets` is `[]`, `tools` is `[agents, omp]`, `permissions` sets `push: ask` and `permissions.unattended` sets `push: deny`
- **THEN** the sync creates no `.claude/` folder, and the `bash.patterns` entry matching `git push origin main` in `.omp/config.yml` has `approval: prompt`

### Requirement: Unattended rules file kept
The patterns the sync generates SHALL count as its own in `.claude/settings.unattended.json` too. The sync SHALL never change, reorder or remove another rule or key there, and SHALL create a missing file. A file that is not a valid JSON object SHALL stop the sync with an environment error (exit 2) naming the file, and neither settings file SHALL change.

#### Scenario: Team rule kept in the unattended file
- **WHEN** `permissions.deny` of `.claude/settings.unattended.json` holds `Bash(rm -rf:*)` and the sync runs
- **THEN** `Bash(rm -rf:*)` is still first in that list, and every other key of the file is unchanged

#### Scenario: Broken unattended file
- **WHEN** `.claude/settings.unattended.json` is not valid JSON and `.claude/settings.json` is out of date
- **THEN** the sync exits with 2, names `.claude/settings.unattended.json`, and neither file changes

### Requirement: Unattended check and output
`--check` SHALL cover `.claude/settings.unattended.json`. Without `--json`, each of its changes SHALL be reported with the file name before the pattern. With `--json`, the output SHALL add `"unattended_target"` (`.claude/settings.unattended.json` or `null`) and report each change of that file in `changes` with `"target": ".claude/settings.unattended.json"`.

#### Scenario: Unattended rules out of date
- **WHEN** `.claude/settings.json` follows the setting and `.claude/settings.unattended.json` does not exist
- **THEN** `specfold permissions sync --check` reports the missing rules, creates no file and exits with 1

#### Scenario: Unattended changes in JSON
- **WHEN** `permissions` has no `unattended` key and `specfold permissions sync --json` creates `.claude/settings.unattended.json`
- **THEN** stdout parses as JSON with `"unattended_target": ".claude/settings.unattended.json"` and a change `{"pattern": "Bash(git push *)", "from": "none", "to": "deny", "target": ".claude/settings.unattended.json"}`

### Requirement: Permissions show command
The CLI SHALL provide `specfold permissions show [--unattended] [--json]`, which writes nothing and prints each action, in the order of the action table, with its level and source: `specfold.yaml` when set there, else `default`; with `--unattended` the unattended levels, with source `missing-block` when there is no block. It SHALL exit with 0, 1 when `permissions` is invalid, and 2 on usage errors.

#### Scenario: Attended levels
- **WHEN** `permissions` sets only `push: allow` and `specfold permissions show` runs
- **THEN** the output holds the lines `push: allow (specfold.yaml)` and `open-pr: ask (default)`, and the command exits with 0

#### Scenario: Unattended without a block
- **WHEN** `permissions` has no `unattended` key and `specfold permissions show --unattended` runs
- **THEN** every one of the seven lines shows level `deny` and source `missing-block`

#### Scenario: Unattended action not set
- **WHEN** `permissions` sets `push: allow`, `permissions.unattended` sets only `push: allow`, and `specfold permissions show --unattended` runs
- **THEN** the output holds the lines `push: allow (specfold.yaml)` and `open-pr: deny (default)`

#### Scenario: Show with an invalid setting
- **WHEN** `permissions` sets `push: sometimes` and `specfold permissions show` runs
- **THEN** the command names `push` and the allowed levels and exits with 1

#### Scenario: Unattended flag on sync
- **WHEN** `specfold permissions sync --unattended` runs
- **THEN** the command prints a usage error and exits with 2

### Requirement: Permissions show output
Without `--json`, `permissions show` SHALL print one line `<action>: <level> (<source>)` per action and one line per problem. With `--json`, it SHALL print `{"ok", "unattended", "actions": [{"action", "level", "source"}], "problems": [{"action", "message"}]}`, with `actions` empty when `permissions` is invalid.

#### Scenario: Show as JSON
- **WHEN** `permissions` has no `unattended` key and `specfold permissions show --unattended --json` runs
- **THEN** stdout parses as JSON with `"ok": true`, `"unattended": true`, `"problems": []` and seven actions, the first `{"action": "push", "level": "deny", "source": "missing-block"}`
