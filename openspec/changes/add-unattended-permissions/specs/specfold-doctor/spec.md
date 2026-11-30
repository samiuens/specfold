## MODIFIED Requirements

### Requirement: D2 configuration
D2 SHALL fail when no `specfold.yaml` is found from the current directory upward, when it cannot be parsed, naming the parse error, when its `profile` is neither `full` nor `knowledge`, naming the value, or when its `autonomy` or `permissions.unattended` setting has an error, naming the key and the value.

#### Scenario: Broken configuration
- **WHEN** `specfold.yaml` contains invalid YAML
- **THEN** D2 fails with the parse error in its message

#### Scenario: Unknown profile
- **WHEN** `specfold.yaml` sets `profile: lite`
- **THEN** D2 fails naming `lite` and the allowed values

#### Scenario: Autonomy setting error
- **WHEN** `specfold.yaml` sets `autonomy.decide: [secrets]`
- **THEN** D2 fails naming `secrets`

#### Scenario: Unattended setting error
- **WHEN** `permissions` sets `push: ask` and `permissions.unattended` sets `push: allow`
- **THEN** D2 fails naming `permissions.unattended.push` and `allow`

### Requirement: D8 agent permissions
D8 SHALL compare the `permissions` setting with the rules in `.claude/settings.json`, and its unattended profile with `.claude/settings.unattended.json`, as `specfold permissions sync --check` does. It SHALL be `fail` when the setting is invalid, naming the problem; `warn` when a rule in either file would change, with `node scripts/specfold.mjs permissions sync` as the fix; `ok` otherwise, and `ok` with a note when no tool needs rendered rules.

#### Scenario: Rules out of date
- **WHEN** `specfold.yaml` sets `open-pr: allow` and the `open-pr` rules are in `permissions.ask`
- **THEN** D8 is `warn` and its fix names `permissions sync`

#### Scenario: Invalid setting
- **WHEN** `specfold.yaml` sets `push: deny` and `force-push: ask`
- **THEN** D8 is `fail` and its message names `force-push`

#### Scenario: Not a Claude Code repository
- **WHEN** `agents.targets` does not include `.claude/skills`
- **THEN** D8 is `ok` with a note that no tool needs rendered rules

#### Scenario: Unattended rules missing
- **WHEN** `.claude/settings.json` follows the `permissions` setting and `.claude/settings.unattended.json` does not exist
- **THEN** D8 is `warn`, its message names `.claude/settings.unattended.json`, and its fix names `permissions sync`
