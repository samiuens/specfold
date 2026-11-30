## MODIFIED Requirements

### Requirement: Brief template
The `brief` template SHALL contain, in order, the level-2 sections `Wish`, `Decisions` (columns `#`, `Question`, `Answer`, `Source`), `Out of scope`, `Open questions`, an optional `Agent latitude` (`decide: []`, `park: []`) and `Confirmation` (`confirmed_by:`, `confirmed_at:`). Its instruction SHALL have the agent ask each open decision with a recommended answer, ask once whether the change deviates from the autonomy frame, and never fill `Confirmation` without the user's approval.

#### Scenario: Brief rendered for a new change
- **WHEN** `openspec instructions brief --change <name>` runs
- **THEN** the template contains the five required sections in order, and the instruction says that only the user's approval fills `Confirmation`

#### Scenario: Latitude section in the template
- **WHEN** `openspec instructions brief --change <name>` runs
- **THEN** the template has an `Agent latitude` section before `Confirmation` with `decide: []` and `park: []`, and the instruction names `specfold autonomy show`
