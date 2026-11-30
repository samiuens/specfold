# specfold-permissions Specification

## Purpose
Defines the `permissions` setting in `specfold.yaml`, which says for each outward-facing action whether an agent may take it on its own, and `specfold permissions sync`, which renders it into Claude Code's permission rules.

## Requirements

### Requirement: Permissions sync command
The CLI SHALL provide `specfold permissions sync [--check] [--json]`, run inside a repository with `specfold.yaml`. It SHALL exit with 0 when the rules are in place or were made so, 1 when `--check` finds anything to change or the `permissions` setting is invalid, and 2 on usage or environment errors.

#### Scenario: Rules written
- **WHEN** `permissions` sets `push: ask`, `.claude/skills` is a target, and `.claude/settings.json` has no `permissions.ask` list
- **THEN** after `specfold permissions sync` the file's `permissions.ask` holds the rules for `push`, and the command exits with 0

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

### Requirement: Push sub-actions
`force-push`, `delete-remote-branch` and `push-tags` SHALL be at least as strict as `push`, where `deny` is stricter than `ask` and `ask` is stricter than `allow`. When one is looser, the setting SHALL be invalid: the sync SHALL name the action and `push`, write nothing and exit with 1.

#### Scenario: Looser force-push
- **WHEN** `permissions` sets `push: ask` and `force-push: allow`
- **THEN** the sync names `force-push` and `push`, `.claude/settings.json` is unchanged, and the command exits with 1

#### Scenario: Stricter force-push
- **WHEN** `permissions` sets `push: allow` and `force-push: deny`
- **THEN** the sync succeeds, with the `push` rules in `permissions.allow` and the `force-push` rules in `permissions.deny`

### Requirement: Claude Code target
The sync SHALL write Claude Code's rules only when `agents.targets` in `specfold.yaml` (default `[".claude/skills"]`) includes `.claude/skills`. When no tool needs rendered rules (no Claude Code target and no `omp` in `tools`), it SHALL validate the setting, report that no tool needs rendered rules, write nothing and exit with 0 when the setting is valid.

#### Scenario: Agents only
- **WHEN** `agents.targets` is `[".opencode/skills"]`, `tools` does not list `omp`, and the setting is valid
- **THEN** the sync creates no `.claude/` folder and exits with 0

#### Scenario: omp only
- **WHEN** `agents.targets` is `[]`, `tools` is `[agents, omp]`, and the setting is valid
- **THEN** the sync creates no `.claude/` folder, writes `.omp/config.yml` and exits with 0

### Requirement: Rendered rules
Each action SHALL map to fixed Claude Code Bash rule patterns covering its usual `git` or `gh` forms, for example `Bash(git push:*)` for `push` and `Bash(gh pr create:*)` for `open-pr`. `merge-pr` and `close-pr` SHALL also cover the `gh api` calls that merge or close a pull request. The sync SHALL put each pattern in the `permissions` list named by its action's level and remove it from the other two.

#### Scenario: Level changed
- **WHEN** the `open-pr` rules are in `permissions.ask` and `specfold.yaml` now sets `open-pr: allow`
- **THEN** after the sync the `open-pr` rules are in `permissions.allow` and in neither `ask` nor `deny`

#### Scenario: Merge through the API
- **WHEN** `merge-pr` is `ask` and the sync runs
- **THEN** `permissions.ask` holds a rule matching `gh pr merge` and a rule matching a `gh api` call to a pull request's merge endpoint

### Requirement: Foreign rules kept
The patterns the sync generates SHALL count as its own. The sync SHALL never change, reorder or remove any other rule, hook or key in `.claude/settings.json`. A missing file SHALL be created. A file that is not a valid JSON object SHALL stop the sync with an environment error (exit 2) and stay unchanged.

#### Scenario: Team rule kept
- **WHEN** `permissions.ask` holds `Bash(rm -rf:*)` and the sync runs
- **THEN** `Bash(rm -rf:*)` is still first in `permissions.ask`, and the deny list and hooks are unchanged

#### Scenario: Broken settings file
- **WHEN** `.claude/settings.json` is not valid JSON
- **THEN** the sync exits with 2, names the file, and the file is unchanged

### Requirement: Permissions check mode
With `--check`, the sync SHALL write nothing, report what it would change, and exit with 1 if anything would change.

#### Scenario: Out of date
- **WHEN** `specfold.yaml` sets `push: allow` and the `push` rules are in `permissions.ask`
- **THEN** `specfold permissions sync --check` reports the move, leaves the file unchanged and exits with 1

#### Scenario: In sync
- **WHEN** the sync has just run and nothing changed since
- **THEN** `specfold permissions sync --check` exits with 0

### Requirement: Permissions output
Each change SHALL be reported as the pattern with the list it leaves and the list it enters (`allow`, `ask`, `deny` or `none`), and each problem with the action it concerns. With `--json`, the command SHALL print `{"ok", "check", "target", "changes": [{"pattern", "from", "to"}], "problems": [{"action", "message"}]}`, with `target` as `null` when no tool needs rendered rules.

#### Scenario: JSON changes
- **WHEN** `specfold permissions sync --json` adds the `push` rules to an empty settings file
- **THEN** stdout parses as JSON with `"ok": true`, `"target": ".claude/settings.json"` and one change per `push` pattern with `"from": "none"` and `"to": "ask"`

### Requirement: omp target
When `tools` in `specfold.yaml` lists `omp`, the sync SHALL also render each action's patterns as entries `{match, approval}` of `bash.patterns` in `.omp/config.yml`, with `ask` written as `prompt`. It SHALL create a missing file. Without `omp`, it SHALL write nothing under `.omp/`.

#### Scenario: omp rules written
- **WHEN** `tools` lists `omp`, `permissions` sets `push: ask`, and `.omp/config.yml` does not exist
- **THEN** after the sync `.omp/config.yml` holds a `bash.patterns` entry matching `git push origin main` with `approval: prompt`

#### Scenario: omp not listed
- **WHEN** `tools` is `[agents, claude]` and the sync runs
- **THEN** no `.omp/` folder is created

### Requirement: omp rule order
omp applies the first matching rule, so the sync SHALL keep its own entries as one block at the start of `bash.patterns`: first every `deny` entry, then every `prompt` entry, then every `allow` entry, each in the order of the action table. Every other entry SHALL follow in its existing order.

#### Scenario: Stricter force-push wins
- **WHEN** `permissions` sets `push: allow` and `force-push: deny`
- **THEN** the `force-push` entries come before the `push` entries, so `git push --force` matches `deny` first

#### Scenario: Team rule kept
- **WHEN** `bash.patterns` holds a team entry `{match: "rm -rf *", approval: deny}` and the sync runs
- **THEN** the team entry follows the sync's block, unchanged, and every other key in `.omp/config.yml` is unchanged

### Requirement: omp settings file errors
A `.omp/config.yml` that is not a YAML mapping, or whose `bash.patterns` is not a list, SHALL stop the sync with an environment error (exit 2) that names the file, and leave it unchanged.

#### Scenario: Broken omp settings
- **WHEN** `.omp/config.yml` holds a YAML list at its top level
- **THEN** the sync exits with 2, names `.omp/config.yml`, and the file is unchanged

### Requirement: omp check and output
`--check` SHALL cover the omp rules. With `--json`, the output SHALL add `"omp_target"` (`.omp/config.yml` or `null`) and report each omp change in `changes` with the omp levels `allow`, `prompt`, `deny` or `none` and `"target": ".omp/config.yml"`.

#### Scenario: omp out of date
- **WHEN** `specfold.yaml` sets `open-pr: allow` and `.omp/config.yml` holds the `open-pr` entry with `approval: prompt`
- **THEN** `specfold permissions sync --check` reports the move, leaves the file unchanged and exits with 1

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
