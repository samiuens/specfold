# Decision

* [A knowledge-only profile](knowledge-profile.md) - Specfold supports a knowledge-only profile, chosen by a named profile key, so repositories without behavior to spec can adopt it.
* [A migration rewrites an existing OKF bundle](existing-bundle-migration.md) - A migration rewrites an existing OKF bundle into Specfold types and folders, removes the originals and rewrites references to them.
* [A read-only plan critic reviews a plan before it is marked ready](plan-critic.md) - A read-only plan-critic on another model reviews and dry-runs a plan before it is marked ready; it only advises, and a setting can switch it off.
* [A ready plan goes stale by overlap](stale-plan-by-overlap.md) - A ready plan is stale when commits since x-base touch its owned files, modified main specs or delta concepts; dependencies and generated files never count.
* [A required CI check blocks merges](blocking-merge-gate.md) - The specfold-gate CI check is required and blocks merges; local hooks only give early feedback.
  * Referenced from code: tools/specfold/src/gate/require.ts:2
* [Agent latitude by level and category, with a hard floor](agent-latitude-levels.md) - Users set beforehand what agents may decide alone, by level and category; five categories form a hard floor that is never delegated.
  * Referenced from code: tools/specfold/src/autonomy/frame.ts:1
* [Agent permissions declared in specfold.yaml](agent-permissions.md) - Outward-facing agent actions are declared once in specfold.yaml and rendered into Claude Code rules; prefix rules are best effort, AGENTS.md is the contract.
  * Referenced from code: tools/specfold/src/permissions/render.ts:4
  * Referenced from code: tools/specfold/src/permissions/show.ts:5
  * Referenced from code: tools/specfold/src/permissions/unattended.ts:14
* [An unattended permissions profile that only tightens](unattended-permissions-profile.md) - Unattended runs get their own permissions block that only tightens; missing means deny, ask renders as deny, skills read it via permissions show.
* [Built-in git hooks with adapters instead of lefthook](built-in-git-hooks.md) - Specfold installs its own git hooks via core.hooksPath and adds one entry to an existing hook manager instead of requiring lefthook.
* [Claude Code skills are symlinks into .agents/skills/](skills-symlinked-for-claude.md) - specfold agents sync links each .agents/skills/<name> into .claude/skills/ instead of copying it.
* [Code comments point to knowledge](code-comments-point-to-knowledge.md) - Code comments stay short; rationale lives in knowledge and the comment only references it with see knowledge:.
* [Commit convention for the kit repo](commit-convention.md) - Kit-repo commits use Conventional Commits with a type-matched gitmoji, subject only, the human as author and the agent as co-author; not shipped.
  * Referenced from code: scripts/check-commit.mjs:3
* [Custom OpenSpec schema with brief and knowledge artifacts](custom-openspec-schema.md) - Changes use the custom schema specfold, forked from spec-driven, with a first brief artifact and a knowledge artifact.
* [Delivered as template repo, bootstrap prompt and migration skill](delivery-template-bootstrap-migrate.md) - One kit repo ships a template for new projects, a paste-able bootstrap prompt and a migration skill for existing ones.
* [English only](english-only.md) - Knowledge, specs, skills and docs are written in English.
* [Every change is broken down into task groups, and subagents work on groups](task-breakdown.md) - tasks.md splits each change into task groups with owned files and small tasks with a done check; one implementer takes one group, never a whole change.
* [Every install and upgrade path works from a private kit repo](private-kit-repo.md) - Release downloads authenticate through gh or a token, so the kit works while its repo is private.
* [Everything that must be correct is deterministic code](deterministic-cli.md) - Validation, indexing and gate checks live in the specfold CLI; skills call it and never re-implement its checks.
* [First specs are OpenSpec changes, not baseline specs](specs-start-as-changes.md) - Specs for not-yet-built commands are written as OpenSpec changes and only reach openspec/specs/ when implemented and archived.
* [Generated omp roles marked in frontmatter](omp-role-marker-in-frontmatter.md) - Rejected: marking generated omp roles with a frontmatter key; omp's handling of unknown keys is undocumented, so a body comment marks them.
* [graphify is optional, code-only, and writes no instruction blocks](graphify-code-only.md) - The kit recommends graphify for code navigation, in code-only mode, installed as a skill plus a Claude Code guard and never as an instruction block.
  * Referenced from code: tools/specfold/src/graphify/setup.ts:9
* [Kit content in repo-owned files lives in managed blocks](managed-blocks.md) - Specfold writes its part of AGENTS.md, CLAUDE.md and similar files between specfold markers, the only part upgrades rewrite.
  * Referenced from code: tools/specfold/src/migrate/blocks.ts:1
* [Kit knowledge at the root, payload in template/](dogfooding-split.md) - The kit repo keeps its own knowledge, specs and settings at the root; everything shipped to user repos lives in template/.
* [Knowledge is written before archive and synced after](write-knowledge-before-sync-after.md) - The Knowledge task group writes concept bodies before archive; specfold sync fills keys, stubs, index and log after archive, in the same PR.
* [Knowledge lives in its own OKF bundle](separate-knowledge-bundle.md) - Project knowledge is an OKF bundle in knowledge/, separate from openspec/, so both stay readable by their own tools.
* [Migration only ever happens on its own branch](migration-on-own-branch.md) - sf-migrate refuses to run on the default branch or an unrelated feature branch and works on specfold/migration.
* [OKF sample acme_retail is an unpatched fixture](acme-retail-unpatched-fixture.md) - The tests vendor OKF's v0.3 acme_retail sample unpatched at a pinned commit and expect validate --okf-only to report no findings.
* [OKF sample acme_retail is tested as a patched fixture](acme-retail-patched-fixture.md) (deprecated) - The upstream acme_retail sample violates OKF, so the tests use a documented patched copy plus the unpatched copy as a negative fixture.
* [omp roles generated from the Claude Code agents](omp-roles-generated-from-claude-agents.md) - omp roles are generated from .claude/agents by agents sync, not hand-written, so each role keeps one source; planner is left out.
* [omp support derived from the manifest](omp-tools-from-manifest.md) - Rejected: deriving omp support from the install manifest; an explicit tools setting is what init and migrate write.
* [One product version, small integer versions for formats](versioning.md) - Specfold has one semver product version; the profile, schema and manifest carry their own integer versions.
* [One template payload per profile](template-payload-per-profile.md) - Rejected: shipping one template payload per profile; it doubles release assets and upgrade fixtures for a small file split.
* [Only humans verify knowledge](humans-verify-only.md) - Agents write concepts as draft; only a human adds verified entries, and the gate checks that the named human really approved.
* [Parallel changes through a merge queue](parallel-changes-and-merge-queue.md) - One orchestrator runs ready changes in worktrees through change runners; a merge queue rebases, re-verifies and merges them one at a time.
* [Parked questions in the change folder](parked-questions-in-the-change-folder.md) - Assumptions and open questions are files in the change folder, written only by the orchestrator through the CLI; open questions alone make a change parked.
* [Permission rules tracked in the manifest](permission-rules-tracked-in-manifest.md) - Rejected: tracking the rendered permission rules in the install manifest; the sync owns its fixed patterns instead.
* [Plan-aware link relief](plan-aware-link-relief.md) - Rejected: validate reading the migration plan to excuse only links to planned targets; hooks relieve by conversion state instead.
* [Rather ask than assume](rather-ask-than-assume.md) - When a decision is open or something conflicts, agents ask the user through the native question UI instead of guessing.
  * Referenced from code: tools/specfold/src/questions/assumptions-command.ts:1
  * Referenced from code: tools/specfold/src/questions/brief-row.ts:1
  * Referenced from code: tools/specfold/src/questions/files.ts:1
  * Referenced from code: tools/specfold/src/questions/questions-command.ts:1
* [Ready is an explicit marker](explicit-ready-marker.md) - Ready is an explicit marker in .openspec.yaml, set only when the ready check passes, rather than a state derived on the fly.
  * Referenced from code: tools/specfold/src/change/ready.ts:1
* [Root index frontmatter is edited in place](root-index-frontmatter-edited-in-place.md) - specfold index sets okf_version through the YAML document model, keeping other root keys, order and comments, instead of line edits.
* [Shared OKF value semantics](shared-okf-value-semantics.md) - Absent values, instants, actors and current human verification are defined once and shared by validate, lookup, audit and gate.
  * Referenced from code: tools/specfold/src/okf-values.ts:2
* [Specfold is built with Specfold](self-hosting.md) - Every feature, fix and release of the kit runs through the kit's own workflow, switched on piece by piece as it is built.
* [Specfold's omp bash rules appended](omp-rules-appended.md) - Rejected: appending Specfold's omp bash rules; omp applies the first match, so the owned block goes first, strictest level first.
* [Specs are the contract, knowledge is context](specs-vs-knowledge.md) - Specs hold normative behavior, knowledge holds descriptive context, and nothing is written twice.
* [Splice entries into hook manager YAML](splice-hook-manager-yaml.md) - hooks install inserts its entries as text at parsed offsets, so unrelated lines of lefthook.yml and pre-commit config stay as they were.
  * Referenced from code: tools/specfold/src/hooks/install.ts:123
  * Referenced from code: tools/specfold/src/hooks/install.ts:156
  * Referenced from code: tools/specfold/src/hooks/install.ts:267
  * Referenced from code: tools/specfold/src/yaml.ts:58
* [The brand is Ink & Vermilion](brand-ink-and-vermilion.md) - Specfold's visual identity: warm paper, near-black ink, one vermilion accent, a two-sheet mark, IBM Plex Sans and JetBrains Mono; kit only.
* [The CLI picks the next change, the sf-run skill runs it](queue-runner.md) - specfold next picks the next change and records one claim; the sf-run skill runs it; branches keep run results out of the queue; water marks only hint.
* [The framework is called Specfold](naming-specfold.md) - Specfold replaces the working names (kb, okf-openspec-kit); the CLI is specfold with alias sf, skills use the sf- prefix.
* [Tool-neutral first, Claude Code extras on top](tool-neutral-first.md) - The workflow runs on AGENTS.md, .agents/skills/, the CLI and CI; Claude Code hooks, subagents and skills are additions.
* [Unprefixed extension keys](unprefixed-extension-keys.md) - Specfold keeps its own frontmatter keys unprefixed although OKF v0.3 recommends x-<producer>-<name>, because renaming breaks every user bundle.
* [Upgrade file classes](upgrade-file-classes.md) - Which files an upgrade replaces, merges three ways or never touches, and why the installed release is the merge base.
  * Referenced from code: tools/specfold/src/upgrade/apply.ts:1
  * Referenced from code: tools/specfold/src/upgrade/config.ts:1
  * Referenced from code: tools/specfold/src/upgrade/plan.ts:1
