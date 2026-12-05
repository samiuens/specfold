---
type: Decision
title: Parked questions in the change folder
description: Assumptions and open questions are files in the change folder, written only by the orchestrator through the CLI; open questions alone make a change parked.
status: draft
decision: accepted
change: 2026-11-30-add-park-and-question-inbox
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:41+01:00 }
sources:
  - id: brief-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/brief.md
  - id: design-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/design.md
---

# Decision

A change keeps the decisions agents took inside the autonomy frame in `openspec/changes/<change>/assumptions.md` and its open and answered questions in `openspec/changes/<change>/questions.md`. Both are archived with the change. Each entry is a level-2 section (`## A<n>`, `## Q<n>`, numbered without gaps) followed by a fenced `yaml` block. A change is parked while any question in `questions.md` is unanswered, or while the file is malformed; nothing else marks it, and an answer through `specfold questions answer` un-parks it ([specfold questions](/capabilities/specfold-questions.md)).

During `sf-apply`, only the orchestrator writes the files, through `specfold assumptions add` and `specfold questions add`. Implementers check `specfold autonomy show <change>`, report the decisions they took in their `DONE` result and return `PARKED` with the question when a decision falls outside the frame; the orchestrator logs both and keeps dispatching groups that do not depend on the parked one. Decided by the maintainer on 2026-11-30 (change `add-park-and-question-inbox`).
- **Parallel changes park on the active change.** A change runner parks in its own worktree, and the merge queue's turn parks before archive, because archiving now waits for the queue turn and an archived change can no longer park. In an attended run the orchestrator asks the parked question live after the runner returns ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)).

# Why

The files sit next to the brief, the design and the tasks they qualify, so a reviewer reads them in the same PR, and they travel into the archive without extra steps. Deriving "parked" from the open questions alone means there is one thing to keep right: answering the last question is all it takes to resume, and no marker can disagree with the questions. One writer per change branch already holds for the change folder ([agent layer](/architecture/agent-layer.md)); letting parallel implementers append to the same file would make every merge a conflict in the id sequence.

# Considered options

- **A `parked` marker in `.openspec.yaml`:** rejected; it would duplicate what the open questions already say and could disagree with them after a hand edit or a partial write.
- **Implementers writing the files themselves:** rejected; parallel worktrees would each append `A1`, and merging would renumber or conflict. Implementers report, the orchestrator writes.
- **`key: value` lines per entry:** rejected; they need their own quoting and list syntax for options, which YAML already has.
- **One `questions.yaml` per change:** rejected; Markdown with headings reads well in a PR diff, and the brief named Markdown files that reviewers read.
- **A review window by timestamps:** rejected; two assumptions logged in the same second tie. The review question stores the last assumption it `covers` instead.
- **A review window by the total count modulo `max_assumptions`:** rejected; it miscounts as soon as `max_assumptions` changes.

# Related

- [Rather ask than assume](/decisions/rather-ask-than-assume.md)
- [Agent latitude by level and category, with a hard floor](/decisions/agent-latitude-levels.md)
- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
