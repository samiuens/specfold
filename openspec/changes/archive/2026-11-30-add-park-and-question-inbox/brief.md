## Wish

Make agents act on the autonomy frame. A decision inside the frame is taken and logged as an assumption for the PR; a decision outside it parks the change with an open question, and the run moves on. The user answers the parked questions of all changes in one sitting through an inbox, and an answer un-parks the change. This builds on `add-agent-latitude-and-ready` and updates "rather ask than assume" for runs where the frame applies.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | When do agents follow the frame instead of asking live? | Whenever the effective level is not `off`, whether or not the user is present. Someone who wants to be asked live sets `level: off` in `.specfold/local.yaml`. | user |
| Q2 | Where does the assumption log live? | `openspec/changes/<change>/assumptions.md`, one entry per decision (id, category, question, choice, reason, task), written through the CLI, which checks the category's effect. It is archived with the change. | user |
| Q3 | How is a parked change recorded? | Open questions in `openspec/changes/<change>/questions.md` (id, category, question, options, recommendation, owner, task, answer). A change is parked while any question is unanswered; `.openspec.yaml` gets no marker. | user |
| Q4 | How does `specfold status` show a parked change? | A new state `parked` that takes precedence over `planning`, `ready` and `in-progress`, with the number of open questions. | user |
| Q5 | What happens past `max_assumptions`? | The assumption that crosses the limit is refused, and the CLI parks the change with a generated question ("review the N assumptions so far"), owned by the user. | user |
| Q6 | What does `assumptions add` do for a category with effect `park` or `ask`? | It refuses with exit 1 and tells the agent to park (effect `park`) or ask live (effect `ask`). The CLI enforces the frame. | user |
| Q7 | How does the user answer a question? | `specfold questions answer <change> <id> "<answer>"` stores the answer in `questions.md` and adds a row with source `user` to the brief's Decisions table. With no open question left, the change is no longer parked. | user |
| Q8 | How does the user go through the inbox? | `specfold questions list [<change>] [--json]` lists the open questions of all active changes, oldest first. A new skill `sf-questions` walks through them with the native question UI and calls `questions answer`. | user |
| Q9 | Who writes `assumptions.md` and `questions.md` during `sf-apply`? | Only the orchestrator. Implementers check `specfold autonomy show <change>`, decide inside the frame and report each assumption in their result; on a park they stop the task and return `PARKED` with the question. The orchestrator logs both through the CLI and keeps dispatching groups that do not depend on the parked one. | user |
| Q10 | What are the commands called? | `specfold assumptions add` and `specfold assumptions list <change>`; `specfold questions add`, `specfold questions list` and `specfold questions answer`. `questions add` parks the change. `assumptions list <change> --markdown` prints the PR section. | user |
| Q11 | How do the ready check and the gate treat parked changes? | New ready rule R6: no open question. New gate rule G21 warns for a touched change that is parked or whose `assumptions.md` or `questions.md` is malformed; it warns until the next major. | user |
| Q12 | Which rule texts change? | `/decisions/rather-ask-than-assume.md` and rule 1 of `AGENTS.md` in the kit and the template: ask live at level `off`; otherwise decide and log inside the frame and park outside it. | user |
| Q13 | What happens after the review question is answered? | The count restarts: `max_assumptions` more assumptions are allowed until the next review question. Earlier assumptions stay in the log and the PR. | user |
| Q14 | Which category can a question have? | Required, one of the 14 frame categories; the generated review question has the reserved category `assumptions`. | user |
| Q15 | How do assumptions reach the PR? | `sf-apply` adds an `## Assumptions` section from `assumptions list --markdown`, and the PR template gets an `Assumptions:` line (a count or `none`). | user |
| Q16 | Does this change deviate from the repository frame? | No; the repository level is `off`, so every category is asked live. | user |
| Q17 | What happens to notifying the user of new parked questions? | It becomes a backlog item. | user |
| Q18 | Which further texts change with rule 1? | Also the "Rather ask than assume" line in `openspec/config.yaml` of the kit and the template, and the knowledge profile's `AGENTS.md` and PR template, worded for that profile: ask live at level `off`, otherwise decide inside the frame and park outside it with the means that profile ships. | user |
| Q19 | Are the format and behavior choices made while writing the specs accepted? | Yes: one `## A<n>` or `## Q<n>` section with a `yaml` block per entry, with the keys `at`, `asked_at`, `answered_at` and `covers` (review question); review options `continue` and `revise` without recommendation; the answer row takes the brief's next free `Q<n>`; texts with a pipe character or a line break are refused; a recommendation must be one of the options; owner defaults to `user`; `questions add` checks the category id, not its effect; a malformed `questions.md` counts as parked and makes `questions list` exit 1; `sf-apply` holds a branch with a refused assumption, stops dispatching on a review question and asks live for `PARKED` with effect `ask`; `sf-questions` ships in both profiles; G21 and G20 may both warn. | user |
| Q20 | Where do parked questions go in the knowledge profile? | Under a new `Open questions:` line in that profile's PR template, and repeated in the final message; decisions taken inside the frame go under its `Assumptions:` line. | user |
| Q21 | Which commands does the version-skew guard cover? | The new write commands `assumptions add`, `questions add` and `questions answer`, and two from `add-agent-latitude-and-ready`: `autonomy set` and `change check` with `--mark`; the `list` subcommands, `autonomy show` and `change check` without `--mark` stay read-only. | user |
| Q22 | What does `questions list` print without `--json`? | One heading line per question (change, id, category, question), an indented options line marking the recommended option with `(recommended)`, and an indented line with owner, task and asked time; problems of malformed files print first as `file:line message`. | user |
| Q23 | What does `questions answer --json` print? | On success `{ok, change, id, decision, parked, open}`; for an already-answered question `{ok: false, change, id, message}` with exit 1. | user |
| Q24 | What if the brief is missing or a stored question holds a pipe character? | `questions answer` exits 2 before writing anything; for the pipe it names the line in `questions.md`. | user |
| Q25 | How does the test check the answered brief against B4? | It calls `checkBrief` directly instead of a full `change check`. | user |

## Out of scope

- A queue runner across changes (`add-queue-runner`) and the refresh check (`add-refresh-check`); both are backlog items already.
- Notifying the user of new parked questions (desktop or chat); a new backlog item.
- Editing or withdrawing a logged assumption.

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T11:09:00+01:00
