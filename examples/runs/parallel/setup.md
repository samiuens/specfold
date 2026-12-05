# Parallel run: setup and planning

Setup of the recorded run of `add-parallel-changes` (tasks 16.1 and 16.2), done on 2026-12-05 in the main session with the user. The run itself is in [README.md](README.md).

## Repository

- **Copy:** `examples/sample-app` copied to `/home/smi/repos/specfold-parallel-run`, outside the kit, with `git init -b main`.
- **Payload of this branch:** the template's `scripts/specfold.mjs`, `.agents/skills/` (with `sf-parallel` and `sf-integrate`) and `.claude/agents/` (with `change-runner`) copied over the sample app's kit 0.9.0 files; `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` set to `2` in `.claude/settings.json`; `specfold agents sync` linked the two new skills into `.claude/skills/`.
- **Remote:** a bare local repository, `/home/smi/repos/specfold-parallel-run.git`, as `origin`, with `git remote set-head origin main`. Rebase, push and fetch run for real; there is no GitHub, so pull requests and merges are local `--ff-only` merges into `main`, pushed to `origin`, and recorded as such (the user's choice).
- **Ignore file:** the sample app has no `.gitignore` (see the omp run), so the template's `.gitignore` was added, plus `.specfold/hooks/` and `node_modules/`.
- **Toolchain:** the kit's `flake.nix`, `flake.lock` and `.envrc` (`use flake`, `layout node`) were copied in and committed, so a session started in the copy gets Node 22, git and gh from the devShell. The sample app expects OpenSpec two folders up in the kit, so `@fission-ai/openspec` 1.15.0 (the kit's pin) became a devDependency of the copy. In a clean environment the devShell gives Node 22.23.5 and OpenSpec 1.15.0 from `node_modules/.bin`, `doctor` reports D3 ok and `npm test` passes. The user runs `direnv allow` once in the copy.
- **Checks:** `specfold hooks install`; `specfold doctor` reports no errors. `specfold parallel set --changes 2`, then `parallel show` (with the environment's depth override unset):

  ```
  subagent limit: not set, so the tool's default applies (Claude Code: 20)
  change limit: 2 (from .specfold/local.yaml)
  spawn depth: 2 (from .claude/settings.json)
  slots: 2, 9 implementers per change runner
  load: 18 implementers at once
  ```

## Plan

Three small changes, each with a short brief the user approved in one answer, written by a spec writer, reviewed together by one plan critic, revised, and approved as task breakdowns:

| Change | Group 1 owns | Knowledge group owns | `x-depends-on` |
| --- | --- | --- | --- |
| `add-priorities` | `src/priority.js`, `test/priority.test.js` | `capabilities/priorities.md`, `decisions/priorities-beside-the-item.md` | `[]` |
| `add-tags` | `src/tags.js`, `test/tags.test.js` | `capabilities/tags.md`, `decisions/tags-as-lowercase-words.md` | `[]` |
| `add-tag-filter` | `src/tag-filter.js`, `test/tag-filter.test.js` | `capabilities/tag-filter.md` | `[add-tags]` |

`add-priorities` and `add-tags` run in parallel; both add a decision concept, so the second to integrate meets a conflict in `knowledge/decisions/index.md` (and `knowledge/capabilities/index.md`, `knowledge/log.md`). `add-tag-filter` imports `normalizeTag` from `src/tags.js`, so it can only start after `add-tags` merged.

Each plan was committed on `plan/<change>` and merged into `main` with `--no-ff`, standing in for a merged plan PR, so `wt new` finds the change on `origin/main` (Q29).

```
$ node scripts/specfold.mjs status --ready
add-priorities
add-tags
add-tag-filter  after add-tags
$ node scripts/specfold.mjs wt plan --ready
batch 1: add-priorities, add-tags
skipped add-tag-filter: waits for add-tags
wt plan: 2 active changes in 1 batch, 2 slots (parallel.max_changes 2, subagent limit 20)
```

## Findings while setting up

- **The pre-push gate blocks plan-only pushes.** Pushing the three merged plans to `origin` failed in the copy's `pre-push` hook with G15 (27 scenarios without a test reference): the known backlog item `g15-blocks-plan-only-prs`. With the user's approval the copy's `main` was pushed once with `--no-verify`.
- **The plan critic found two packet gaps:** a task packet names neither the change's `x-depends-on` (an implementer of `add-tag-filter` would not know that `src/tags.js` must exist) nor the ops of `knowledge.md` (the knowledge group's task only says "listed in `knowledge.md`"). The demo works around both in the task text.
- **The sample app held an old, unfinished `add-priorities` folder** (a `priority` field on the item); the spec writer replaced it to match the approved brief.
- **This session could not drive the run.** It was started with spawn depth 1 (the kit's settings before this change), and Claude Code reads the setting at session start, so the run needs a new session in the copy.
