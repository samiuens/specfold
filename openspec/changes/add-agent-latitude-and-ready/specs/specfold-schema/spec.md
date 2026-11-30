## MODIFIED Requirements

### Requirement: Brief template
The `brief` template SHALL contain, in order, the level-2 sections `Wish`, `Decisions` (a table with the columns `#`, `Question`, `Answer` and `Source`), `Out of scope`, `Open questions`, an optional `Agent latitude` (the lines `decide: []` and `park: []`) and `Confirmation` (the lines `confirmed_by:` and `confirmed_at:`). The `brief` instruction SHALL tell the agent to ask the user every open decision, one per question with a recommended answer, before writing, to ask once whether the change deviates from the repository's autonomy frame, and never to fill `Confirmation` without the user's explicit approval.

#### Scenario: Brief rendered for a new change
- **WHEN** `openspec instructions brief --change <name>` runs
- **THEN** the template contains the five required sections in order, and the instruction says that only the user's approval fills `Confirmation`

#### Scenario: Latitude section in the template
- **WHEN** `openspec instructions brief --change <name>` runs
- **THEN** the template has an `Agent latitude` section before `Confirmation` with `decide: []` and `park: []`, and the instruction names `specfold autonomy show`
