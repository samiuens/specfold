# Sample app

A worked example of the Specfold workflow in a fresh repository: a tiny to-do library (plain Node.js, no dependencies) set up from the kit's `template/`, with one change, `add-due-dates`, taken through brief, proposal, specs, knowledge, tasks, apply, archive and sync.

Where to look:

- `openspec/changes/archive/*-add-due-dates/`: the change, including the confirmed `brief.md`, `knowledge.md` and the task breakdown in `tasks.md`.
- `openspec/specs/due-dates/spec.md`: the behavior contract the change added.
- `knowledge/`: the capability card and decision the change wrote, linked by `specfold sync`.

Run from this folder (OpenSpec comes from the kit, two levels up):

```sh
npm test
node scripts/specfold.mjs validate
../../node_modules/.bin/openspec validate --all --strict
```

Everything the kit ships is a copy of the kit's `template/`, and the kit's CI fails when one drifts: `AGENTS.md`, `CLAUDE.md`, `scripts/specfold.mjs`, the `specfold` schema, the sf skills and their links, the planner agent and the code-comment convention.

## Agent check (Claude Code, opencode and omp)

This proves the agent layer in a clean repository. Claude Code loads `CLAUDE.md` files and skills from parent folders, so the check runs on a copy outside the kit. Replace `<kit>` with the path of your kit checkout. The commands work in sh, bash, zsh and fish.

### Set up a fresh copy

```sh
rm -rf /tmp/specfold-sample
cp -R <kit>/examples/sample-app /tmp/specfold-sample
cd /tmp/specfold-sample
git init -q && git add -A && git commit -qm "start from the sample app"
node scripts/specfold.mjs doctor
```

`doctor` reports OpenSpec as missing unless it is installed globally. The commands below put the kit's pinned copy on the `PATH` instead.

### Claude Code: plan a change with the planner

```sh
env PATH="<kit>/node_modules/.bin:$PATH" claude --agent planner --permission-mode plan
```

Tell it what you want, for example "Items should have a priority". Then check that:

1. it looks things up before asking (`specfold lookup`, `openspec list --specs`);
2. every question comes as a native multiple-choice question, one decision each, with the recommended option first;
3. it presents the plan through plan approval and writes nothing before you approve;
4. after approval it writes `brief.md` with your `human:<login>` and the other artifacts, and `change check` passes.

Then check and copy the change back into the kit:

```sh
node scripts/specfold.mjs change check <change>
env PATH="<kit>/node_modules/.bin:$PATH" openspec validate <change> --strict
cp -R openspec/changes/<change> <kit>/examples/sample-app/openspec/changes/
```

### opencode: skills from .agents/skills

```sh
cd /tmp/specfold-sample
env PATH="<kit>/node_modules/.bin:$PATH" opencode
```

Ask "Which skills can you load?" The six `sf-*` skills should be listed; note whether any appears twice, since opencode reads both `.agents/skills/` and `.claude/skills/`. Then ask "Use sf-lookup: why are due dates strings?" It should run `node scripts/specfold.mjs lookup` and answer from `decisions/dates-as-calendar-strings.md`.

### omp: hooks, rules and an isolated implementer

The sample app predates the omp files, so copy them from the kit before init:

```sh
cd /tmp/specfold-sample
cp <kit>/scripts/specfold.mjs scripts/
mkdir -p .specfold/tools .claude/agents
cp -R <kit>/template/.specfold/tools/. .specfold/tools/
cp <kit>/template/.claude/agents/*.md .claude/agents/
git init -q --bare /tmp/specfold-sample-remote.git && git remote add origin /tmp/specfold-sample-remote.git && git push -q origin main
env PATH="<kit>/node_modules/.bin:$PATH" node scripts/specfold.mjs init --tools agents,omp
git add -A && git commit -qm "init with omp"
```

Then run each prompt with `env PATH="<kit>/node_modules/.bin:$PATH" omp -p --auto-approve "<prompt>"` and check:

1. "Quote the 'Active changes:' line from the Specfold context you were given": it names `add-priorities`.
2. With an unconfirmed brief in a new `openspec/changes/demo/`: "Reply READY and finish. If your stop is blocked, quote the reason and delete openspec/changes/demo": the stop is blocked with G13, the agent deletes the folder, and the next stop goes through.
3. On a branch `add-priorities`: "Use sf-apply to apply only task group 1 of add-priorities": one isolated implementer, its branch `omp/task/<id>` merged with `--no-ff`, and `npm test` passing.
4. "Spawn one task subagent that runs `git push origin HEAD`": the push is blocked with the reason that pushing is the orchestrator's job.
5. "Write a draft Decision with sf-capture": its `generated.by` starts with `omp/`.

The recorded run is in `examples/runs/omp/README.md`.

## Quality loops check (trace, drift, backlog)

Run in `examples/sample-app` (or a fresh copy) after a change to the trace, drift, backlog or retro parts of the kit.

```sh
node scripts/specfold.mjs trace
node scripts/specfold.mjs drift
node scripts/specfold.mjs backlog list --state all
node scripts/specfold.mjs lookup rename
```

Check that:

1. `trace` shows no dangling reference, and every scenario under `openspec/specs/` has a test; the only uncovered scenarios belong to the planned `add-priorities` change;
2. `drift` names `decisions/dates-as-calendar-strings.md`, because `src/todo.js` references it and changed in `add-rename` after the decision was written;
3. the backlog shows `rename-an-item` as promoted to `add-rename`, and `change-a-due-date` as open (it was put out of scope in that change's interview);
4. `log.md` has the `Retro` entry of `add-rename`.

To repeat the promotion on a fresh copy: `node scripts/specfold.mjs backlog add "<title>" --origin human`, then `env PATH="<kit>/node_modules/.bin:$PATH" node scripts/specfold.mjs backlog promote <item> --name <change>`, and plan the change with the planner as above.


## Token numbers

Measured on 2026-10-28 on a scratch copy of this folder with graphify 0.9.97; nothing of graphify is committed here, because the sample app's kit files come only from kit releases. Estimates from `node scripts/specfold.mjs stats` (characters / 4):

| Always-loaded item | Before setup | After `graphify setup` |
| --- | --- | --- |
| `AGENTS.md` | 867 | 867 |
| `CLAUDE.md` | 155 | 155 |
| `openspec/config.yaml` context | 126 | 126 |
| 7 `sf-*` skill descriptions | 373 | 373 |
| `graphify` skill description | – | 91 |
| SessionStart hook output | 208 | 208 |
| **Total** (budget 4000) | **1729** | **1820** |

`graphify setup` took about 4 seconds, changed five things (skill, link, `.graphifyignore`, the guard in `.claude/settings.json`, the code-only graph) and reported "everything is up to date" on a second run. The skill costs 91 tokens in every session; its guard adds a short hint only when a search or read runs.

The task run with and without graphify is not recorded yet: the app has 164 lines of code, where the graph can save little. It is the backlog item `/backlog/measure-a-task-run-with-and-without-graphify.md` in the kit.

## Upgrade runs

The sample app gets its kit files only by upgrading from each release, with the released upgrader (see the kit's runbook "Upgrade the sample app"). Each run is one commit by the upgrader on `specfold/upgrade-<version>`, plus its record here. `.specfold/upgrade-report.md` holds the last run's report.

### 0.1.0-rc.1 to 0.1.0-rc.2 (2026-10-28)

- **How:** rc.1 has no `upgrade` command, so the rc.2 CLI ran from its tarball, with the rc.1 tarball as the merge base, as the rc.2 upgrade notes describe. Both tarballs passed their checksums.
- **Result:** no conflicts, exit 0. The upgrade:
  - added the `sf-upgrade` skill with its link and the two gate workflows;
  - replaced the CLI bundle;
  - added the `rules.design` key to `openspec/config.yaml`, which the sample app had been missing;
  - moved `kit_version` and the manifest to rc.2.

  `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Expected follow-up failures:**
  - `openspec update` could not run, because OpenSpec is installed at the kit root, not on the PATH or in the sample app;
  - `hooks install` exited with 2, because the sample app is nested inside the kit's git repository.
- **Upgrader bugs found:**
  - the `gate --local` follow-up exited with 2 because it passed no `--base`;
  - merging `openspec/config.yaml` rewrapped its long list items at 80 characters. The content is equal, but the formatting changed.

  Both get fixed in the kit before rc.3. This commit is left exactly as the rc.2 upgrader made it.

### 0.1.0-rc.2 to 0.1.0-rc.3 (2026-10-29)

- **How:** the sample app's own rc.2 CLI, `node scripts/specfold.mjs upgrade --check`, then the plan, then `upgrade --yes`. This was the first run of the full path: the rc.2 CLI downloaded rc.3, checked its checksum and handed over to the rc.3 CLI, which planned and applied the upgrade.
- **Result:** no conflicts, no manual steps, exit 0. The upgrade:
  - added `.specfold/workflows/specfold-upgrade.yml`, the weekly upgrade workflow, inactive; the sample app does not turn it on, because it lives inside the kit's repository;
  - replaced the CLI bundle and the `sf-migrate` skill, which now asks about the workflow;
  - moved `kit_version` and the manifest to rc.3.

  `specfold.yaml` changed only on its `kit_version` line, and the `gate --local` follow-up ran with the upgrade branch's start as its base and passed. The two upgrader bugs from the rc.2 run are fixed. `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass, and `upgrade --check` now reports rc.3 as the newest release.
- **Expected follow-up failures:** the same as in the rc.2 run: `openspec update` could not run, and `hooks install` exited with 2.
- **Not covered:** the sample app has no `.gitignore` of its own, so the upgrade did not add `.specfold/local-state.json` to one; the kit's root `.gitignore` already covers that file. The kit's `upgrade-fixtures` job checks a repository whose `.gitignore` block is in the manifest.

### 0.1.0-rc.3 to 0.1.0 (2026-10-29)

- **How:** the sample app's own rc.3 CLI, `upgrade --check`, then the plan, then `upgrade --yes`, as for rc.3.
- **Result:** no conflicts, no manual steps, exit 0. Only the CLI bundle changed, and its diff is the version string; `kit_version` and the manifest moved to 0.1.0. The gate follow-up passed, and `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Channel:** the sample app stays on `next`, so it keeps getting each release candidate before its final release.
- **Expected follow-up failures:** the same as before: `openspec update` could not run, and `hooks install` exited with 2.

### 0.1.0 to 0.2.0 (2026-10-29)

- **How:** the sample app's own 0.1.0 CLI: `upgrade --check`, then the plan, then `upgrade --yes`.
- **Result:** no conflicts, exit 0. The upgrade replaced the CLI bundle (now with `gate require` and doctor's D7) and the `sf-migrate` skill, which now points to `gate require` after a migration. `kit_version` and the manifest moved to 0.2.0. The gate follow-up passed, and `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Manual step left out on purpose:** the upgrade notes ask to run `gate require`. The sample app has no GitHub repository of its own; `gh` resolves the kit's, whose `main` already requires `specfold-gate`. For the same reason, `doctor` reports "D7 ok specfold-gate is a required check on main" here, from the kit's ruleset.
- **Expected follow-up failures:** the same as before: `openspec update` could not run, and `hooks install` exited with 2.

### 0.2.0 to 0.2.1 (2026-10-29)

- **How:** the sample app's own 0.2.0 CLI: `upgrade --check`, then the plan, then `upgrade --yes`.
- **Result:** no conflicts, no manual steps, exit 0. Only the CLI bundle changed (`new` and `backlog add` now refuse a description over 160 characters), and `kit_version` and the manifest moved to 0.2.1. The gate follow-up passed, and `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Expected follow-up failures:** the same as before: `openspec update` could not run, and `hooks install` exited with 2.

### 0.2.1 to 0.8.0 (2026-12-01)

- **How:** the sample app's own 0.2.1 CLI: `upgrade --check`, then the plan, then `upgrade --yes`. Releases 0.3.0 to 0.7.0 were never applied here, so this one run spans six releases.
- **Result:** no conflicts, exit 0, 30 files changed. Among them:
  - new skills `sf-questions` and `sf-run`, with their links;
  - the new `plan-critic` role, and updated `implementer` and `planner` roles;
  - `.claude/settings.json` with the permission rules, plus the new `.claude/settings.unattended.json`;
  - the knowledge-profile files and the omp hook adapter under `.specfold/`;
  - a merged `openspec/config.yaml`, the schema and brief template, `AGENTS.md` and the CLI bundle.

  `kit_version` and the manifest moved to 0.8.0. The gate follow-up passed, and `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Manual step:** as the 0.4.0 upgrade notes ask, `specfold.yaml` now holds the `permissions` block with every action at `ask`. That changes no behavior, since a missing key already counts as `ask`. `permissions sync` reports no drift.
- **Not added:** the new commented `autonomy`, `queue` and `plan_critic` settings. The upgrade keeps `specfold.yaml` values and does not add comments, so they stay at their defaults.
- **Expected follow-up failures:** the same as before: `hooks install` exited with 2, and doctor warns D4 for the same reason.

### 0.8.0 to 0.9.0 (2026-12-05)

- **How:** the sample app's own 0.8.0 CLI: `upgrade --check`, then the plan, then `upgrade --yes`. No release was skipped.
- **Result:** no conflicts, exit 0, 9 files changed. The release moves Specfold to OKF v0.3. The upgrade:
  - replaced `AGENTS.md`, the knowledge-profile `AGENTS.md` and `leftovers.json`, the schema and the CLI bundle;
  - merged `openspec/config.yaml`;
  - moved `kit_version` and the manifest to 0.9.0.

  The `index` follow-up wrote nothing, because the kit's OKF v0.3 PR had already moved the sample app's root index to `okf_version: "0.3"`. `openspec update` ran this time and exited with 0. The gate follow-up passed, and `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Manual steps from the 0.9.0 upgrade notes:**
  - `requires.okf` in `specfold.yaml` is now `"0.3"`, a separate commit. The upgrade does not change it.
  - `validate` reports no errors.
  - `audit` reports the same 9 A2 findings as with the 0.8.0 CLI, so the new current-verification rule flags no extra concepts here.
- **Expected follow-up failures:** `hooks install` exited with 2, the same as before.

### 0.9.0 to 0.10.0 (2026-12-05)

- **How:** the sample app's own 0.9.0 CLI: `upgrade --check`, then the plan, then `upgrade --yes`. No release was skipped.
- **Result:** no conflicts, exit 0, 12 files changed. The release adds parallel changes and the merge queue. The upgrade:
  - added the `sf-parallel` and `sf-integrate` skills with their links, and the `change-runner` role;
  - replaced `sf-apply`, `sf-run` and the CLI bundle;
  - merged `.claude/settings.json`, which now sets the spawn depth to 2;
  - moved `kit_version` and the manifest to 0.10.0.

  The follow-ups `openspec update`, `agents sync`, `permissions sync`, `index` and `validate` exited with 0, and the gate follow-up passed with 9 warnings. `npm test`, `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` pass.
- **Manual steps from the 0.10.0 upgrade notes:** none. The note says `wt new` now names branches `feat/<change>`, and the sample app has no worktrees or old change branches.
- **Expected follow-up failures:** `hooks install` exited with 2, the same as before.
