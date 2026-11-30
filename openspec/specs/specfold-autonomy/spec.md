# specfold-autonomy Specification

## Purpose
Defines the `autonomy` frame: what agents may decide alone per category, set in `specfold.yaml`, tightened by a personal override and adjusted per change in the brief, and the `specfold autonomy` command that shows and sets it.

## Requirements

### Requirement: Autonomy setting
`specfold.yaml` SHALL accept an `autonomy` mapping with `level` (`off`, `strict`, `balanced` or `broad`), `decide` and `park` (lists of category ids) and `max_assumptions` (a positive integer). Without the mapping or a key, `level` SHALL be `off`, both lists empty and `max_assumptions` 10.

#### Scenario: No autonomy block
- **WHEN** `specfold.yaml` has no `autonomy` key and `specfold autonomy show --json` runs
- **THEN** the output has level `off` from source `default`, `maxAssumptions` 10 and every category with effect `ask`

### Requirement: Categories and level defaults
The categories SHALL be `naming`, `internal-structure`, `test-layout`, `message-wording`, `refactor`, `edge-case`, `dev-dependency`, `runtime-dependency`, `public-interface`, `scope`, `foreign-files`, `security`, `secrets` and `permissions`. Level `off` SHALL give every category `ask`; `strict` SHALL give `park`; `balanced` SHALL give `decide` to the first five and `park` to the rest; `broad` SHALL give `decide` to the first seven and `park` to the rest.

#### Scenario: Balanced defaults
- **WHEN** `autonomy.level` is `balanced` and `specfold autonomy show --json` runs
- **THEN** `naming` has effect `decide` and `edge-case` has effect `park`, both from source `level`

#### Scenario: Broad defaults
- **WHEN** `autonomy.level` is `broad`
- **THEN** `dev-dependency` has effect `decide` and `runtime-dependency` has effect `park`

### Requirement: Hard floor
`scope`, `foreign-files`, `security`, `secrets` and `permissions` SHALL never get effect `decide`. With a level other than `off` they SHALL have effect `park` with source `floor`. A floor category in a `decide` list of `specfold.yaml` SHALL be a setting error.

#### Scenario: Floor category in decide
- **WHEN** `autonomy.decide` lists `secrets` and any command loads the settings
- **THEN** the command fails with an environment error naming `secrets` and the hard floor, and exits with 2

### Requirement: Autonomy setting errors
Loading the settings SHALL fail with an environment error naming the key and the value for an unknown `level`, an unknown category id in `decide` or `park`, a category listed in both, and a `max_assumptions` that is not a positive integer.

#### Scenario: Unknown category id
- **WHEN** `autonomy.decide` is `[naming, colours]`
- **THEN** loading the settings fails naming `colours` and the key `autonomy.decide`

#### Scenario: Category in both lists
- **WHEN** `autonomy.decide` and `autonomy.park` both list `naming`
- **THEN** loading the settings fails naming `naming`

#### Scenario: Unknown level
- **WHEN** `autonomy.level` is `yolo`
- **THEN** loading the settings fails naming `yolo` and the allowed levels

### Requirement: Frame precedence
With a level other than `off`, a category's effect SHALL come from the change's brief section if it lists the category, else from `specfold.yaml` `decide` or `park`, else from the level. The personal override SHALL then tighten it, and the hard floor SHALL apply last. With level `off`, every category SHALL have effect `ask`.

#### Scenario: Settings list overrides the level
- **WHEN** `autonomy.level` is `strict` and `autonomy.decide` is `[naming]`
- **THEN** `naming` has effect `decide` with source `specfold.yaml`

#### Scenario: Brief overrides the settings
- **WHEN** `autonomy.decide` lists `dev-dependency` and the change's brief section has `park: [dev-dependency]`
- **THEN** `specfold autonomy show <change>` gives `dev-dependency` effect `park` with source `brief`

### Requirement: Personal override
`.specfold/local.yaml` SHALL accept an `autonomy` mapping with `level`, `park` and `max_assumptions` that may only tighten the frame: its level SHALL be at most the repository's in the order `off`, `strict`, `balanced`, `broad`, and its `max_assumptions` at most the repository's. A higher level, a higher `max_assumptions`, a `decide` key or an unknown id SHALL be an error of the frame.

#### Scenario: Stricter personal level
- **WHEN** `autonomy.level` is `balanced` and `.specfold/local.yaml` sets `autonomy.level: strict`
- **THEN** `naming` has effect `park` with source `local`

#### Scenario: Personal override loosens
- **WHEN** `autonomy.level` is `strict` and `.specfold/local.yaml` sets `autonomy.level: broad`
- **THEN** `specfold autonomy show` reports an error naming `.specfold/local.yaml` and exits with 1

### Requirement: Brief latitude section
A brief MAY hold a level-2 section `Agent latitude` with the lines `decide: [<ids>]` and `park: [<ids>]`, each a YAML flow list of category ids. Without the section, the change SHALL use the repository frame.

#### Scenario: Brief without the section
- **WHEN** a change's brief has no `Agent latitude` section and `specfold autonomy show <change>` runs
- **THEN** no category has source `brief`

### Requirement: Autonomy show command
The CLI SHALL provide `specfold autonomy show [<change>] [--json]`, printing the level and its source, `max_assumptions` and one line per category with its effect (`ask`, `decide` or `park`) and source (`default`, `level`, `specfold.yaml`, `local`, `brief` or `floor`). With `--json` it SHALL print `{"ok", "level", "levelSource", "maxAssumptions", "categories", "errors"}`. It SHALL exit with 0, with 1 when the frame has errors, and with 2 for an unknown change.

#### Scenario: Show as JSON
- **WHEN** `specfold autonomy show --json` runs with `autonomy.level: balanced`
- **THEN** stdout parses as JSON with `"ok": true`, `"level": "balanced"` and 14 entries in `categories`, each with `id`, `effect` and `source`

#### Scenario: Show for an unknown change
- **WHEN** `specfold autonomy show missing-change` runs
- **THEN** the command prints an environment error and exits with 2

### Requirement: Autonomy set command
The CLI SHALL provide `specfold autonomy set <level> [--json]`, which writes `autonomy.level` in `specfold.yaml` and keeps every other line, comments included; without an `autonomy` mapping it SHALL append one. An unknown level SHALL exit with 2 and write nothing.

#### Scenario: Comments kept
- **WHEN** `specfold.yaml` has a commented `autonomy` block with `level: off` and `specfold autonomy set balanced` runs
- **THEN** `autonomy.level` is `balanced` and every other line of the file is unchanged

#### Scenario: Block appended
- **WHEN** `specfold.yaml` has no `autonomy` key and `specfold autonomy set strict` runs
- **THEN** the file ends with an `autonomy` mapping holding `level: strict` and the lines before it are unchanged

#### Scenario: Unknown level refused
- **WHEN** `specfold autonomy set yolo` runs
- **THEN** the command exits with 2 and `specfold.yaml` is unchanged
