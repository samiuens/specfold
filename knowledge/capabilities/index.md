# Capability

* [specfold agents sync](specfold-agents-sync.md) - Why skills live once in .agents/skills and are linked into tool folders, and where the contract for agents sync lives.
* [specfold audit](specfold-audit.md) - Why audit reports slow decay in the bundle, and where the contract for specfold audit lives.
* [specfold autonomy](specfold-autonomy.md) - Why the autonomy frame is a repository setting with a hard floor, a stricter-only personal override and a per-change brief section.
* [specfold backlog](specfold-backlog.md) - Why backlog items have their own commands, and how promoting one hands the idea to the planning interview.
* [specfold change check](specfold-change-check.md) - Why change check is the enforcement of brief.md and knowledge.md, and where its contract lives.
* [specfold commitments](specfold-commitments.md) - Why anyone may fulfill a deferred commitment but only a human may withdraw one, and where the contract lives.
* [specfold doctor](specfold-doctor.md) - Why setup problems are checked in one command, and where the contract for specfold doctor lives.
* [specfold drift](specfold-drift.md) - Why drift is computed from git alone, and where the contract for specfold drift lives.
* [specfold gate](specfold-gate.md) - Why specfold gate gives one merge verdict, and where the contract for its rules lives.
* [specfold graphify setup](specfold-graphify.md) - Why graphify setup is one CLI step, code-only, with a guard that never fails for teammates who don't have graphify installed.
* [specfold hooks](specfold-hooks.md) - Why Specfold ships its own git and Claude Code hook entry points, and where their contract lives.
* [specfold index](specfold-index.md) - Why bundle indexes are generated instead of written, and where the contract for specfold index lives.
* [specfold init](specfold-init.md) - Why a repository made from the template needs init, and how it fills detected values and sets up OpenSpec, markers and the manifest without prompts.
* [specfold integrate](specfold-integrate.md) - Why the merge queue's order, states and lock live in the CLI while agents rebase, verify and merge.
* [specfold log](specfold-log.md) - Why log entries are written by a command, and where the contract for specfold log add lives.
* [specfold lookup](specfold-lookup.md) - Why agents search knowledge by frontmatter first, and where the contract for specfold lookup lives.
* [specfold migrate](specfold-migrate.md) - Why the mechanical steps of a migration are CLI code, and how install brings in the kit without overwriting a repository's own files.
* [specfold new](specfold-new.md) - Why concepts are created from templates, and where the contract for specfold new lives.
* [specfold parallel](specfold-parallel.md) - Why the subagent limit and the change limit are personal settings in files git ignores, how slots follow from them, and how init and agents set them.
  * Referenced from code: tools/specfold/src/integrate/lock.ts:1
  * Referenced from code: tools/specfold/src/integrate/queue.ts:1
* [specfold permissions sync](specfold-permissions.md) - Why permissions sync exists, its owned patterns, the push sub-action rule, the unattended profile and permissions show, and where its contract lives.
  * Referenced from code: tools/specfold/src/permissions/actions.ts:1
* [specfold plan critic](specfold-plan-critic.md) - Why the plan_critic setting exists, why the CLI only checks and reports it, and where the critic's role and review steps live.
* [specfold profile](specfold-profile.md) - Why a repository can choose a full or a knowledge-only Specfold setup, and where the profile contract lives.
* [specfold questions](specfold-questions.md) - Why agents log assumptions inside the frame and park a change with open questions outside it, and why the user answers them in one inbox.
* [specfold queue](specfold-queue.md) - Why specfold next only selects and a skill runs the loop, how the claim and branch skips keep one runner on track, and what the water marks signal.
* [specfold release](specfold-release.md) - Why the kit packs its own template tarball with a checksum, checks its version fields and ships agent-readable upgrade notes.
* [specfold schema](specfold-schema.md) - Why changes use the specfold OpenSpec schema with brief and knowledge artifacts, and where its contract lives.
* [specfold stats](specfold-stats.md) - Why the always-loaded set is measured, what counts in it, and why OpenSpec's own skills count only toward the total.
* [specfold sync](specfold-sync.md) - Why sync applies the mechanical part of a knowledge delta after archive, and where its contract lives.
* [specfold tasks](specfold-tasks.md) - Why tasks.md is a checked breakdown of task groups, and where the contract for tasks check, status and resume lives.
* [specfold tools setting](specfold-tools.md) - Why repositories list their agent tools in specfold.yaml, and how the CLI signs agent writes made under omp; links the new spec.
* [specfold trace](specfold-trace.md) - Why scenarios carry stable ids that tests cite, and where the contract for specfold trace lives.
* [specfold upgrade](specfold-upgrade.md) - Why upgrades run in two stages with the target release's own CLI, merge local edits three ways and refuse version skew.
* [specfold validate](specfold-validate.md) - Why the kit has its own OKF and profile validator, and where its contract lives.
* [specfold verify](specfold-verify.md) - Why specfold verify writes human verification for the person at the keyboard, and where its contract lives.
* [specfold wt](specfold-wt.md) - Why worktrees get their own commands, how wt plan batches changes, how change runners claim a worktree, and why wt clean never forces a removal.
