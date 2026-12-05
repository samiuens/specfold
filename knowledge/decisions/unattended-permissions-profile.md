---
type: Decision
title: An unattended permissions profile that only tightens
description: Unattended runs get their own permissions block that only tightens; missing means deny, ask renders as deny, skills read it via permissions show.
status: draft
decision: accepted
change: 2026-11-30-add-unattended-permissions
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:41+01:00 }
sources:
  - id: brief-2026-11-30-add-unattended-permissions
    resource: ../../openspec/changes/archive/2026-11-30-add-unattended-permissions/brief.md
  - id: design-2026-11-30-add-unattended-permissions
    resource: ../../openspec/changes/archive/2026-11-30-add-unattended-permissions/design.md
---

# Decision

What an unattended run may do outward is set in a `permissions.unattended` block of `specfold.yaml`, with the same actions and levels as `permissions`. Each level may only be as strict as the attended one or stricter; a looser level is a settings error. Decided by the maintainer on 2026-11-30 (change `add-unattended-permissions`, brief Q2-Q7).

- **Missing means `deny`.** Without the block, or with a bare `unattended:` line, every action is `deny`; inside a block, `{}` included, an action that is not set is `deny` too. An unattended run does nothing outward until the user opts in by setting an action, and branches stay local.
- **`ask` parks.** Nobody can answer a prompt, so a change that hits an `ask` action parks.
- **Rendered for `claude --settings`.** `permissions sync` also writes `.claude/settings.unattended.json`: `allow` actions as allow rules, `ask` and `deny` actions both as deny rules. A run started with `claude --settings .claude/settings.unattended.json` gets these rules on top of the project's ([Claude Code](/references/claude-code.md), Permissions). The file is committed, like `.claude/settings.json`, because the profile is team-wide. omp gets no extra file; there the `sf-run` check of `add-queue-runner` is the guard.
- **Read through the CLI.** `specfold permissions show [--unattended] [--json]` prints each action's level and its source (`specfold.yaml`, `default` or `missing-block`); skills never parse `specfold.yaml` themselves.
- **A broken block is a settings error.** The settings loader rejects it for every command with exit 2, like the other settings, and `doctor` D2 reports it. One resolver (`permissions/unattended.ts`) serves the loader, the sync, D8 and `permissions show`, so all four agree on every level and error ([specfold permissions sync](/capabilities/specfold-permissions.md)).
- **Outward checks come before archive at the queue turn.** In a parallel run, `sf-run`'s checks (push, open-pr, the merge method and a needed force-push) run in integrate mode before the change is archived; any that would park, park the still active change, so a parked change never sits archived on a branch. Attended change runners read the normal profile and report `merge_method: none` for `merge-pr: ask`; the orchestrator or `sf-integrate` then asks for the merge ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)).

# Why

A queue runner works through ready changes while nobody watches ([add queue runner](/backlog/add-queue-runner.md)). The attended levels assume a user who answers `ask`, so they cannot say what such a run may do. A second block next to them keeps both in one place, and the tightening rule means opting in to unattended runs never grants more than an attended agent already has ([agent permissions](/decisions/agent-permissions.md)).

# Considered options

- **A top-level key instead of `permissions.unattended`:** rejected; the profile takes the same actions and is compared with `permissions`, so it lives inside it.
- **An unset action in the block counts as `ask`, as under `permissions`:** rejected; under an attended `deny`, a key the user never wrote would be a tightening error.
- **An unset action inherits its attended level:** rejected; adding a block for one action would silently allow every action that is `allow` for attended agents.
- **Rendering `ask` as an ask rule:** rejected; the prompt would wait for a user who is not there.
- **Rendering deny rules only:** rejected; the file would not show which actions a run may take. Allow rules never loosen `.claude/settings.json`, because deny and ask rules from any source beat allow rules, and an unattended `allow` implies an attended `allow`.
- **An omp settings file for the profile:** out of scope (brief Q5).
- **Reporting a broken block as a sync problem with exit 1:** rejected; every other broken setting is a loader error, so the block follows them (brief Q7). An invalid attended `permissions` value stays a sync problem, as specified before.
- **A `Config.unattended` field:** rejected; the attended levels are not in `Config` either, and it would hold only half of the permissions while changing every `Config` literal in the tests.
- **Shipping the rendered file in the template and tracking it in the manifest:** rejected; `init`, `migrate install` and the `upgrade` follow-up create it through the sync, as the rendered rules of `.claude/settings.json` are left to the sync ([permission rules tracked in the manifest](/decisions/permission-rules-tracked-in-manifest.md)). The template and the kit's `specfold.yaml` only gain a commented example.

# Related

- [Agent permissions declared in specfold.yaml](/decisions/agent-permissions.md)
- [specfold permissions sync](/capabilities/specfold-permissions.md)
- [specfold doctor](/capabilities/specfold-doctor.md)
- [Several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md)
