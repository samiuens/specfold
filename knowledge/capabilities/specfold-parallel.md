---
type: Capability
title: specfold parallel
description: Why the subagent limit and the change limit are personal settings in files git ignores, how slots follow from them, and how init and agents set them.
status: draft
spec: openspec/specs/specfold-parallel/spec.md
resource: ../../openspec/specs/specfold-parallel/spec.md
change: 2026-12-05-add-parallel-changes
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:05+01:00 }
sources:
  - id: proposal-2026-10-28-add-specfold-wt
    resource: ../../openspec/changes/archive/2026-10-28-add-specfold-wt/proposal.md
  - id: design-2026-10-28-add-specfold-wt
    resource: ../../openspec/changes/archive/2026-10-28-add-specfold-wt/design.md
  - id: proposal-2026-10-28-fix-upgrade-follow-ups
    resource: ../../openspec/changes/archive/2026-10-28-fix-upgrade-follow-ups/proposal.md
  - id: proposal-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/proposal.md
  - id: design-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
---

# Why

Parallel sessions and subagents multiply token use, and what is affordable depends on each person's subscription plan, not on the team. So the limit on subagents running at the same time is a personal setting: `specfold parallel set <n>` writes it to `.claude/settings.local.json` (`env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, which Claude Code reads) and to `.specfold/local.yaml` (`parallel.max_subagents`, for other tools), both ignored by git.

# Choices made while specifying and building

- **One source of truth per machine, shown with its source.** `parallel show` reads the environment variable first, then the local Claude Code settings, then `.specfold/local.yaml`; without any, Claude Code's own default (20) applies and the output says so.
- **Init asks nothing, agents ask once.** `specfold init` stays prompt-free ([specfold init](/capabilities/specfold-init.md)), so it sets 3 when no limit exists, or the value of `--max-subagents`; `sf-migrate` and the template README have the agent ask the user once and pass the number.
- **1 means sequential.** `parallel set 1` turns parallel work off; the orchestrator then runs task groups one after another, so the same breakdown works on every plan.
- **Edits keep the files' other content.** The JSON keeps its other keys, and the YAML is edited as a document, so comments survive and long lines stay unfolded: the `yaml` library would fold long lines at 80 characters by default, so every YAML rewrite in the CLI writes without folding (found in the sample app's upgrade to rc.2).
- **A second, personal limit for changes.** `parallel.max_changes` in `.specfold/local.yaml` (default 1) says how many changes run at once, and `parallel set --changes <n>` writes it. It is not written to Claude Code's settings, which have no such setting; a value that is not a positive whole number counts as 1.
- **Slots are half the subagent limit.** `slots = min(max_changes, floor(limit / 2))`, because the subagent limit counts runners and their implementers alike, so dividing by two leaves each runner at least one implementer. `parallel show` prints the slots and the implementers per runner, and says change runners need a limit of at least 2 when the limit is 1. `wt plan` shares the computation ([specfold wt](/capabilities/specfold-wt.md), [parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)).

# Related

- [specfold wt](/capabilities/specfold-wt.md)
