---
type: Capability
title: specfold questions
description: Why agents log assumptions inside the frame and park a change with open questions outside it, and why the user answers them in one inbox.
status: draft
spec: openspec/specs/specfold-questions/spec.md
resource: ../../openspec/specs/specfold-questions/spec.md
change: 2026-12-06-fix-issue-findings
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-06T12:17:09+01:00 }
sources:
  - id: proposal-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/proposal.md
  - id: design-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/design.md
  - id: proposal-2026-12-06-fix-issue-findings
    resource: ../../openspec/changes/archive/2026-12-06-fix-issue-findings/proposal.md
  - id: design-2026-12-06-fix-issue-findings
    resource: ../../openspec/changes/archive/2026-12-06-fix-issue-findings/design.md
---

# Why

The autonomy frame says what an agent may decide alone ([specfold autonomy](/capabilities/specfold-autonomy.md)), but a frame nobody acts on changes nothing: the run still stops at every open decision. This capability makes the frame the rule for any level other than `off` ([rather ask than assume](/decisions/rather-ask-than-assume.md)). A decision inside the frame is taken and logged with `specfold assumptions add`, so the reviewer sees it in the PR (`assumptions list <change> --markdown` prints the `## Assumptions` section). A decision outside it parks the change with `specfold questions add`, and the run moves on to work that does not depend on it. `specfold questions list` is the inbox across all active changes, oldest first; `specfold questions answer` stores the answer, adds a row with source `user` to the brief's Decisions table and, with no open question left, un-parks the change. The skill `sf-questions` walks the user through the inbox with the native question UI, so the questions of every change are answered in one sitting ([parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)).

# Choices made while specifying and building

- **The CLI enforces the frame.** `assumptions add` refuses, with exit 1, a category whose effect is `park` (it names `questions add`) or `ask` (ask the user live). At level `off` every category asks, so no assumption can be logged. `questions add` checks only that the category is a frame category: parking is always allowed.
- **A review window, not an endless log.** The assumption that would cross `max_assumptions` is refused, and the CLI parks the change with a generated review question (category `assumptions`, options `continue` and `revise`, no recommendation, owner `user`). Its `covers` key holds the last assumption it reviews; after it is answered, the count restarts from there, and earlier assumptions stay in the log and the PR.
- **One module owns both formats.** `src/questions/` reads and writes `assumptions.md` and `questions.md`; the commands, R6, status and G21 all ask it whether a change is parked, so "parked" has one definition ([specfold change check](/capabilities/specfold-change-check.md), [specfold tasks](/capabilities/specfold-tasks.md), [specfold gate](/capabilities/specfold-gate.md)).
- **Writes are appends.** A new entry is appended as text, an answer rewrites only its own `yaml` block, and the brief gains one line, so the rest of each file stays byte-identical and diffs stay small.
- **One line, no pipes.** Every text the commands take must be one line, and the `questions` texts must not contain `|`, because the brief's Decisions table splits rows on `|` without escapes ([escaped pipes in brief tables](/backlog/escaped-pipes-in-brief-tables.md)). An answer takes the brief's next free `Q<n>`, a separate sequence from the ids in `questions.md`, so it never collides with the interview's numbering.
- **A broken file counts as parked.** A malformed `questions.md` parks the change, makes `questions list` exit 1 with `file:line` problems first, and every writing command refuses until it is fixed, so a hand edit cannot silently un-park a change.
- **Notifications wait.** Telling the user of a new parked question is the backlog item [notify on parked questions](/backlog/notify-on-parked-questions.md).
- **Lists outlive the archive.** `assumptions list <change>` and `questions list <change>` fall back to the one `openspec/changes/archive/<date>-<change>/` folder, because `sf-apply` writes the PR body after it archives the change. Writing commands still need an active change, and a name archived twice is an error that lists both folders (GitHub issue #120, change `fix-issue-findings`).

# Related

- [Agent latitude by level and category, with a hard floor](/decisions/agent-latitude-levels.md)
- [Agent layer](/architecture/agent-layer.md)
- [specfold CLI](/architecture/specfold-cli.md)
