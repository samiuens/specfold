# specfold-plan-critic Specification

## Purpose
Defines the `plan_critic` setting, which turns the plan critic's review of a change before it is marked ready on or off, and how the CLI reports it to the planning agents.

## Requirements

### Requirement: Plan critic setting
`specfold.yaml` SHALL accept a top-level `plan_critic` that is `true` or `false`. Without the key, or with an empty value, it SHALL read as `true`. Any other value SHALL make every command that loads the settings exit with 2, naming `plan_critic` and the value.

#### Scenario: No plan critic key
- **WHEN** `specfold.yaml` has no `plan_critic` key and `specfold status --ready --json` runs
- **THEN** the output holds `"planCritic": true`

#### Scenario: Empty plan critic value
- **WHEN** `specfold.yaml` holds the line `plan_critic:` with no value and `specfold status --ready --json` runs
- **THEN** the output holds `"planCritic": true`

#### Scenario: Critic switched off
- **WHEN** `specfold.yaml` sets `plan_critic: false` and `specfold status --json` runs
- **THEN** the output holds `"planCritic": false`

#### Scenario: Plan critic value that is not a boolean
- **WHEN** `specfold.yaml` sets `plan_critic: "false"`, a string, and `specfold status` runs
- **THEN** the command exits with 2 naming `plan_critic` and `"false"`

### Requirement: Setting in status
The JSON of `specfold status` without a change and of `specfold status --ready` SHALL hold `planCritic` with the setting's value, next to `changes` and `queue`. Their text output and the output of `specfold status <change>` SHALL not change.

#### Scenario: Setting in the ready list
- **WHEN** no change is ready, `plan_critic` is not set, and `specfold status --ready --json` runs
- **THEN** the output holds `"changes": []`, a `queue` object and `"planCritic": true`

#### Scenario: Setting not in the text output
- **WHEN** `specfold.yaml` sets `plan_critic: false` and `specfold status` runs
- **THEN** no line of its output names `plan_critic` or `planCritic`
