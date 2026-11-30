## ADDED Requirements

### Requirement: G21 parked changes and log files
For every active change the diff adds or changes, the gate SHALL warn with rule `G21` when the change is parked, naming the change and its number of open questions, and for each error that makes its `assumptions.md` or `questions.md` malformed, naming the file and line. G21 SHALL only warn.

#### Scenario: Parked change warns
- **WHEN** the diff touches an active change whose `questions.md` holds one open question
- **THEN** a `G21` warning names the change and 1 open question, and the gate does not block for it

#### Scenario: Malformed assumption log warns
- **WHEN** the diff touches an active change whose `assumptions.md` has a section `## A2` without a `yaml` block
- **THEN** a `G21` warning names `assumptions.md` and the line of `## A2`

#### Scenario: Answered questions quiet
- **WHEN** the diff touches an active change whose questions all have answers and whose log files are well-formed
- **THEN** no `G21` finding is reported
