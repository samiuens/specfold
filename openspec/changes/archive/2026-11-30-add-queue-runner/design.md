# Design

## Context

`tasks/progress-command.ts` computes the state of every active change (`changeRows`: `parked`, `done`, `in-progress`, `needs-refresh`, `ready`, `planning`, running `checkChangeReady` only for unparked changes marked `x-ready`) and the `status --ready` order (`readyOrder`: Kahn's algorithm over the active entries of `x-depends-on`, ties by name). Both are module-private; a row keeps only the failing rule ids, not the R7 paths. `checkRefresh` in `change/refresh.ts` reports one `R7` error per path, with the path as the finding's `file`.

`loadConfig` in `repo.ts` throws an `EnvError` (exit 2) for every broken setting, and `doctor` D2 is `loadConfig` in a `try`. `upgrade/skew.ts` lists the writing commands in `WRITES`; every other command counts as read-only. `profile.ts` leaves `sf-plan`, `sf-apply` and `sf-sync` out of the knowledge profile because they only serve OpenSpec. `sf-apply` is the attended orchestrator; it asks the user at merges with conflicts, for assumptions with effect `ask`, for split proposals that change scope, and before pushing. The unattended profile is read with `permissions show --unattended --json` (`{ ok, unattended, actions: [{ action, level, source }], problems }`).

## Goals / Non-Goals

**Goals:**
- One computation of change states and the ready order, shared by `status` and `next`, so both count the same queue.
- The CLI decides only what comes next and records one claim; everything that touches branches, agents and GitHub stays in `sf-run` (brief Q1).
- Every place where an attended skill would ask the user has a defined unattended outcome in `sf-run`: act, skip, or park.

**Non-Goals:**
- The CLI starting agents, fetching, switching branches or calling `gh` (out of scope).
- Enforcing the water marks (out of scope); a hint never changes an exit code.
- Several runners (backlog). `next` reads the working tree of this checkout; the remote branch check of Q12 is a skip, not a claim.
- An omp role for the planner: the planner is not generated for omp, so `.omp/agents/` does not change.

## Decisions

### Settings (`repo.ts`, brief Q10)

- `Config` gains `queue: { low: number; high: number }`, read by a `queueSetting(value)` helper next to `releaseSource`, checked after the `permissions.unattended` check. Every `Config` literal in the tests (`repo.test.ts`, `change-knowledge.test.ts`) gains `queue: { low: 2, high: 8 }`. Alternative: reading `queue` raw in each command, as the permissions are read; rejected, because `status` and `next` both need the checked numbers and the loader is where every other number is checked.
- `undefined` or `null` (a bare `queue:` line) gives the defaults 2 and 8; a missing key gives its default. Unknown keys under `queue` are ignored, as under every other block. Errors, each an `EnvError`, first one wins:
  - not a mapping: `specfold.yaml: 'queue' must be a mapping with low and high`
  - not a non-negative integer: `specfold.yaml: 'queue.<key>' must be a non-negative integer, not <value>`, `<value>` as `JSON.stringify` prints it (`-1`, `"two"`, `1.5`); `low` is checked before `high`
  - `low` above `high`: `specfold.yaml: 'queue.low' (<low>) must be at most 'queue.high' (<high>)`, with the defaults filled in for a key that is not set
- `positiveInt` is not reused: 0 is a valid water mark. D2 needs no code change; it reports the loader's message.

### Shared states (`tasks/states.ts`)

- `readTasks`, `ChangeState`, `ChangeRow`, `changeRows` and `readyOrder` move from `progress-command.ts` into a new `tasks/states.ts`, exported, unchanged except that `ChangeRow` gains `refreshPaths: string[]`: the `file` of each `R7` error of a `needs-refresh` change, in finding order without duplicates, and `[]` for every other state. `status` and `next` import them from there. Alternative: exporting them from `progress-command.ts`; rejected, because `next` would then import a command module for its helpers.

### Water-mark hint (`queue/hint.ts`, brief Q3)

- `QueueSummary = { ready: number; low: number; high: number; hint: "low" | "high" | null }`; `queueSummary(config, ready)` sets `hint` to `low` when `ready < low`, `high` when `ready >= high`, else null. Since `low <= high`, at most one applies.
- `hintLine(summary)` returns `hint: <n> ready, below queue.low <low>: plan more changes`, `hint: <n> ready, at or above queue.high <high>: stop planning`, or `undefined`.
- The count is the length of `readyOrder(...)`, so it includes ready changes that wait for a dependency or are skipped for a branch; the hint says how much is planned, not how much can start.

### Status (`progress-command.ts`)

- `status` without a change and `status --ready` compute the rows once, then the summary from the ready order. Text: their current output, then the hint line when there is one, so `no active changes` and `no ready changes` are followed by it too. JSON: `{ changes, queue }` for both, `queue` being the `QueueSummary`. `status <change>` and `resume` are unchanged. The exact-text assertions in `tasks-progress.test.ts` and `status-states.test.ts` gain the hint line, and `{ changes: [] }` becomes `{ changes: [], queue: {...} }`.

### Claim file (`queue/claim.ts`, brief Q8)

- `RUN_FILE = ".specfold/run.json"`, under the directory holding `specfold.yaml`. Format, two-space indented with a trailing newline:

  ```json
  {
    "change": "add-export",
    "branch": "feat/add-export",
    "started_at": "2026-11-30T20:00:00+01:00"
  }
  ```

  `started_at` comes from `isoWithOffset(new Date())` (`new/command.ts`). Keys are snake_case, as in `.specfold/local-state.json`.
- `readClaim(root)`: `undefined` without the file; the claim when the file is a JSON object whose `change`, `branch` and `started_at` are strings (other keys ignored); otherwise `EnvError(".specfold/run.json is not a valid claim (change, branch and started_at must be strings); clear it with specfold next --release")`.
- `writeClaim(root, claim)` creates `.specfold/` when missing. `releaseClaim(root)` returns `{ released: string | null, found: boolean }`: no file gives `found: false`; a file is always deleted, `released` being its `change` when it was valid, else null.

### The pick (`queue/next.ts`, brief Q4, Q7, Q12)

- `pickNext(config, cwd, claim)` returns `{ action, change, reason, queue }`:
  1. Rows and ready order from `tasks/states.ts`, the summary from them. They are computed with a claim too, for the queue count.
  2. A claim: `resume`, the claimed change, reason `claimed on <branch> since <started_at>`. The CLI does not look at the change's state: after a crash the work lives on the claimed branch, which may not be checked out. `sf-run` decides what resuming means (see below).
  3. Each row in state `needs-refresh`, in name order (`activeChangeNames` is sorted), unless `takenBranch(root, "plan/<change>")` finds a branch: `park`, reason `needs refresh; R7 paths: <refreshPaths joined by ", ">`.
  4. Each entry of the ready order: one with unarchived dependencies (the order's `dependsOn` is non-empty) is noted as `<change> waits for <deps joined by ", ">`; one for which `takenBranch(root, "feat/<change>")` finds a branch is noted as `<change> has branch <ref>`; the first other one is `run`, reason `first ready change with every dependency archived`.
  5. `none`, change null, reason `no ready changes` when the ready order is empty, else `no ready change can start: <notes joined by "; ">`.
- `takenBranch(root, name)` returns `name` when `git rev-parse --verify --quiet refs/heads/<name>` succeeds, else `origin/<name>` when `refs/remotes/origin/<name>` does, else `undefined`, through `gitSucceeds`; outside a git repository both fail, so nothing is skipped. The CLI never fetches; `sf-run` fetches before each pick.

### Command (`queue/command.ts`)

- Registered as `next`, summary `name the next change for an unattended run; --claim records it, --release clears it`, usage `specfold next [--claim | --release] [--json]`, options `claim`, `release`, `json` (booleans). `commands.ts` imports it.
- Usage errors (exit 2): `unexpected argument '<arg>'` for any positional; `--claim and --release exclude each other`.
- `--release`: `releaseClaim`, then text `released <change>`, `released a malformed .specfold/run.json` or `no claim to release`; JSON `{ "ok": true, "released": <change or null> }`. It picks nothing.
- Otherwise: `readClaim` (a malformed file stops here with exit 2), `pickNext`, and with `--claim` and action `run`, `writeClaim` with branch `feat/<change>`. Text, one item per line:

  ```
  run add-export
  claimed add-export on feat/add-export
  reason: first ready change with every dependency archived
  queue: 3 ready (low 2, high 8)
  ```

  The first line is `<action> <change>`, or `none`; the `claimed` line only after a write; the hint line last when there is one. JSON: `{ "ok": true, "action", "change", "reason", "queue": { "ready", "low", "high", "hint" } }`, exactly the brief's shape (Q7); a claim adds no key, because `sf-run` asked for it and the action `run` says it happened. The R7 paths of a `park` are in `reason` for the same reason. Exit 0 for every action.
- `upgrade/skew.ts`: `next: (_p, v) => v.claim === true || v.release === true`.

### Knowledge profile (`profile.ts`)

- `.agents/skills/sf-run/` joins `KNOWLEDGE_EXCLUDED`: the skill runs `sf-apply` and OpenSpec's archive, which that profile does not have. `KNOWLEDGE_SKILLS` in `migrate-profile.test.ts` lists installed skills and stays as it is; `profile-setting.test.ts` adds `sf-run` to its path list.

### Ignore and settings files

- `template/.gitignore` and the kit's `.gitignore` gain, after the `.specfold/local-state.json` entry:

  ```
  # the change an unattended run is working on (specfold next --claim)
  .specfold/run.json
  ```

- `template/specfold.yaml` and the kit's `specfold.yaml` gain, after the `refresh` block, a commented block that sets nothing:

  ```
  # Water marks for the queue of ready changes (specfold status, specfold next, sf-run): below low,
  # plan more; at or above high, stop planning. Hints only; defaults low 2, high 8.
  # queue:
  #   low: 2
  #   high: 8
  ```

### `sf-run` skill (brief Q1, Q5, Q6, Q12, Q15)

New `template/.agents/skills/sf-run/SKILL.md`, copied to `.agents/skills/sf-run/`; one file, no references. Frontmatter `name: sf-run` and a description of at most 240 characters (the 60-token skill budget), for example: `Work the queue of ready changes without the user: specfold next picks each change, sf-apply implements it on feat/<change>, then verify, archive, sync, and push, PR and merge as permissions.unattended allows.` Sections and their content:

- **Start.** Run it in a main session started for unattended work; in Claude Code with `claude --settings .claude/settings.unattended.json`. The user may give a limit (`--max <n>`, or "at most n changes"); without one there is none. Once at the start: read `node scripts/specfold.mjs permissions show --unattended --json` (stop with its problems when `ok` is false) and `node scripts/specfold.mjs autonomy show`; find the default branch as `git symbolic-ref --short refs/remotes/origin/HEAD`, else `origin/main`, the branch name being the part after `origin/`.
- **Unattended rules.** Nobody answers, so every point where `sf-apply` or `AGENTS.md` would ask the user parks instead: an assumption or `PARKED` group with effect `ask` is recorded with `questions add` under its category, as for effect `park`; a split proposal that changes scope parks with category `scope`. Outward actions follow the unattended levels: `allow` is done, `deny` is skipped with every action after it, and `ask` for `push` or `open-pr` parks the change with category `permissions` before archive (an archived change can no longer park). `merge-pr` other than `allow` leaves the PR open for the user. Never force-push, never push tags, never close a PR, never commit to the default branch.
- **Loop.**
  1. `git fetch origin`.
  2. `node scripts/specfold.mjs next --json`. On `resume`, go to Resume.
  3. Require a clean tree (`git status --porcelain` prints nothing), then `git switch <default>` and `git merge --ff-only origin/<default>`. If any of the three fails, stop the run and report it.
  4. `node scripts/specfold.mjs next --claim --json`: `none` stops the run; `park` goes to Park a stale plan; `run` goes to Run.

  Any `specfold next` call of the run (with or without `--claim`, and `--release`) that exits with 2, such as for a malformed claim, a broken setting or a CLI older than the repository's kit, stops the run (Q15): leave `.specfold/run.json` as it is, never release or delete it, and report the command's stderr. The user fixes the cause, by hand with `specfold next --release` when the claim is the problem.
- **Park a stale plan** (action `park`, Q4, Q12): `git switch -c plan/<change>`; `node scripts/specfold.mjs questions add <change> --category scope --question "<change> needs a refresh: <the R7 paths from reason> changed on <default> since its x-base. Refresh the plan with sf-plan?" --option "refresh the plan" --option "drop the change" --recommendation "refresh the plan"`; commit `questions.md`; `git push -u origin plan/<change>` only when `push` is `allow`; no PR; `git switch <default>`; back to step 1. It holds no claim and does not count toward the limit.
- **Run** (action `run`):
  1. `git switch -c feat/<change>` from the default branch.
  2. Work the change as `sf-apply` does (dispatch, collect, merge, split, assumptions and parked questions), under the unattended rules. Merge conflicts in `knowledge/**/index.md` (regenerate) and `knowledge/log.md` (union) are resolved as there; any other conflict: `git merge --abort` and park with category `scope`, naming the conflicting paths and the group (Q6). When nothing can be dispatched because the change parked, go to Park.
  3. Verify with a `verifier`. On `FINDINGS`, send them to the owning groups as `sf-apply` step 8 does and verify again; after the second fix round, open findings park the change with category `scope`, the question listing them (Q6).
  4. Check the outward actions the run would reach: an `ask` for `push` or `open-pr` parks with category `permissions`, naming the action and `feat/<change>`. When `merge-pr` is `allow`, find the merge method (Q13): `gh repo view --json rebaseMergeAllowed,squashMergeAllowed,mergeCommitAllowed`, the first allowed of `--rebase`, `--squash` and `--merge`; when none is allowed, park with category `permissions`, naming `merge-pr` and that the repository allows no merge method. The check comes before archive because an archived change can no longer park.
  5. Archive (`openspec archive <change> --yes`) and commit; start `knowledge-curator` to run `sf-sync` without its retro; then log the retro as skipped: `node scripts/specfold.mjs log add --kind Retro "<change>: retro skipped (unattended)"`, and commit (Q5).
  6. Finish: `push` `allow` runs `git push -u origin feat/<change>`; `open-pr` `allow` runs `gh pr create --base <default> --head feat/<change>` with the title and body the repository's PR template asks for, the `## Assumptions` section from `assumptions list <change> --markdown` and the template's `Assumptions:` line filled, as `sf-apply` does, plus a line that `sf-run` made it unattended; `merge-pr` `allow` waits with `gh pr checks <pr> --watch --fail-fast` and, when it exits 0, runs `gh pr merge <pr>` with the method found in step 4, adding `--delete-branch` only when `delete-remote-branch` is `allow`. Failing checks or a refused merge leave the PR open; so does a resumed run whose method check now finds no allowed method, because the change is already archived.
  7. `node scripts/specfold.mjs next --release`, count the change, `git switch <default>`, and stop when the limit is reached; else back to step 1.
- **Park** (any park during a run): commit `questions.md` and `assumptions.md` on `feat/<change>`, push it only when `push` is `allow`, open no PR, then step 7 of Run. The branch keeps the change out of the queue (Q12) until the user answers on it and finishes it, or deletes it.
- **Resume** (action `resume`, change and branch from the claim):
  - The branch exists when `feat/<change>` exists locally or as `origin/feat/<change>` (Q15). Then `git switch feat/<change>`, which creates a local branch tracking the remote one when only that exists; stop the run when the switch fails. Never start a fresh branch from the default branch while either exists. Only when neither exists: `git switch <default>`, `git merge --ff-only origin/<default>` and `git switch -c feat/<change>`, then Run from its step 2.
  - The change is active and parked (`node scripts/specfold.mjs status` shows `parked`): Park.
  - The change is active otherwise: Run from step 2; `sf-apply` starts at the first open group (`status <change>`), and verify follows when every task is done.
  - The change is archived on the branch (`openspec/changes/archive/<date>-<change>/` exists): Run from step 5 at the first step not done yet: sync and retro when `knowledge/log.md` has no `<change>: retro skipped (unattended)` entry, then Finish, skipping a push when `origin/<branch>` is up to date and a PR when `gh pr view <branch>` finds one.
  - The change is neither active nor archived on the branch: `next --release`, report it, back to step 1.
- **Report** at the end: each change with its outcome (merged, PR open with its URL, branch kept local, parked with its question ids), each stale plan parked on `plan/<change>`, the last `queue` hint from `next`, and `node scripts/specfold.mjs questions list` when it lists anything.
- **Rules:** only the main session runs this skill and spawns subagents; subagents return summaries; packets are passed verbatim, as in `sf-apply`.

### `sf-plan` and `planner` (brief Q3, Q9, Q12, Q14, Q15)

Both copies of each file change the same way (`template/` and the kit).

- **High-water warning.** `sf-plan` gains a step before the interview, the planner a sentence in its step 1: run `node scripts/specfold.mjs status --ready --json`; when `queue.hint` is `high`, tell the user that `<ready>` changes are ready, at or above `queue.high` (`<high>`), so the queue may not need more plans, and continue. It never stops the planning.
- **Plan PR offer.** After the change is marked ready (`sf-plan` step 6, planner step 7), offer a plan PR: ask the user once, naming both actions (push `plan/<change>` and open a PR). On yes: when HEAD is not `plan/<change>`, `git switch plan/<change>` if that branch exists locally or as `origin/plan/<change>` (Q15), else `git switch -c plan/<change>`; commit `openspec/changes/<change>/` following the repository's commit convention, then `git push -u origin plan/<change>` and `gh pr create --base <default> --head plan/<change>`, each only when its `permissions` level is not `deny`; the yes to the offer is the answer for an `ask` level. With `deny`, report that the branch stays local. The plan joins the queue when this PR merges (Q2).
- **Refresh on an existing `plan/<change>`.** A branch `plan/<change>` (local, else `origin/plan/<change>`) counts as an unattended run's park only when `openspec/changes/<change>/questions.md` on that branch holds an open question (a section whose `answer` is `null`); otherwise the refresh simply runs on that existing branch (Q15). `sf-plan`'s refresh section gains a first step: when the branch exists, `git switch plan/<change>`; when `node scripts/specfold.mjs questions list <change>` then lists an open question, answer it with the `sf-questions` skill before the refresh. The planner keeps plan mode read-only (Q14): in plan mode it reads the file with `git show <ref>:openspec/changes/<change>/questions.md` (`<ref>` being `plan/<change>` or `origin/plan/<change>`) and, when it holds an open question, asks it with `AskUserQuestion` together with the review of the R7 paths; after `ExitPlanMode`, it runs `git switch plan/<change>` and records the answer with the `sf-questions` skill, before merging the default branch. Both refresh sections end with the plan-PR offer as above.
- **Next step.** The planner's report names both ways on: `/opsx:apply <name>` in a new session, or, once the plan PR has merged, an unattended run with `sf-run`.

### Docs and generated files

- `docs/workflow.md` gains a section "Unattended runs" before "Working in parallel": the queue on the default branch and the plan PR, `specfold next` and its four actions, the claim, the branch skips, the water marks with their defaults, `sf-run`'s loop and park rules, and starting it with `claude --settings .claude/settings.unattended.json`. It says that plain `next` only reads while `--claim` and `--release` write `.specfold/run.json`, and that every action exits with 0 while a malformed claim, a broken setting or a too-old CLI exits with 2.
- The build group rebuilds both bundles, regenerates `docs/commands.md`, refreshes `template/.specfold/manifest.json` (`npx vitest run test/template-manifest.test.ts -u`), and runs `agents sync` in the kit and in `template/`, which link `sf-run` into `.claude/skills/` and `template/.claude/skills/`; `.omp/agents/` stays unchanged because the planner is not generated for omp.
- Unchanged: `scripts/check-skills.mjs` (its rules are generic), `tools/specfold/upgrade-fixtures.mjs` (upgrade writes no new file; `.specfold/run.json` is never written by it), `template/openspec/config.yaml` and the knowledge-profile snapshot.

## Risks / Trade-offs

- [`next` reads the working tree, so a run on a stale default branch picks from an old queue] → `sf-run` fetches and fast-forwards before every claim; the CLI never fetches, as R7 does not.
- [A change run without merge permission stays `ready` on the default branch] → its `feat/<change>` branch keeps it out of the queue (Q12); deleting the branch hands it back.
- [A squash merge folds the change's commits into one, and the `Task:` trailers R7 and T11 read survive only as far as the squash message keeps them] → accepted (Q13): the repository's own merge settings decide, with rebase preferred because it keeps every commit.
- [Deleting `plan/<change>` after a plan PR merges is not required, and a leftover branch skips only a later `needs-refresh` state of the same change] → accepted; `next`'s `none` reason does not list skipped stale plans, `status` still shows them as `needs-refresh`.
- [The status hint appears in every repository, also without a runner, because the default `low` is 2] → accepted by Q3 and Q10; `queue.low: 0` turns the low hint off.
- [A permission mode that prompts stalls an unattended Claude Code session] → the docs and the skill name `--settings .claude/settings.unattended.json`; choosing a non-prompting permission mode stays the user's, outside the kit.
- [`next` runs the ready check for every marked change, twice per loop pass] → accepted; it is what `status` costs today.

## Migration Plan

None needed: without a `queue` block the defaults apply, `.specfold/run.json` appears only after a `next --claim`, and `upgrade` merges the new `.gitignore` line into the managed block. Repositories get `sf-run` and the changed `sf-plan` on their next upgrade.

## Commitments

none
