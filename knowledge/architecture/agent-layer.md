---
type: Component
title: Agent layer
description: The sf skills, the planner agent, and how skills reach each tool through .agents/skills and specfold agents sync.
status: draft
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-09T09:58:22+01:00 }
sources:
  - id: skills
    resource: ../../template/.agents/skills/sf-interview/SKILL.md
  - id: planner
    resource: ../../template/.claude/agents/planner.md
  - id: proposal-2026-11-09-add-knowledge-profile
    resource: ../../openspec/changes/archive/2026-11-09-add-knowledge-profile/proposal.md
  - id: design-2026-11-09-add-knowledge-profile
    resource: ../../openspec/changes/archive/2026-11-09-add-knowledge-profile/design.md
---

# Responsibility

The agent layer tells agents when to call the CLI and what to write around it. It never re-implements a check: every deterministic step is a `specfold` or `openspec` command ([deterministic CLI](/decisions/deterministic-cli.md)).

| Piece | Where | Job |
| --- | --- | --- |
| `sf-lookup` | skill | `specfold lookup`, read the 1-3 best concepts, report trust flags including `drift`, keep the vision and open commitments in view |
| `sf-capture` | skill | `specfold new`, write the body and sources, index, log, validate; rejected proposals become Decisions |
| `sf-sync` | skill | after archive: `specfold sync`, fill stubs, validate, fulfill a delivered commitment after asking, then the retro |
| `sf-audit` | skill | `specfold audit --json`, propose fixes; humans verify |
| `sf-interview` | skill | the planning interview: ground, design tree plus the interview checklist, native questions, never a timeout as consent, one question whether the change deviates from the autonomy frame, the effective frame in the plan, out-of-scope items offered as backlog items or commitments, brief only after approval ([rather ask than assume](/decisions/rather-ask-than-assume.md), [agent latitude](/decisions/agent-latitude-levels.md)) |
| `sf-questions` | skill | the inbox: `questions list --json`, each question through the native question UI (recommended option first, free text allowed), the change's assumptions before a review question, then `questions answer`; never answers for the user, and a skipped question stays open ([specfold questions](/capabilities/specfold-questions.md)) |
| `sf-plan` | skill | the planner's steps for tools without agent definitions, ending with `change check --ready --mark` once the user approved the plan; a refresh step for a `needs-refresh` change fetches, shows each R7 path with its commits, revises the affected artifacts with the user's approval, merges the default branch (asking on conflicts) and re-marks with `--refresh` ([a ready plan goes stale by overlap](/decisions/stale-plan-by-overlap.md)); warns before the interview when the queue is at or above `queue.high`, without stopping; after marking ready offers a plan PR from `plan/<change>`, one yes covering an `ask` push and open-pr; answers a stale plan's parked question on `plan/<change>` with `sf-questions` before the refresh ([the CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)) |
| `sf-migrate` | skill | brings an existing repository in on `specfold/migration`: resume with `migrate status`, inventory, a mapping plan the user approves (stating their login), `migrate install`, conversion into draft concepts with sources, a capped seed from code, validation and a report; asks before pushing |
| `sf-apply` | skill | the orchestrator in the main session: one `implementer` per task group with its `specfold tasks packet`, parallel up to the personal limit, merges into the change branch, split proposals through `spec-writer` and the user, then `verifier`, archive and `knowledge-curator`; logs reported assumptions with `assumptions add` before merging, parks a `PARKED` group with `questions add` and keeps dispatching groups that do not depend on it, and adds the `## Assumptions` section to the PR |
| `sf-run` | skill | the unattended loop in a main session: fetch, `specfold next`, branch `feat/<change>`, work the change as `sf-apply` does, verify, archive, sync with the retro logged as skipped, then push, PR and merge as `permissions.unattended` allows, release the claim, and `next` again until the queue is empty or `--max <n>` changes are done; parks wherever an attended run would ask, and parks stale plans on `plan/<change>` ([specfold queue](/capabilities/specfold-queue.md)) |
| `planner` | `.claude/agents/planner.md` | Claude Code main session in plan mode: interview, plan approval via `ExitPlanMode`, then the change artifacts, declared `x-depends-on`, and the ready marker only for an approved plan ([ready is an explicit marker](/decisions/explicit-ready-marker.md)); refreshes a `needs-refresh` change with the same steps as `sf-plan` instead of a new interview; the same high-water warning and plan-PR offer as `sf-plan`; for a stale plan parked on `plan/<change>` it reads the question with `git show` in plan mode and records the answer after `ExitPlanMode`; its report names `/opsx:apply` or, once the plan PR merged, `sf-run` |
| `scout` | `.claude/agents/scout.md` (haiku, low) | read-only: answers one question from knowledge, graph and specs in at most 30 lines |
| `spec-writer` | `.claude/agents/spec-writer.md` (opus, high) | writes and revises one change's artifacts, including `tasks.md` for a split proposal; returns open questions instead of deciding |
| `implementer` | `.claude/agents/implementer.md` (sonnet, medium, `isolation: worktree`) | one task group from its packet: `wt setup`, `autonomy show` before the first task, one commit per task on the branch its worktree was created on, ends with `DONE` (with that branch and its `assumptions:`), `PARKED` (for a decision outside the frame) or `SPLIT PROPOSAL`; cannot spawn agents, and a scoped hook refuses `git push` and `gh pr` |
| `verifier` | `.claude/agents/verifier.md` (opus, high) | read-only: tests, `openspec validate`, `change check`, the local gate; `PASS` or findings tied to task groups |
| `knowledge-curator` | `.claude/agents/knowledge-curator.md` (sonnet, medium) | edits only `knowledge/`: the concepts of `knowledge.md`, sf-sync after archive, sf-audit on request |

# Interfaces

- **One source for skills.** Skills are written once in `.agents/skills/`, which opencode, Codex, Cursor and generic agents read. `specfold agents sync` links them into `.claude/skills/` for Claude Code ([specfold agents sync](/capabilities/specfold-agents-sync.md)). The shared frontmatter core is `name` equal to the folder name plus a `description` of at most 1024 characters ([opencode skills](/references/opencode.md)).
- **The planner runs as the main session,** because subagents never get `AskUserQuestion` ([Claude Code](/references/claude-code.md)). It is started with `claude --agent planner --permission-mode plan`, and writes the specs itself or through `spec-writer`.
- **Only the main session spawns.** The template's settings set `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` to `1`, so subagents can't start further agents, and the implementer also lists `Agent` in `disallowedTools`. Claude Code's default is three layers (checked 2026-10-28).
- **Hand-offs are deterministic text.** The orchestrator passes the output of `specfold tasks packet` verbatim, and every role ends with a fixed final-message shape (`DONE`, `PARKED`, `SPLIT PROPOSAL`, `PASS`, `FINDINGS`), so the main session reads summaries, never files. A worktree subagent's result reaches the parent only through that message, so the implementer names its branch there. A role sends that message only after its last command succeeded, and the orchestrator checks git when a message has neither shape: in the pattern-2 run, two subagents handed back `placeholder` and `pending` early.
- **Only the orchestrator writes the logs.** Implementers decide inside the frame and report each assumption in `DONE`; outside it they discard the task's uncommitted changes and return `PARKED`. The orchestrator logs both through the CLI, holds a branch whose assumption the CLI refuses, stops new dispatches for a change with an open review question, and asks live for a `PARKED` with effect `ask`. Parallel worktrees appending to one `assumptions.md` would conflict on every merge ([parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)).
- **Branches come from the worktree.** Claude Code gives every worktree subagent its own branch, so the implementer stays on it instead of naming one; a fixed `<change>-group-<n>` collided when a group ran a second time while its first worktree still existed.
- **Merged worktrees go per round.** After merging a round, `sf-apply` runs `specfold wt clean --base <change branch>`. While worktrees exist, Claude Code also lists their copies of the skills as scoped skills, which is harmless.
- **The change branch has one writer.** Subagents start in the background, so one that edits the change branch itself, like the knowledge curator, owns it until it reports. sf-sync's retro needs the user, so the orchestrator runs it, not the curator.
- **Guarding pushes needs a hook.** A `Bash(git push *)` entry in `disallowedTools` would remove the whole Bash tool, so the implementer's frontmatter runs `specfold hook claude-no-push` as a PreToolUse hook; it is a guard against slips, not a sandbox ([specfold hooks](/capabilities/specfold-hooks.md)).
- **Two roles wait:** `integrator` (the orchestrator merges itself) and `plan-critic` (the tasks check covers the mechanical review) are backlog items ([integrator](/backlog/integrator-subagent-role.md), [plan-critic](/backlog/plan-critic-subagent-role.md)).
- **omp gets the same layer, generated or forwarded.** With `omp` in `tools`, `specfold agents sync` generates the roles in `.omp/agents/` from `.claude/agents/`, without the planner, because omp subagents can't ask the user and omp plans with `sf-plan` ([omp roles generated from the Claude Code agents](/decisions/omp-roles-generated-from-claude-agents.md)). One hook adapter forwards omp's events to the `claude-*` hook commands ([specfold hooks](/capabilities/specfold-hooks.md)). `permissions sync` writes `bash.patterns` ([specfold permissions sync](/capabilities/specfold-permissions.md)).
- **Isolation moves from the role to the dispatch in omp.** sf-apply's "In omp" section starts each implementer as a task with `isolated: true`. omp commits the work to `omp/task/<agent id>` and, with `task.isolation.apply: false`, leaves the merge to the orchestrator, as Claude Code worktrees do. `task.maxRecursionDepth: 1` keeps spawning in the main session. The subagent limit stays personal: `.omp/config.yml` is committed, so sf-apply sends at most the `parallel show` limit per batch instead of setting omp's concurrency ([omp](/references/omp.md)).
- **Shipping.** `template/` holds the canonical skills, planner and roles. The kit runs byte-identical copies, which CI compares with the template ([self-hosting](/decisions/self-hosting.md)).

# Instructions and shipping

- **`AGENTS.md`** (template) holds what every agent needs in every session, in under 60 lines and with no volatile text:
  - rather ask than assume;
  - a map of the repo;
  - the core rule;
  - the lookup order;
  - the workflow with the commands per tool;
  - when OpenSpec is not needed;
  - the knowledge rules, which name the code-comment convention.

  `CLAUDE.md` imports it with `@AGENTS.md` and adds the planner start command, the slash commands and the skills folder ([Claude Code](/references/claude-code.md)).
- **The CLI travels with the template** as `scripts/specfold.mjs`, a copy of the kit's bundle, so every command in the instructions runs without an install. OpenSpec is the one external tool; `specfold doctor` checks its version.
- **Proven on 2026-10-26:**
  - **Claude Code:** on a fresh copy of the sample app, outside the kit so the kit's own instructions don't load, the planner interviewed with native questions, took a correction through plan approval, and wrote `add-priorities`, which passes `change check` ([agent check runbook](/runbooks/sample-app-agent-check.md)).
  - **opencode:** it loaded the sf skills from `.agents/skills/` and answered a lookup through `sf-lookup`.
- **The retro improves the interview.** After every archive, `sf-sync` asks which question came too late and where the agent guessed. Answers go verbatim into `conventions/interview-checklist.md` under topic headings, created on the first real answer, and `sf-interview` adds the matching topics to its design tree. New ideas become backlog items, and every retro (answered or skipped) gets a `Retro` log entry, so a missing one shows in review. Only the user fills the checklist; a timed-out round counts as skipped.
- **Fulfilling is confirmed, not inferred.** A design's `kept` only means a promise was not broken, so `sf-sync` fulfills a commitment only when the brief or proposal names it as delivered and the user confirms ([specfold commitments](/capabilities/specfold-commitments.md)).
- **Proven on 2026-10-26 (M5):** in the sample app, the backlog item "Rename an item" was promoted to `add-rename` and carried through the interview (with one out-of-scope idea kept as a backlog item), propose, apply, archive, sync and the retro. Trace covers every main-spec scenario, and drift flagged the one decision whose referencing code the change touched ([agent check runbook](/runbooks/sample-app-agent-check.md)).
- **Found in that run:** the planner first took the user's login for `confirmed_by` from an earlier brief, and Claude Code's safety check refused to write an approval the user had not stated. The planner, `sf-interview` and `sf-plan` now ask the user to state their login when approving ([rather ask than assume](/decisions/rather-ask-than-assume.md)).
- **Proven on 2026-10-28 (M8):** in the sample app, `add-exports` ran as pattern 2 from one orchestrating session ([run record](/runbooks/sample-app-agent-check.md)). Three implementers worked in parallel worktrees from the change's HEAD and merged without conflict. One returned a split proposal for a task that needed `src/todo.js`, outside its files, and the user approved a new group; the verifier found a real defect the tests missed, and it went back to its group. The run found eight gaps, collected in [Fix the parallel run findings](/backlog/fix-the-parallel-run-findings.md) and fixed by `fix-parallel-run-findings`.
- **Migration needs judgment at one checkpoint.** `sf-migrate` leaves every mechanical step to `specfold migrate` and makes its own calls only in the plan: what each existing source becomes. The user approves that mapping before anything is installed, and a source that turns out to need another target goes back to the user as a plan edit. Two recorded runs in `examples/migrations/` (ADRs and docs; Cursor rules, lefthook and an existing OpenSpec) showed the M6 rules on real fixtures and found three gaps that are now fixed: ADR statuses must map to the decision values validate allows, a pre-existing spec that already fails strict validation is the user's call, and install must keep a conflicting file's manifest hash and pass on the hook manager's next step. An existing OKF bundle in `knowledge/` gets its own path in the plan (type map, tooling, team rules, "After conversion", commitments), the conversion rules (rewrite into Specfold folders, permalink sources, originals removed, references rewritten) and the report ("Deviations", "References rewritten") ([a migration rewrites an existing OKF bundle](/decisions/existing-bundle-migration.md)).
- **The knowledge profile ships less.** Seven skills (sf-lookup, sf-capture, sf-audit, sf-upgrade, sf-migrate, sf-interview, sf-questions) and only the `scout` subagent. `sf-interview` checks `profile` in `specfold.yaml`; in the knowledge profile it asks the open decisions the same way and records the outcome as concepts through `sf-capture` instead of writing `brief.md` ([a knowledge-only profile](/decisions/knowledge-profile.md)). That profile has no change folder, so `sf-questions` finds no changes there and says so, and parked questions go into the pull request instead.

# Related

- [specfold CLI](/architecture/specfold-cli.md)
- [specfold schema](/capabilities/specfold-schema.md)
