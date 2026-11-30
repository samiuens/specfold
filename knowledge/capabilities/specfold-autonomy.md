---
type: Capability
title: specfold autonomy
description: Why the autonomy frame is a repository setting with a hard floor, a stricter-only personal override and a per-change brief section.
status: draft
spec: openspec/specs/specfold-autonomy/spec.md
resource: ../../openspec/specs/specfold-autonomy/spec.md
change: 2026-11-30-add-park-and-question-inbox
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T09:10:00+01:00 }
sources:
  - id: proposal-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/proposal.md
  - id: design-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/design.md
  - id: proposal-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/proposal.md
  - id: design-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/design.md
---

# Why

Unattended runs need a frame, set before the run, that says what an agent may decide alone and what parks the change ([agent latitude](/decisions/agent-latitude-levels.md)). `autonomy` in `specfold.yaml` is that frame; `specfold autonomy show [<change>]` prints the effective effect per category and where it comes from, and `specfold autonomy set <level>` changes the level. This capability defines the frame; acting on it (the assumption log, parking, the question inbox) is [specfold questions](/capabilities/specfold-questions.md), whose `assumptions add` refuses every category the frame does not delegate.

# Choices made while specifying and building

- **One table, one module.** Categories, levels, the hard floor and the resolution order live in `src/autonomy/frame.ts`; the settings loader, the change check, status, the gate and the command all read it, so the table exists once.
- **Precedence is fixed:** the brief, then the `decide`/`park` lists in `specfold.yaml`, then the level; the personal override tightens after that, and the floor applies last. With `off`, every category asks, and the lists are still validated, so switching the level never reveals old errors.
- **Errors where they belong.** A broken `specfold.yaml` frame fails every command (exit 2, and `doctor` D2); a broken personal override or brief section only fails the frame, as an error in `autonomy show` (exit 1), R5 or B5, because one person's file must not stop the team's tools.
- **The personal override only tightens,** by a lower level, extra `park` entries or a lower `max_assumptions`; `decide` there is an error. It sits in `.specfold/local.yaml`, which git ignores, like the parallel limit ([specfold parallel](/capabilities/specfold-parallel.md)).
- **`set` edits text, not a re-serialised document,** so comments and the rest of `specfold.yaml` stay byte-identical; a missing block is appended.
- **The template ships `level: off`,** so repositories behave as before after `specfold upgrade` and a repository without the block reads as `off`.

# Related

- [specfold change check](/capabilities/specfold-change-check.md)
- [specfold schema](/capabilities/specfold-schema.md)
- [Rather ask than assume](/decisions/rather-ask-than-assume.md)
