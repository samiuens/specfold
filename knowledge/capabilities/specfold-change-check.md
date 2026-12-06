---
type: Capability
title: specfold change check
description: Why change check is the enforcement of brief.md and knowledge.md, and where its contract lives.
status: draft
change: 2026-12-06-fix-issue-findings
resource: ../../openspec/specs/specfold-change-check/spec.md
spec: openspec/specs/specfold-change-check/spec.md
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-06T12:17:09+01:00 }
sources:
  - id: proposal-2026-10-26-add-specfold-change-check
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-change-check/proposal.md
  - id: design-2026-10-26-add-specfold-change-check
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-change-check/design.md
  - id: proposal-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/proposal.md
  - id: design-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/design.md
  - id: proposal-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/proposal.md
  - id: design-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/design.md
  - id: proposal-2026-11-30-add-refresh-check
    resource: ../../openspec/changes/archive/2026-11-30-add-refresh-check/proposal.md
  - id: design-2026-11-30-add-refresh-check
    resource: ../../openspec/changes/archive/2026-11-30-add-refresh-check/design.md
  - id: proposal-2026-12-06-fix-issue-findings
    resource: ../../openspec/changes/archive/2026-12-06-fix-issue-findings/proposal.md
  - id: design-2026-12-06-fix-issue-findings
    resource: ../../openspec/changes/archive/2026-12-06-fix-issue-findings/design.md
---

# Why

OpenSpec treats `requires` as advisory and never looks at custom artifacts, so on its own nothing stops a change from being archived without a confirmed brief or a knowledge delta ([OpenSpec 1.15](/references/openspec.md)). `specfold change check` is that missing enforcement. It gives one deterministic verdict on `brief.md`, `knowledge.md` and `tasks.md`, which hooks, the merge gate (G5, G13) and `specfold sync` all share ([custom OpenSpec schema](/decisions/custom-openspec-schema.md)).

# Choices made while specifying

- **Shape, not identity.** `confirmed_by` must be a `human:<login>` actor. Whether that login really approved the brief is checked by the gate against GitHub reviews (G7), because a local tool cannot know ([humans verify only](/decisions/humans-verify-only.md)).
- **Brief fields:** an open question needs `(owner: …)` and a reason it does not block the spec; a decision names its source (`user`, `delegated` or an existing concept). Unanswered questions and unsourced decisions therefore cannot hide in the brief ([rather ask than assume](/decisions/rather-ask-than-assume.md)).
- **Capability coverage goes by path,** `capabilities/<cap>.md`, which matches the cards that already exist.
- **`create` may name an existing file of the same type,** because the Knowledge task group writes concepts before archive ([write before, sync after](/decisions/write-knowledge-before-sync-after.md)).
- **Template placeholders count as empty,** because HTML comments are removed before checking. An untouched template therefore never passes.
- **The knowledge rules take an `archived` option,** so `specfold sync` re-checks an archived change with the same code.
- **Latitude is part of the brief (B5).** A brief's optional `Agent latitude` section is checked for known category ids, no hard-floor category in `decide` and no id in both lists ([specfold autonomy](/capabilities/specfold-autonomy.md)). B5 fails the change check, but the gate reports it as a `G13` warning until the next major.
- **Ready is checked here and marked here.** `--ready` adds R1-R7 to the usual findings: strict OpenSpec validation, a `Done when:` that names a command in backticks or a known scenario id, declared `x-depends-on` (an empty list counts, archived changes count), a recorded `x-base` that HEAD contains, a frame that resolves, no open or malformed `questions.md`, and no merge since `x-base` that touches what the plan covers. `--mark` writes `x-ready` only when everything passes, and computes `x-base` as the merge base with `origin/HEAD` or `origin/main` first when none is recorded, so marking a fresh change needs one command ([ready is an explicit marker](/decisions/explicit-ready-marker.md)).
- **A parked change is not ready.** R6 names the heading line of each open question, so `--mark` cannot mark a change that waits for the user ([specfold questions](/capabilities/specfold-questions.md)).
- **A stale plan is not ready (R7).** For a change that carries `x-ready` or is being marked and has no ticked task, R7 reports one error per path that a commit in `x-base..<default>` changed and the plan covers: a file a group owns outside the knowledge bundle, the main spec of a capability with a delta spec, or a concept in `knowledge.md`. Each error names the commits and why the path counts. Commits of the change and of its dependencies are skipped whole, `knowledge/**/index.md`, `knowledge/log.md` and the globs of `refresh.ignore` in `specfold.yaml` never count, and without `origin/HEAD` or `origin/main` R7 is one warning that it cannot check, which the text output prints as well ([a ready plan goes stale by overlap](/decisions/stale-plan-by-overlap.md)).
- **`--refresh` clears a stale plan.** With `--ready --mark`, it rewrites `x-base` to the current merge base and `x-ready` to the new actor and time, judging R4 and R7 against the new base. It refuses with exit 1 before the check while the recorded `x-base` is still the merge base, with a hint to merge the default branch first, and acts as `--mark` when no `x-base` is recorded.
- **The marker quotes its values.** `x-ready` stays a one-line flow map, but `by` and `at` are double-quoted: a plain `by: process:specfold-change` inside a flow map is valid YAML 1.2, but ruamel.yaml, which the common `check-yaml` pre-commit hook uses, rejects it. The CLI reads both forms (GitHub issue #120, change `fix-issue-findings`).

# Related

- [specfold tasks](/capabilities/specfold-tasks.md)
- [specfold schema](/capabilities/specfold-schema.md)
- [specfold CLI](/architecture/specfold-cli.md)
