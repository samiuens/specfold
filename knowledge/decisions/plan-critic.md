---
type: Decision
title: A read-only plan critic reviews a plan before it is marked ready
description: A read-only plan-critic on another model reviews and dry-runs a plan before it is marked ready; it only advises, and a setting can switch it off.
status: draft
decision: accepted
change: 2026-12-01-add-plan-critic
generated: { by: omp/claude-opus-5-5, at: 2026-12-01T00:05:06+01:00 }
sources:
  - id: brief-2026-12-01-add-plan-critic
    resource: ../../openspec/changes/archive/2026-12-01-add-plan-critic/brief.md
  - id: design-2026-12-01-add-plan-critic
    resource: ../../openspec/changes/archive/2026-12-01-add-plan-critic/design.md
  - id: role
    resource: ../../template/.claude/agents/plan-critic.md
---

# Decision

Before a change is marked ready, a read-only `plan-critic` subagent on another model than the planner reviews its plan, and the planner acts on what it finds. Decided by the maintainer on 2026-11-30 (change `add-plan-critic`, brief Q1-Q14).

- **Review and dry run.** The critic reads the brief, proposal, delta specs, design, `knowledge.md` and `tasks.md`, and looks for missing scenarios, hidden assumptions, overlapping file ownership, groups that cannot really run in parallel, groups too big for one subagent, tasks without a checkable `Done when:` and hidden dependencies between groups. It then reads every group's `specfold tasks packet` as an implementer with nothing else would: where the packet alone is not enough, and which decisions an implementer would have to take, each with its autonomy category (Q1).
- **One fixed final message.** `PASS`, or `FINDINGS` with numbered items, each with a `kind` (the seven review checks plus `packet-gap` and `implementer-decision` for the dry run), `evidence` as `path:line`, and either a `fix` that needs no decision or a `decision` with its `category` from `autonomy show`. The role file in `.claude/agents/plan-critic.md` is the one text of the checklist and this shape.
- **When it runs.** After the planning artifacts are written and their checks pass, before `change check --ready --mark` (Q2); in `sf-plan` before the execution plan is shown, so the user approves a reviewed breakdown. A refresh of a `needs-refresh` change runs it again on the revised artifacts before `--ready --mark --refresh` (Q10).
- **Which model.** `sonnet` with effort `high`, while the planner runs on `opus`; tools Read, Grep, Glob and Bash, and Bash only for read-only commands. In omp the generated role maps `sonnet` to `@default` (Q4).
- **What happens with the findings.** The planner applies every `fix` itself and asks every `decision` as an interview question, recording the answer as a new row of the brief's Decisions table; "let agents decide" adds the category to `decide:` under the brief's `Agent latitude` instead, except for the categories that are never delegated (Q5, Q11).
- **Two rounds at most.** The critic runs again on the revised artifacts until it passes, at most twice in total. Findings still open after the second round go to the user once: mark ready as it stands, or revise as the user says, without a third round (Q8, Q14).
- **It only advises.** Its verdict is not recorded: no marker, no ready rule and no gate rule. The planner marks the change ready as before (Q7).
- **A setting, on by default.** The top-level boolean `plan_critic` in `specfold.yaml` defaults to `true`; `false` skips the review to save its cost. The settings loader rejects any other value, so every command exits 2 naming the key and the value and `doctor` D2 fails, as for `queue` and `autonomy` (Q3, Q6, Q13). `specfold status --json` and `status --ready --json` report it as `planCritic`, which both planning roles already read in their first step (Q12).
- **Tools without subagents.** The Claude Code planner gets `Agent(plan-critic)`; `sf-plan` starts the critic where the tool can start a subagent from a role (omp: a task with agent `plan-critic`). Otherwise `sf-plan` reads the role file and runs its review and dry run in the session, and says so when it shows the execution plan, because that review had no second model (Q9).

# Why

Ready changes now run unattended ([ready is an explicit marker](/decisions/explicit-ready-marker.md), [the CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)), so a gap in a plan no longer reaches the user as a question but surfaces as a guess or a park in the middle of a run. `specfold tasks check` covers the mechanical part of a plan review; the rest was left to the planner reviewing its own work. A second model sees what the first misses, and its findings become interview questions instead of guesses ([rather ask than assume](/decisions/rather-ask-than-assume.md)). The dry run lists the decisions an implementer would hit, so the user settles them or widens the change's latitude before the run ([agent latitude](/decisions/agent-latitude-levels.md)). Keeping the critic advisory keeps the CLI deterministic: it reads, checks and reports the setting and never starts the critic ([deterministic CLI](/decisions/deterministic-cli.md)).

# Considered options

- **Recording the verdict as an `x-critic` marker that `--ready --mark` requires:** dropped; the critic only advises and the planner marks ready as before (Q7).
- **Several critics on several models:** stays a backlog item, [council mode for review](/backlog/council-mode-for-review.md).
- **A critic in unattended runs:** not needed; `sf-run` does not plan, so it never calls the critic.
- **Always on, without a setting:** rejected; a repository can switch it off to save its cost (Q3).
- **The critic on the planner's model:** rejected; a second model is the point of the review (Q4).
- **Unlimited review rounds instead of two:** rejected; two rounds cap the cost, and what is still open goes to the user (Q8, Q14).
- **The agents reading `plan_critic` from `specfold.yaml` themselves:** rejected; the CLI would then check a value no command uses, and an agent parsing YAML may read a wrong value as on. `status --ready --json` is already the planning roles' first step (Q12).
- **A value that is not a boolean read as true, as `upgrade.reminder` does:** rejected; a bad value is a settings error that names the key and the value (Q6, Q13).
- **`sf-plan` repeating the checklist instead of following the role file:** rejected; two texts drift, and `.claude/agents/` ships in every full-profile repository whatever `tools` lists (Q9).

# Related

- [specfold plan critic](/capabilities/specfold-plan-critic.md)
- [Agent layer](/architecture/agent-layer.md)
- [Plan-critic subagent role](/backlog/plan-critic-subagent-role.md)
- [Council mode for review](/backlog/council-mode-for-review.md)
- [Every change is broken down into task groups](/decisions/task-breakdown.md)
