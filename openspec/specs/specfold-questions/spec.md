# specfold-questions Specification

## Purpose
Defines the assumption log and the question inbox of a change: how agents record the decisions they take inside the autonomy frame, how a change is parked with open questions outside it, and how the user answers them.

## Requirements

### Requirement: Assumption log file
`openspec/changes/<change>/assumptions.md` SHALL hold the heading `# Assumptions` and, per assumption, a level-2 heading `## A<n>`, numbered from 1 without gaps, followed directly by a fenced `yaml` block with the keys `category`, `question`, `choice`, `reason`, `task` (a task id `<n>.<m>` or `none`) and `at` (ISO 8601 with offset).

#### Scenario: First assumption written
- **WHEN** a change has no `assumptions.md` and `specfold assumptions add` logs an assumption for it
- **THEN** `assumptions.md` holds `# Assumptions` and a section `## A1` whose `yaml` block has the keys `category`, `question`, `choice`, `reason`, `task` and `at`

### Requirement: Question file
`openspec/changes/<change>/questions.md` SHALL hold the heading `# Questions` and, per question, a level-2 heading `## Q<n>`, numbered from 1 without gaps, followed directly by a fenced `yaml` block with `category`, `question`, `options` (a list, possibly empty), `recommendation` (one of the options, or null), `owner`, `task` (a task id or `none`), `asked_at`, and `answer` and `answered_at`, both null while the question is open.

#### Scenario: Open question written
- **WHEN** a change has no `questions.md` and `specfold questions add` records a question for it
- **THEN** `questions.md` holds `# Questions` and a section `## Q1` with `answer: null` and `answered_at: null`

### Requirement: Malformed log files
An `assumptions.md` or `questions.md` SHALL be malformed when a section heading is not the next id, a section has no `yaml` block or an invalid one, a key is missing or has the wrong type, or a category is neither a frame category nor, in `questions.md`, `assumptions`. A command that would write a malformed file SHALL exit with 2, naming the file and line, and write nothing.

#### Scenario: Gap in question ids
- **WHEN** `questions.md` holds the sections `## Q1` and `## Q3` and `specfold questions add` runs for the change
- **THEN** the command exits with 2 naming `questions.md` and the line of `## Q3`, and the file is unchanged

### Requirement: Single-line texts
Every text that `assumptions add`, `questions add` and `questions answer` take SHALL be one line, and the question, option, recommendation and answer texts of the `questions` commands SHALL not contain `|`. Otherwise the command SHALL exit with 2 and write nothing.

#### Scenario: Pipe in an answer
- **WHEN** `specfold questions answer my-change Q1 "undici | fetch"` runs
- **THEN** the command exits with 2, and `questions.md` and `brief.md` are unchanged

### Requirement: Assumptions add command
The CLI SHALL provide `specfold assumptions add <change> --category <id> --question <text> --choice <text> --reason <text> [--task <n>.<m>] [--json]`. When the category's effect in the change's effective frame is `decide`, it SHALL append the next assumption, with `task: none` unless `--task` is given, print its id and exit with 0. A missing option, an unknown category or an unknown change SHALL exit with 2.

#### Scenario: Decided assumption logged
- **WHEN** `autonomy.level` is `balanced` and `specfold assumptions add my-change --category naming --question "Name of the new flag?" --choice "dry-run" --reason "matches gate" --task 2.1` runs
- **THEN** `assumptions.md` gains `## A1` with `category: naming` and task `2.1`, the output names `A1`, and the command exits with 0

#### Scenario: Unknown category in an assumption
- **WHEN** `specfold assumptions add my-change --category colours ...` runs
- **THEN** the command exits with 2 and `assumptions.md` is unchanged

### Requirement: Frame enforcement
`assumptions add` SHALL refuse a category whose effect in the change's effective frame is `park` or `ask`, exit with 1 and write nothing. For `park`, its message SHALL tell the agent to park the change with `specfold questions add`; for `ask`, to ask the user live. When the change's frame has errors, it SHALL exit with 1 naming them.

#### Scenario: Parked category refused
- **WHEN** `autonomy.level` is `balanced` and `specfold assumptions add my-change --category runtime-dependency ...` runs
- **THEN** the command exits with 1 naming `specfold questions add`, and `assumptions.md` is unchanged

#### Scenario: Ask category refused
- **WHEN** `autonomy.level` is `off` and `specfold assumptions add my-change --category naming ...` runs
- **THEN** the command exits with 1 telling the agent to ask the user live, and `assumptions.md` is unchanged

### Requirement: Assumption limit
When the assumptions logged since the latest answered review question (all, if there is none) number the frame's `max_assumptions`, `assumptions add` SHALL refuse the assumption with exit 1 and, unless a review question is open, add one: category `assumptions`, owner `user`, task `none`, `covers` set to the last assumption id, asking to review the assumptions logged since the last review, with their number and ids.

#### Scenario: Limit reached
- **WHEN** `max_assumptions` is 2, `A1` and `A2` are logged and `specfold assumptions add` runs for a third
- **THEN** the command exits with 1, `assumptions.md` still holds `A1` and `A2` only, and `questions.md` gains an open question with category `assumptions`, owner `user` and `covers: A2`, naming `A1` and `A2`

#### Scenario: Review question already open
- **WHEN** the limit is reached, the review question is still open and `specfold assumptions add` runs again
- **THEN** the command exits with 1 and `questions.md` gains no further question

#### Scenario: Count restarts after the review
- **WHEN** `max_assumptions` is 2, `A1` and `A2` are logged and the review question is answered
- **THEN** `specfold assumptions add` logs `A3` and exits with 0, and `A1` and `A2` stay in `assumptions.md`

### Requirement: Assumptions list command
The CLI SHALL provide `specfold assumptions list <change> [--json | --markdown]`, printing one line per assumption with its id, category, task, question and choice, or `no assumptions`. `--json` SHALL print `{"ok", "change", "assumptions": [{"id", "category", "question", "choice", "reason", "task", "at"}]}`. `--json` and `--markdown` together SHALL be a usage error.

#### Scenario: Assumptions as JSON
- **WHEN** a change has assumptions `A1` and `A2` and `specfold assumptions list my-change --json` runs
- **THEN** stdout parses as JSON with `"ok": true` and two entries in `assumptions`, `A1` first

### Requirement: Assumptions PR section
`specfold assumptions list <change> --markdown` SHALL print the heading `## Assumptions`, then one list item per assumption naming its id, category, task, question, choice and reason, or the line `none` when the change has no assumptions.

#### Scenario: PR section with assumptions
- **WHEN** a change has assumption `A1` in category `naming` for task 2.1 and `specfold assumptions list my-change --markdown` runs
- **THEN** the output starts with `## Assumptions` and has one list item naming `A1`, `naming`, `2.1`, the question, the choice and the reason

#### Scenario: PR section without assumptions
- **WHEN** a change has no `assumptions.md` and `specfold assumptions list my-change --markdown` runs
- **THEN** the output is the heading `## Assumptions` and the line `none`, and the command exits with 0

### Requirement: Questions add command
The CLI SHALL provide `specfold questions add <change> --category <id> --question <text> [--option <text>]... [--recommendation <text>] [--owner <actor>] [--task <n>.<m>] [--json]`. It SHALL append the next open question, with owner `user` unless `--owner` is given and task `none` unless `--task` is given, print its id and exit with 0. A missing option or an unknown change SHALL exit with 2.

#### Scenario: Question parks the change
- **WHEN** `specfold questions add my-change --category runtime-dependency --question "Which HTTP client?" --option "node fetch" --option undici --recommendation "node fetch" --task 3.2` runs
- **THEN** `questions.md` gains an open question `Q1` with both options, the output names `Q1`, and the command exits with 0

### Requirement: Question category
A question's category SHALL be one of the frame categories. `questions add` SHALL refuse the reserved category `assumptions`, an unknown category and a `--recommendation` that is not one of the `--option` values with exit 2, writing nothing.

#### Scenario: Reserved category refused
- **WHEN** `specfold questions add my-change --category assumptions --question "Review?"` runs
- **THEN** the command exits with 2 and `questions.md` is unchanged

#### Scenario: Recommendation outside the options
- **WHEN** `specfold questions add` runs with `--option a --option b --recommendation c`
- **THEN** the command exits with 2 and `questions.md` is unchanged

### Requirement: Parked change
A change SHALL be parked while its `questions.md` holds a question without an answer, or is malformed. Parking SHALL write nothing to the change's `.openspec.yaml`.

#### Scenario: Parking writes no marker
- **WHEN** `specfold questions add` records a question for a change
- **THEN** the change's `.openspec.yaml` is unchanged and the change is parked

### Requirement: Questions list command
The CLI SHALL provide `specfold questions list [<change>] [--json]`, listing the open questions of every active change, or of the one given, oldest `asked_at` first, ties by change and id, each with its change, id, category, question, options, recommendation, owner and task. Without open questions it SHALL print `no open questions` and exit with 0.

#### Scenario: Inbox across changes
- **WHEN** change `b-second` has an open question asked at 10:00 and change `a-first` one asked at 11:00
- **THEN** `specfold questions list` shows the question of `b-second` first, then the one of `a-first`

#### Scenario: Answered questions left out
- **WHEN** a change's only question has an answer and `specfold questions list` runs
- **THEN** the output is `no open questions` and the command exits with 0

### Requirement: Questions list output
With `--json`, `questions list` SHALL print `{"ok", "questions": [{"change", "id", "category", "question", "options", "recommendation", "owner", "task", "askedAt"}], "errors"}`. A malformed `questions.md` SHALL be reported in `errors` (and as a line without `--json`) with its file and line; the other changes SHALL still be listed, and the command SHALL exit with 1.

#### Scenario: Malformed file in the inbox
- **WHEN** change `a` has a malformed `questions.md` and change `b` an open question, and `specfold questions list --json` runs
- **THEN** stdout has `"ok": false`, an entry in `errors` naming the file of `a`, the question of `b` in `questions`, and the command exits with 1

### Requirement: Questions answer command
The CLI SHALL provide `specfold questions answer <change> <id> <answer> [--json]`. It SHALL set the question's `answer` and `answered_at`, add the row `Q<n>`, question, answer, `user` to the brief's Decisions table, `<n>` being one more than the highest `Q<n>` there, and exit with 0. An unknown id, or a brief without a Decisions table, SHALL exit with 2; an answered question SHALL exit with 1. Neither SHALL write anything.

#### Scenario: Answer un-parks the change
- **WHEN** a change's brief has decisions up to `Q17`, its only open question is `Q1`, and `specfold questions answer my-change Q1 "node fetch"` runs
- **THEN** `Q1` in `questions.md` has `answer: node fetch` and an `answered_at` timestamp, the brief's Decisions table ends with a row `Q18` with that question, the answer and source `user`, and the change is no longer parked

#### Scenario: Question answered twice
- **WHEN** `Q1` already has an answer and `specfold questions answer my-change Q1 "undici"` runs
- **THEN** the command exits with 1 and `questions.md` and `brief.md` are unchanged

#### Scenario: Unknown question id
- **WHEN** `specfold questions answer my-change Q9 "yes"` runs and the change has no `Q9`
- **THEN** the command exits with 2

### Requirement: List commands read an archived change
`specfold assumptions list <change>` and `specfold questions list <change>` SHALL read the change's log files from `openspec/changes/<change>/` when that folder exists, else from the one folder `openspec/changes/archive/<YYYY-MM-DD>-<change>/`, and SHALL name the change `<change>` in their output. When several archive folders match, they SHALL exit with 2 and name them. `assumptions add`, `questions add` and `questions answer` SHALL keep refusing a change without an active folder with exit 2.

#### Scenario: Assumptions after the archive
- **WHEN** change `my-change` was archived to `openspec/changes/archive/2026-12-02-my-change/` with assumption `A1`, and `specfold assumptions list my-change --markdown` runs
- **THEN** the output starts with `## Assumptions`, has one list item naming `A1`, and the command exits with 0

#### Scenario: Questions of an archived change
- **WHEN** change `my-change` was archived with an open question `Q1`, and `specfold questions list my-change --json` runs
- **THEN** stdout parses as JSON with one entry in `questions`, whose `change` is `my-change` and `id` is `Q1`

#### Scenario: No writing into the archive
- **WHEN** change `my-change` exists only in the archive and `specfold assumptions add my-change` runs with every option
- **THEN** the command exits with 2, names the unknown change, and writes nothing

#### Scenario: Archived twice
- **WHEN** both `openspec/changes/archive/2026-12-01-my-change/` and `2026-12-02-my-change/` exist, no active `my-change` exists, and `specfold assumptions list my-change` runs
- **THEN** the command exits with 2 and names both folders
