# Workflow

Every behavior change goes through one loop: **plan, apply, check, archive, sync**. The knowledge bundle explains why and what; the specs say how the software must behave; a change edits both together. Commands are listed in the [command reference](commands.md).

## The two halves

- **Knowledge** (`knowledge/`): one concept per Markdown file with frontmatter. Concepts are decisions, terms, business rules, components, runbooks and the like, in folders by section. Agents write `status: draft`; only humans mark a concept verified (`specfold verify <path>`). Knowledge never holds SHALL or MUST sentences.
- **Specs** (`openspec/specs/`): one folder per capability, with requirements and scenarios. They are the contract that tests cite (`// spec: <capability>#<scenario>`).

Agents look things up in this order: `specfold lookup <words>` for knowledge, then the code graph if one is installed, then `openspec show <spec>`, and raw search last.

## 1. Plan

A change is a folder `openspec/changes/<change>/` with the artifacts of the `specfold` schema:

| Artifact | What it holds |
| --- | --- |
| `brief.md` | the wish, every decision with its answer and source, what is out of scope, and the user's confirmation (`confirmed_by: human:<login>`) |
| `proposal.md` | why, what changes, which capabilities are new or modified |
| `specs/<capability>/spec.md` | the spec deltas: added, modified and removed requirements |
| `design.md` | only when needed: decisions, risks, commitments made for later |
| `knowledge.md` | the knowledge delta: concepts to create, update or deprecate |
| `tasks.md` | task groups, each with its files, dependencies, scenarios and agent |

**The planning interview** comes first. The agent grounds itself in knowledge and specs, then asks every open decision in its native question UI, one decision per question and the recommended option first. Nothing is written before you approve. In Claude Code, run it as `claude --agent planner --permission-mode plan`, and the plan goes through plan approval. Elsewhere, use the `sf-plan` skill.

**The plan critic** reviews the plan before the change is marked ready. After the artifacts are written and their checks pass, the planner and `sf-plan` start a read-only `plan-critic` subagent on another model. It reviews the brief, specs and `tasks.md` for missing scenarios, hidden assumptions, overlapping file ownership, groups that cannot really run in parallel, groups too big for one subagent, tasks without a checkable `Done when:` and undeclared dependencies between groups, and it dry-runs every group's `specfold tasks packet` to check that the packet alone is enough and to list each decision an implementer would have to take, with its autonomy category. The planner applies the findings that need no decision itself, asks you every open decision as an interview question and records the answer in the brief's Decisions table (or "let agents decide" in its `Agent latitude`). The critic then runs again on the revised artifacts, at most 2 rounds in total; when findings remain after that, you choose once between marking the change ready as it stands and revising it as you say. Refreshing a stale change runs the same review on the revised artifacts before `--ready --mark --refresh`. The critic only advises: nothing records its verdict. `plan_critic: false` in `specfold.yaml` turns it off to save its cost. Tools without subagents run the same checklist in the session and say so.

**Changes without behavior change** (refactors, tooling, docs) set `skip_specs: true` in the change's `.openspec.yaml`. They need no spec deltas, and their brief may be short.

**Task groups** are units of parallel work. Each group owns its files, and no two groups share one. `depends` orders the groups, and `scenarios` names the spec scenarios its tests must cite. `specfold tasks check <change>` checks the breakdown, and warns when a task touches more than `tasks.max_files_per_task` files.

**Agent latitude** sets what agents may decide alone in unattended runs. `autonomy.level` in `specfold.yaml` is `off` (ask live, the default), `strict`, `balanced` or `broad`; `decide` and `park` list category ids that override the level, and `.specfold/local.yaml` may only tighten the frame. `scope`, `foreign-files`, `security`, `secrets` and `permissions` are never delegated. A change deviates from the repository frame through the brief's optional `Agent latitude` section (`decide: [...]`, `park: [...]`), which `specfold change check` checks as B5. The planning interview asks about it once; `specfold autonomy show <change>` prints the effective frame, and `specfold autonomy set <level>` changes the level.

**Ready** means fully planned. `specfold change check <change> --ready` adds the ready criteria: strict validation, a checkable `Done when:` per task, declared `x-depends-on` in `.openspec.yaml`, a recorded `x-base`, a frame without errors, no open question and no stale plan (R7). With `--mark`, after the user approved the plan, it records `x-ready` in `.openspec.yaml`. `specfold status --ready` lists ready changes, dependencies first.

A ready plan goes stale when merges since `x-base` touch what it plans: a file a task group owns (globs inside the knowledge bundle folder aside), the main spec of a capability with a delta spec, or a concept in its `knowledge.md` delta. R7 checks the commits in `x-base..<default>` (`origin/HEAD`, else `origin/main`; the CLI never fetches) for marked changes with no task ticked, skips the change's own commits and those of its `x-depends-on` changes, and ignores `knowledge/**/index.md`, `knowledge/log.md` and the globs under `refresh.ignore` in `specfold.yaml`. It names each overlapping path with its commits; without a default ref it only warns that it cannot check. `specfold status` shows such a change as `needs-refresh` instead of `ready`, and the gate warns through G20. The `sf-plan` skill refreshes it: it reviews the affected artifacts with you, merges the default branch, and re-marks with `specfold change check <change> --ready --mark --refresh`, which rewrites `x-base` to the new merge base and `x-ready`, and refuses while the merge base has not moved.

## 2. Apply

The `sf-apply` skill makes the main session an orchestrator:

1. For every group whose dependencies are merged, `specfold tasks packet <change> <n>` prints a self-contained packet: the tasks, the files, the specs and the knowledge to read.
2. An implementer subagent works the packet in its own worktree, with one commit per task and the trailer `Task: <change>#<n>.<m>`.
3. When a task needs a file outside its group, the implementer stops with a split proposal instead of widening its scope. The spec-writer reshapes `tasks.md`, and you decide when the change's scope moves.
4. The orchestrator merges each finished group and regenerates the knowledge indexes.

**Assumptions and parked questions.** At level `off` agents ask you live. At any other level, an implementer checks `specfold autonomy show <change>` before its first task. A decision whose category has effect `decide` it takes itself and reports as an assumption; for effect `park` it stops the task and returns `PARKED` with the question. Only the orchestrator writes the logs, through the CLI:

- `specfold assumptions add <change>` appends to `openspec/changes/<change>/assumptions.md` and refuses a category outside the frame. The assumption past `autonomy.max_assumptions` is refused too, and the change is parked with a review question; after its answer the count restarts. `specfold assumptions list <change> --markdown` prints the PR's `## Assumptions` section.
- `specfold questions add <change>` records an open question in `openspec/changes/<change>/questions.md` and parks the change. The orchestrator keeps dispatching groups that do not depend on the parked one.

A change is parked while any question is unanswered: `specfold status` shows it as `parked` with its number of open questions, the ready check fails on it (R6) and the gate warns (G21). Go through the inbox with the `sf-questions` skill: `specfold questions list [<change>]` lists the open questions of all active changes, oldest first, and `specfold questions answer <change> <id> "<answer>"` stores your answer and adds it to the brief's Decisions table. With no open question left, the change is no longer parked and `sf-apply` resumes it.

`specfold status <change>` shows progress per group, and `specfold resume <change>` prints the next open task with its context, for picking up after a break.

In agents without subagents, work the same groups yourself, one after another, with the same packets.

## 3. Check

- `specfold change check <change>`: the brief's confirmation, the knowledge delta and the task breakdown.
- `openspec validate --all --strict`: the specs and deltas.
- In Claude Code, the verifier subagent runs both, plus the tests and the local gate, and ties each finding to a task group, which fixes it.

## 4. Archive and sync

1. **Archive:** `/opsx:archive` (or `openspec archive <change>`) moves the change to `openspec/changes/archive/<date>-<change>/` and merges its deltas into `openspec/specs/`.
2. **Sync:** the `sf-sync` skill runs `specfold sync <change>`, which applies `knowledge.md`. The change's knowledge task group has already written the concepts before archive. Sync points capability cards at the archived spec and change, flags deprecated concepts, creates stubs for any concept still missing, regenerates the indexes and adds a `log.md` entry. The agent fills in any stub and records the retro.

Archive and sync go into the same PR as the code.

## 5. The gate

`specfold gate` runs every check on what a branch changes and gives one verdict. The same rules run in CI (the `specfold-gate` workflow), in the pre-push hook and in Claude Code's stop hook. Among them:

- **source changes need a change:** code matched by `source_globs` passes without one only with the `no-spec` label and a `No-spec reason:` line in the PR body;
- a touched change must pass its change check, and its brief must be confirmed by a human that GitHub confirms is the PR's author or an approving reviewer;
- concepts must validate, links must resolve, indexes must be current, and touched concepts must not be stale;
- new or modified scenarios need a test that cites them;
- code that a concept depends on, changed without touching the concept, is reported as drift;
- the files every agent session loads must stay within their token budgets (`specfold stats`).

Blocking findings fail the check; warnings go into the job summary and one PR comment. `gate` settings in `specfold.yaml` turn some rules up or down.

## Unattended runs

A host can work through ready changes without you. The queue is the set of ready changes on the default branch: after a change is marked ready, `sf-plan` and the planner offer a plan PR from `plan/<change>` (push and PR follow `permissions`), and the plan joins the queue when that PR merges. Changes are implemented on `feat/<change>`, branched from the default branch.

**`specfold next`** names the next change and one action:

- `resume`: the change this checkout claimed, so a crashed run picks up where it stopped;
- `park`: a `needs-refresh` change, with its R7 paths, to be parked with a question of category `scope`;
- `run`: the first ready change in `status --ready` order whose `x-depends-on` are all archived;
- `none`: nothing can start, with the reason.

`next` skips a ready change while a branch `feat/<change>` exists locally or as `origin/feat/<change>`, and a `needs-refresh` change while `plan/<change>` does, because that change's run result lives on that branch. Delete the branch to hand the change back to the queue. `--json` prints `{ ok, action, change, reason, queue }`. Plain `next` only reads; `--claim` and `--release` write `.specfold/run.json`. Every action exits with 0, but a malformed claim, a broken setting or a CLI too old for the repository's kit exits with 2, and `sf-run` then stops without touching the claim.

**The claim.** `specfold next --claim` records the change it picks for `run`, its branch and the start time in `.specfold/run.json`, which is git-ignored; `specfold next --release` deletes it once the change has its PR or is parked. One runner works per repository.

**Water marks.** `queue.low` and `queue.high` in `specfold.yaml` (defaults 2 and 8) count the ready changes. `specfold status` and `specfold next` print a hint below `low` (plan more) and at or above `high` (stop planning), and `sf-plan` warns at `high`. They are hints only and never block; `queue.low: 0` turns the low hint off.

**The `sf-run` skill** is the loop, in a main session: fetch, `next`, fast-forward the default branch, claim, branch, implement the change as `sf-apply` does, verify, archive, sync, and log the retro as skipped (unattended). Then it does what `permissions.unattended` allows: push, open the PR, and merge with the first method the repository allows (rebase, squash, merge) once the checks pass, when `merge-pr` is `allow`. Without merge, the PR stays open and dependent changes wait for you. It releases the claim and starts again, until the queue is empty or the limit you gave (`--max <n>`) is reached, and reports each change's outcome at the end.

Nobody answers during a run, so wherever an attended run would ask you, `sf-run` parks the change with a question and moves on:

- an assumption or parked group with effect `ask`, under its category; a split proposal that changes scope, with `scope`;
- verify findings still open after two fix rounds, and a merge conflict outside generated files, with `scope`;
- `ask` for `push` or `open-pr`, or a repository that allows no merge method while `merge-pr` is `allow`, with `permissions`, before archive;
- a stale plan, with `scope`, committed on a new `plan/<change>` branch.

A parked run keeps its questions on `feat/<change>` (pushed only when `push` is `allow`); answer them there with `sf-questions`. `sf-run` never force-pushes, pushes tags, closes a PR or commits to the default branch.

Start it in a session meant for unattended work; in Claude Code with `claude --settings .claude/settings.unattended.json`, which `specfold permissions sync` renders from `permissions.unattended`. Choose a permission mode that does not prompt, or the session stalls.

## Working in parallel

- **Groups of one change** run in parallel up to your personal limit (`specfold parallel show`, `specfold parallel set <n>`). The limit lives in `.claude/settings.local.json` and is never committed.
- **Several changes at once (`sf-parallel`):** `specfold parallel set --changes <n>` sets your personal number of changes worked at once (`parallel.max_changes` in `.specfold/local.yaml`, default 1; capped so each change runner keeps at least one implementer). `specfold wt plan` shows which ready changes may run together because they touch different files. The `sf-parallel` skill, attended or unattended, makes one session the orchestrator: for each change it starts a `change-runner` subagent in its own agent worktree (`.claude/worktrees/agent-<id>`), which claims it with `specfold wt claim <change>` (branch `feat/<change>` from the default branch, the claim) and works the change like `sf-run` and ends `DONE` after verify, unarchived. `specfold wt setup` gives each worktree its own test ports, and `specfold wt clean` removes merged ones.
- **The merge queue:** every finished change gets its own PR and goes through the queue (`specfold integrate list`, `lock`, `unlock`), dependencies first, then in the order the changes finished. At its turn a change is rebased on the default branch, re-verified, archived, synced and pushed, so it is checked against everything merged before it. A rebase conflict outside generated files is never resolved by an agent: it aborts and parks the change.
- **`sf-integrate`:** when `merge-pr` is `ask`, this skill merges all waiting PRs in queue order in one sitting, with rebase and re-verify for each.
- **Fallback:** without subagent depth (a limit of 1 leaves no slots), `sf-parallel` refuses and points to `sf-run`, which works one change at a time; start one such session per change in the main checkout, each with its own worktree from `specfold wt new <change>` (the fallback keeps `wt new`).
- **Large mechanical changes,** such as renames across many files: Claude Code's `/batch`, wrapped in one change with `skip_specs: true`.

## Keeping knowledge alive

- `specfold audit` (skill `sf-audit`): stale, long-unverified and orphaned concepts, links to deprecated ones, specs without a capability card, overdue commitments, old backlog items.
- `specfold drift`: concepts whose code or sources changed after they were last written or verified.
- `specfold trace`: which tests cite which scenarios, and which scenarios have none.
- `specfold backlog`: ideas for later, with `backlog promote` turning one into a change.
- **Retro:** after each change, the agent asks what it should have asked earlier or guessed, and records the answers in `log.md` (`specfold log add --kind Retro`).
- New knowledge outside a change: the `sf-capture` skill (`specfold new <Type> <path>`).
