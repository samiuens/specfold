## MODIFIED Requirements

### Requirement: D2 configuration
D2 SHALL fail when no `specfold.yaml` is found from the current directory upward, when it cannot be parsed, naming the parse error, when its `profile` is neither `full` nor `knowledge`, naming the value, or when its `autonomy` setting has an error, naming the key and the value.

#### Scenario: Broken configuration
- **WHEN** `specfold.yaml` contains invalid YAML
- **THEN** D2 fails with the parse error in its message

#### Scenario: Unknown profile
- **WHEN** `specfold.yaml` sets `profile: lite`
- **THEN** D2 fails naming `lite` and the allowed values

#### Scenario: Autonomy setting error
- **WHEN** `specfold.yaml` sets `autonomy.decide: [secrets]`
- **THEN** D2 fails naming `secrets`
