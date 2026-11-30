# Proposal

## Why

A host should work through a queue of ready changes without the user ([add queue runner](/backlog/add-queue-runner.md)). Today `permissions` in `specfold.yaml` says what an attended agent may do outward, and `ask` there assumes somebody answers ([agent permissions declared in specfold.yaml](/decisions/agent-permissions.md)). An unattended run needs its own, stricter answer to "may I push, open, merge or close a PR?", enforced by the tools where they can, before the runner itself can be built. This change adds that profile; `add-queue-runner` follows and depends on it (brief Q1).

## What Changes

- A `permissions.unattended` block in `specfold.yaml` with the same seven actions and the same levels as `permissions`. Each unattended level must be at least as strict as the action's `permissions` level, and the push sub-action rule applies within the block. Without the block every action is `deny`; inside the block, an action that is not set is `deny` too. The key `unattended` is no action of `permissions`.
- A broken block (not a mapping, an unknown action or level, a looser level) is a settings error: the settings loader rejects it, so every command that loads the settings exits with 2 naming the key, and `specfold doctor` D2 fails with the same message.
- `specfold permissions sync` also renders the profile into `.claude/settings.unattended.json`, for `claude --settings`: `allow` actions into `permissions.allow`, `ask` and `deny` actions both into `permissions.deny`, because nobody can answer a prompt in an unattended run (brief Q3, Q5). It writes the file only when the Claude Code target applies, owns its patterns there as in `.claude/settings.json`, and keeps every other rule and key. `--check` and `--json` cover it. omp gets no extra file (Q5).
- New `specfold permissions show [--unattended] [--json]` prints each action's level and where it comes from (`specfold.yaml`, `default`, or `missing-block` for the unattended profile), so skills never parse `specfold.yaml` themselves (Q6).
- `specfold doctor` D8 also compares the profile with `.claude/settings.unattended.json`.
- `init` and `migrate install` report the new file when the sync writes it; the template documents the block in a comment.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `specfold-permissions`: the `permissions.unattended` profile with its defaults and errors, the rendered `.claude/settings.unattended.json` with its check and output, and the `permissions show` command.
- `specfold-doctor`: D2 reports an unattended setting error; D8 also covers `.claude/settings.unattended.json`.

## Impact

- Code: `tools/specfold/src/permissions/render.ts`, new `permissions/unattended.ts` and `permissions/show.ts`, `permissions/sync.ts`, `permissions/command.ts`, `repo.ts` (loader check), `doctor/checks.ts` (D8), `init/init.ts`, `init/command.ts` and `migrate/install.ts` (reporting the new file). `upgrade/skew.ts` needs no change: `permissions show` only reads, and `permissions sync` already counts as a write. `upgrade` already runs `permissions sync` as a follow-up, so upgraded repositories get the file then.
- Settings: `template/specfold.yaml` and the kit's `specfold.yaml` document the block in a comment; neither sets it, so both stay at `deny` for every unattended action.
- Generated: the bundles are rebuilt, `docs/commands.md` regenerated, the template manifest refreshed, and the kit commits its own `.claude/settings.unattended.json`. The file is committed, like `.claude/settings.json`, because the rules are team-wide; no `.gitignore` changes. It stays out of the install manifest and the template, as the rendered rules of `.claude/settings.json` do ([permission rules tracked in the manifest](/decisions/permission-rules-tracked-in-manifest.md), rejected).
- Docs: `docs/getting-started.md` (Agent permissions).
- Agent layer: none here. `AGENTS.md` keeps its rule for attended agents; `sf-run`, which reads `permissions show --unattended`, comes with `add-queue-runner`.
- No dependency changes. A repository without the block sees no change in attended runs.
