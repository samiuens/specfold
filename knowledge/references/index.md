# Reference

* [Claude Code features Specfold relies on](claude-code.md) - Skills, hooks, question tool, subagents, plan mode, worktrees, permission rules and claude --settings, as documented on 2026-10-26, 2026-11-04 and 2026-11-30.
* [Git hook managers and core.hooksPath](git-hooks.md) - lefthook 2.2 facts, the alternatives considered, and how core.hooksPath behaves across worktrees, as checked on 2026-10-26.
* [GitHub Actions and API for the merge gate](github-actions.md) - Token permissions, events and required-check behavior relevant to specfold-gate and rule G7, as documented on 2026-10-26.
* [graphify 0.9.95](graphify.md) - graphify's install routes, code-only mode, ignore file, refresh and query commands, as read from the 0.9.95 package on 2026-10-26.
* [omp features Specfold relies on](omp.md) - How omp discovers skills, roles and hooks, its bash rules, task isolation and environment markers, as documented and checked against omp 18.20.2.
  * Referenced from code: tools/specfold/src/actor.ts:9
  * Referenced from code: tools/specfold/src/agents/omp.ts:6
  * Referenced from code: tools/specfold/src/agents/sync.ts:136
  * Referenced from code: tools/specfold/src/migrate/install.ts:49
  * Referenced from code: tools/specfold/src/omp/config.ts:7
  * Referenced from code: tools/specfold/src/permissions/omp.ts:7
* [Open Knowledge Format (OKF) v0.3](okf.md) - What the OKF v0.3 spec says about a bundle, what changed from v0.2, its new home repository, and how the acme_retail sample fares, as checked on 2026-12-04.
* [opencode skills](opencode.md) - Where opencode reads agent skills, its SKILL.md name and description rules, and how skills load, as documented on 2026-10-26.
  * Referenced from code: scripts/check-skills.mjs:4
* [OpenSpec 1.15](openspec.md) - How OpenSpec 1.15.0 init, custom schemas, config and archive behave, as tested hands-on on 2026-10-26.
