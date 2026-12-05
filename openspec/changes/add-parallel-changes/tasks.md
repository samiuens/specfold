# Tasks

## 1. Change limit, spawn depth and slots

```yaml
files: [tools/specfold/src/parallel/limit.ts, tools/specfold/src/parallel/command.ts, tools/specfold/test/parallel.test.ts]
depends: []
scenarios: [specfold-parallel#not-a-number, specfold-parallel#set-without-a-value, specfold-parallel#change-limit-not-a-number, specfold-parallel#both-limits-set, specfold-parallel#from-local-settings, specfold-parallel#change-limit-written, specfold-parallel#default-change-limit, specfold-parallel#invalid-change-limit-falls-back-to-1, specfold-parallel#depth-from-project-settings, specfold-parallel#three-slots, specfold-parallel#slots-capped-by-the-limit, specfold-parallel#limit-too-low-for-change-runners, specfold-parallel#show-as-json, specfold-parallel#long-value-kept]
agent: implementer
```

- [x] 1.1 Add `readMaxChanges`, `writeMaxChanges`, `readSpawnDepth` and the exported `slots(limit, maxChanges)` (slots, implementers per runner, load) to `parallel/limit.ts`, as openspec/changes/add-parallel-changes/design.md "Slots and load" describes
  - Done when: `npx vitest run test/parallel.test.ts` in `tools/specfold` covers specfold-parallel#change-limit-written, specfold-parallel#default-change-limit, specfold-parallel#invalid-change-limit-falls-back-to-1, specfold-parallel#depth-from-project-settings, specfold-parallel#three-slots, specfold-parallel#slots-capped-by-the-limit and specfold-parallel#long-value-kept for `--changes`
- [x] 1.2 Accept `parallel set [<n>] [--changes <n>]`, both in one call writing both limits, and print in `parallel show`, text and JSON, the change limit, spawn depth, slots and load as lines like `change limit: 3 (from .specfold/local.yaml)`, `spawn depth: 2 (from .claude/settings.json)`, `slots: 3, 5 implementers per change runner` and `load: 15 implementers at once`, with 0 slots `slots: 0, 0 implementers per change runner (change runners need a subagent limit of at least 2)`
  - Done when: `npx vitest run test/parallel.test.ts` covers specfold-parallel#not-a-number, specfold-parallel#set-without-a-value, specfold-parallel#change-limit-not-a-number, specfold-parallel#both-limits-set, specfold-parallel#from-local-settings, specfold-parallel#limit-too-low-for-change-runners and specfold-parallel#show-as-json, and `npm run check` in `tools/specfold` passes

## 2. Next skips change worktrees

```yaml
files: [tools/specfold/src/queue/next.ts, tools/specfold/test/queue-next.test.ts]
depends: []
scenarios: [specfold-queue#change-worktree-exists, specfold-queue#only-change-in-a-worktree, specfold-queue#run-branch-exists, specfold-queue#remote-run-branch-exists, specfold-queue#ready-change-waiting-for-a-dependency, specfold-queue#claim-in-a-change-worktree, specfold-queue#main-checkout-holds-no-claim, specfold-queue#next-inside-a-linked-worktree]
agent: implementer
```

- [x] 2.1 Add an exported `inFlight(root, change)` to `queue/next.ts` returning the local branch, else the remote branch, else the worktree folder `.claude/worktrees/<change>`, and use it in `pickNext` for the skip and the `none` reason
  - Done when: `npx vitest run test/queue-next.test.ts` in `tools/specfold` covers specfold-queue#change-worktree-exists and specfold-queue#only-change-in-a-worktree and still passes the existing branch scenarios, and `npm run check` passes
- [x] 2.2 Make `next` read `.specfold/run.json` only from the checkout it runs in, a linked worktree counting as its own, with tests that write the claim into a linked worktree by hand
  - Done when: `npx vitest run test/queue-next.test.ts` covers specfold-queue#claim-in-a-change-worktree and specfold-queue#main-checkout-holds-no-claim
- [x] 2.3 Make `inFlight` look for `.claude/worktrees/<change>` in the main checkout, the parent of the absolute `git rev-parse --git-common-dir`, with its own helper in `queue/next.ts` (Q44), as openspec/changes/add-parallel-changes/design.md "Worktrees of the main checkout (Q43, Q44)" describes
  - Done when: `npx vitest run test/queue-next.test.ts` covers specfold-queue#next-inside-a-linked-worktree and still passes every other `next` scenario, and `npm run check` passes

## 3. Worktree commands

```yaml
files: [tools/specfold/src/wt/worktrees.ts, tools/specfold/src/wt/plan.ts, tools/specfold/src/wt/command.ts, tools/specfold/test/wt.test.ts, tools/specfold/test/wt-plan.test.ts]
depends: [1, 2]
scenarios: [specfold-wt#unknown-subcommand, specfold-wt#ready-outside-plan, specfold-wt#worktree-for-a-change, specfold-wt#change-branch-exists-locally, specfold-wt#change-branch-exists-on-origin, specfold-wt#worktree-folder-exists, specfold-wt#change-not-on-the-default-branch, specfold-wt#archived-change-refused, specfold-wt#starts-from-the-default-branch, specfold-wt#no-default-branch-to-start-from, specfold-wt#claim-written-into-the-worktree, specfold-wt#merged-and-unmerged, specfold-wt#merged-into-the-change-branch, specfold-wt#unknown-base, specfold-wt#squash-merged-change-branch-removed, specfold-wt#merged-task-branch-deleted, specfold-wt#unmerged-task-branch-kept, specfold-wt#checked-out-task-branch-kept, specfold-wt#two-independent-changes, specfold-wt#shared-capability, specfold-wt#batches-cut-at-the-slots, specfold-wt#no-slot, specfold-wt#summary-line-in-the-singular, specfold-wt#change-in-flight-left-out, specfold-wt#conflict-with-a-change-in-flight, specfold-wt#waiting-change-left-out, specfold-wt#ready-plan-as-json, specfold-wt#plan-as-json-without-ready, specfold-wt#wt-new-inside-a-linked-worktree, specfold-wt#worktree-of-the-base-branch-kept, specfold-wt#current-worktree-kept, specfold-wt#only-guarded-worktrees-kept, specfold-wt#merged-into-the-origin-default-branch]
agent: implementer
```

- [x] 3.1 Make `wt new` create `feat/<change>` at `origin/HEAD`, else `origin/main` (reuse `localBase` from `hooks/base.ts`), without upstream tracking (`git worktree add --no-track -b feat/<change> <path> <start>`), checking that the change is active in that start point's tree, refusing it with a hint to merge its plan PR, a taken local or remote branch and an existing folder with exit 1, and a missing start point with exit 2
  - Done when: `npx vitest run test/wt.test.ts` in `tools/specfold` covers specfold-wt#worktree-for-a-change, specfold-wt#change-branch-exists-locally, specfold-wt#change-branch-exists-on-origin, specfold-wt#worktree-folder-exists, specfold-wt#change-not-on-the-default-branch, specfold-wt#archived-change-refused, specfold-wt#starts-from-the-default-branch (including `git config branch.feat/add-export.merge` printing nothing) and specfold-wt#no-default-branch-to-start-from
- [x] 3.2 Make `wt new` write the claim `.specfold/run.json` (change, branch `feat/<change>`, started_at) into the new worktree and none in the checkout it runs in, as openspec/changes/add-parallel-changes/design.md "Branch, worktree and claim come from `wt new`" describes
  - Done when: `npx vitest run test/wt.test.ts` covers specfold-wt#claim-written-into-the-worktree
- [x] 3.3 Make `wt clean` also delete merged `omp/task/*` branches not checked out anywhere, list the others as kept, also when no worktree exists, and count a `feat/<change>` branch as merged when the base's tree holds its archive folder, with its own one-call `git ls-tree` check in `wt/` (Q35: no helper shared with `integrate/`), as openspec/changes/add-parallel-changes/design.md "`wt clean`, merged branches and `omp/task/*`" describes
  - Done when: `npx vitest run test/wt.test.ts` covers specfold-wt#merged-task-branch-deleted, specfold-wt#unmerged-task-branch-kept, specfold-wt#checked-out-task-branch-kept and specfold-wt#squash-merged-change-branch-removed and still passes specfold-wt#merged-and-unmerged, specfold-wt#merged-into-the-change-branch and specfold-wt#unknown-base
- [x] 3.4 Cut `wt plan` batches at the slots from `parallel/limit.ts`, at least one change per batch, and name slots, `parallel.max_changes` and the subagent limit in the last line, like `wt plan: 2 active changes in 2 batches, 1 slot (parallel.max_changes 1, subagent limit 20)`, and in the JSON keys `limit`, `maxChanges` and `slots`
  - Done when: `npx vitest run test/wt-plan.test.ts` covers specfold-wt#two-independent-changes, specfold-wt#shared-capability, specfold-wt#batches-cut-at-the-slots, specfold-wt#no-slot, specfold-wt#summary-line-in-the-singular and specfold-wt#plan-as-json-without-ready
- [x] 3.5 Add `wt plan --ready`: the ready order and archived-dependency test from `tasks/states.ts`, `inFlight` from `queue/next.ts`, conflicts with in-flight changes, `skipped` lines and JSON entries; `--ready` with another subcommand is a usage error
  - Done when: `npx vitest run test/wt-plan.test.ts test/wt.test.ts` covers specfold-wt#change-in-flight-left-out, specfold-wt#conflict-with-a-change-in-flight, specfold-wt#waiting-change-left-out, specfold-wt#ready-plan-as-json, specfold-wt#ready-outside-plan and specfold-wt#unknown-subcommand, and `npm run check` passes
- [x] 3.6 Make `wt new`, `wt clean` and `wt plan --ready`'s in-flight check use the main checkout's `.claude/worktrees/` (Q43): one helper in `wt/worktrees.ts` returns the main checkout as the parent of the absolute `git rev-parse --git-common-dir`, `wt plan` passes it as the root to `inFlight`, as openspec/changes/add-parallel-changes/design.md "Worktrees of the main checkout (Q43)" describes
  - Done when: `npx vitest run test/wt.test.ts test/wt-plan.test.ts` covers specfold-wt#wt-new-inside-a-linked-worktree and still passes every other `wt` scenario, and `npm run check` passes
- [x] 3.7 Make `wt clean` keep, with its reason, the worktree whose branch is the base ref (`--base <ref>`, else the default branch) and the worktree it runs from, and delete neither branch, without the guard alone making the exit 1, in `wt/worktrees.ts` (Q55, Q56), as openspec/changes/add-parallel-changes/design.md "`wt clean`, merged branches and `omp/task/*`" describes
  - Done when: `npx vitest run test/wt.test.ts` in `tools/specfold` covers specfold-wt#worktree-of-the-base-branch-kept, specfold-wt#current-worktree-kept and specfold-wt#only-guarded-worktrees-kept and still passes every other `wt clean` scenario, and `npm run check` passes
- [x] 3.8 Make `wt clean` without `--base` compare against `origin/HEAD`, else `origin/main`, as `wt new` resolves its start point, falling back to the local default branch when neither exists, in `wt/worktrees.ts` (Q58)
  - Done when: `npx vitest run test/wt.test.ts` in `tools/specfold` covers specfold-wt#merged-into-the-origin-default-branch and still passes every other `wt clean` scenario, and `npm run check` passes

## 4. Packet base check and main-session groups

```yaml
files: [tools/specfold/src/tasks/packet.ts, tools/specfold/src/tasks/rules.ts, tools/specfold/test/tasks-packet.test.ts, tools/specfold/test/tasks-rules.test.ts]
depends: []
scenarios: [specfold-tasks#packet-names-the-change-branch, specfold-tasks#base-in-packet-json, specfold-tasks#detached-head, specfold-tasks#outside-git-names-no-base, specfold-tasks#packet-for-a-group, specfold-tasks#unknown-role, specfold-tasks#main-session-group-accepted, specfold-tasks#packet-for-a-main-session-group]
agent: implementer
```

- [x] 4.1 Add `base` to `Packet` (current branch, else HEAD's commit id, else null outside git), a `## Base` section and the base-check rule of openspec/changes/add-parallel-changes/design.md "Packet base check (Q8)" to `renderPacket`
  - Done when: `npx vitest run test/tasks-packet.test.ts` in `tools/specfold` covers specfold-tasks#packet-names-the-change-branch, specfold-tasks#base-in-packet-json, specfold-tasks#detached-head and specfold-tasks#outside-git-names-no-base and still passes specfold-tasks#packet-for-a-group
- [x] 4.2 Accept the reserved `agent: main-session` in rule T7 without a role file, and make the packet of such a group say the orchestrator runs it in the main session with the user and no subagent takes it
  - Done when: `npx vitest run test/tasks-rules.test.ts test/tasks-packet.test.ts` covers specfold-tasks#main-session-group-accepted, specfold-tasks#packet-for-a-main-session-group and still passes specfold-tasks#unknown-role, and `npm run check` passes

## 5. Integrate command

```yaml
files: [tools/specfold/src/integrate/**, tools/specfold/src/commands.ts, tools/specfold/src/upgrade/skew.ts, tools/specfold/test/integrate-list.test.ts, tools/specfold/test/integrate-lock.test.ts, tools/specfold/test/upgrade-skew.test.ts]
depends: []
scenarios: [specfold-integrate#unknown-integrate-subcommand, specfold-integrate#unlock-with-change-and-stale, specfold-integrate#unlock-without-argument, specfold-integrate#outside-git, specfold-integrate#no-base-to-compare-with, specfold-integrate#finished-change-branch-listed, specfold-integrate#unfinished-change-left-out, specfold-integrate#archived-change-branch-listed, specfold-integrate#merged-change-branch-left-out, specfold-integrate#squash-merged-change-branch-left-out, specfold-integrate#earlier-finished-first, specfold-integrate#dependency-first, specfold-integrate#order-kept-after-archive, specfold-integrate#waits-for-a-dependency, specfold-integrate#waits-for-a-change-that-is-not-a-candidate, specfold-integrate#ready-to-integrate, specfold-integrate#integrated, specfold-integrate#integrated-branch-falls-behind, specfold-integrate#blocked-by-a-parked-question, specfold-integrate#blocked-by-a-malformed-questions-file, specfold-integrate#questions-of-an-archived-change, specfold-integrate#dependency-cycle, specfold-integrate#several-dependencies-waited-for, specfold-integrate#empty-queue, specfold-integrate#lock-held-line, specfold-integrate#malformed-lock-line, specfold-integrate#queue-as-json, specfold-integrate#malformed-lock-as-json, specfold-integrate#lock-taken, specfold-integrate#lock-held, specfold-integrate#lock-shared-by-worktrees, specfold-integrate#lock-for-a-non-candidate, specfold-integrate#lock-taken-as-json, specfold-integrate#lock-held-as-json, specfold-integrate#stale-lock-reported, specfold-integrate#old-lock, specfold-integrate#malformed-lock-is-stale, specfold-integrate#start-time-not-a-date, specfold-integrate#own-lock-removed, specfold-integrate#lock-of-another-change-kept, specfold-integrate#own-change-on-a-malformed-lock, specfold-integrate#live-lock-not-removed-as-stale, specfold-integrate#stale-lock-removed-on-request, specfold-integrate#malformed-lock-removed-on-request, specfold-integrate#no-lock-to-remove, specfold-integrate#unlock-as-json, specfold-integrate#nothing-to-unlock-as-json, specfold-integrate#old-cli-refuses-to-lock]
agent: implementer
```

- [x] 5.1 Add `integrate/queue.ts`: candidates (finished or archived on the branch, not merged by `git cherry` or by an archive folder on the base, found with its own one-call `git ls-tree` check in `integrate/` (Q35: no helper shared with `wt/`)) and the deterministic queue order, read from branches with git plumbing, as openspec/changes/add-parallel-changes/design.md "Merge queue CLI" describes
  - Done when: `npx vitest run test/integrate-list.test.ts` in `tools/specfold` covers specfold-integrate#finished-change-branch-listed, specfold-integrate#unfinished-change-left-out, specfold-integrate#archived-change-branch-listed, specfold-integrate#merged-change-branch-left-out, specfold-integrate#squash-merged-change-branch-left-out, specfold-integrate#earlier-finished-first, specfold-integrate#dependency-first and specfold-integrate#order-kept-after-archive
- [x] 5.2 Add the candidate states and reasons to `integrate/queue.ts`: cycles, open or malformed `questions.md` in the active else the archive folder, unmet dependencies, integrated, ready
  - Done when: `npx vitest run test/integrate-list.test.ts` covers specfold-integrate#waits-for-a-dependency, specfold-integrate#waits-for-a-change-that-is-not-a-candidate, specfold-integrate#ready-to-integrate, specfold-integrate#integrated, specfold-integrate#integrated-branch-falls-behind, specfold-integrate#blocked-by-a-parked-question, specfold-integrate#blocked-by-a-malformed-questions-file, specfold-integrate#questions-of-an-archived-change, specfold-integrate#dependency-cycle and specfold-integrate#several-dependencies-waited-for
- [x] 5.3 Add `integrate/lock.ts`: the lock file in the git common dir with `host`, `change` and `started_at`, created exclusively, stale after 6 hours or when malformed (a `started_at` that is not a date included), the lock object with `stale` and `malformed`, and the unlock rules (`unlock <change>` refusing a malformed lock and naming `integrate unlock --stale`)
  - Done when: `npx vitest run test/integrate-lock.test.ts` covers specfold-integrate#lock-taken, specfold-integrate#lock-held, specfold-integrate#lock-shared-by-worktrees, specfold-integrate#stale-lock-reported, specfold-integrate#old-lock, specfold-integrate#malformed-lock-is-stale, specfold-integrate#start-time-not-a-date, specfold-integrate#own-lock-removed, specfold-integrate#lock-of-another-change-kept, specfold-integrate#own-change-on-a-malformed-lock, specfold-integrate#live-lock-not-removed-as-stale, specfold-integrate#stale-lock-removed-on-request, specfold-integrate#malformed-lock-removed-on-request and specfold-integrate#no-lock-to-remove
- [x] 5.4 Register `integrate` in `integrate/command.ts` and import it in `commands.ts`, with usage errors, the base check, `lock` refusing a non-candidate, the lock line, and the JSON of `list`, `lock` and `unlock`
  - Done when: `npx vitest run test/integrate-list.test.ts test/integrate-lock.test.ts` covers specfold-integrate#unknown-integrate-subcommand, specfold-integrate#unlock-with-change-and-stale, specfold-integrate#unlock-without-argument, specfold-integrate#outside-git, specfold-integrate#no-base-to-compare-with, specfold-integrate#empty-queue, specfold-integrate#lock-held-line, specfold-integrate#malformed-lock-line, specfold-integrate#queue-as-json, specfold-integrate#malformed-lock-as-json, specfold-integrate#lock-for-a-non-candidate, specfold-integrate#lock-taken-as-json, specfold-integrate#lock-held-as-json, specfold-integrate#unlock-as-json and specfold-integrate#nothing-to-unlock-as-json through the CLI
- [x] 5.5 Count `integrate lock` and `integrate unlock` as writes in `upgrade/skew.ts`
  - Done when: `npx vitest run test/upgrade-skew.test.ts` covers specfold-integrate#old-cli-refuses-to-lock and `writes("integrate", ["list"], {})` being false, and `npm run check` passes

## 6. Knowledge profile

```yaml
files: [tools/specfold/src/profile.ts, tools/specfold/test/profile-setting.test.ts]
depends: []
scenarios: [specfold-profile#parallel-skills-left-out, specfold-profile#runner-skill-left-out]
agent: implementer
```

- [x] 6.1 Add `.agents/skills/sf-parallel/` and `.agents/skills/sf-integrate/` to `KNOWLEDGE_EXCLUDED`, and the two skill files and `.claude/agents/change-runner.md` to the path list of `profile-setting.test.ts`
  - Done when: `npx vitest run test/profile-setting.test.ts` in `tools/specfold` covers specfold-profile#parallel-skills-left-out, and `npm run check` passes

## 7. omp roles skip the change runner

```yaml
files: [tools/specfold/src/agents/omp.ts, tools/specfold/test/agents-omp.test.ts]
depends: []
scenarios: [specfold-agents-sync#change-runner-left-out-for-omp, specfold-agents-sync#roles-written, specfold-agents-sync#not-listed]
agent: implementer
```

- [x] 7.1 Skip `change-runner` next to `planner` in `agents/omp.ts`
  - Done when: `npx vitest run test/agents-omp.test.ts` in `tools/specfold` covers specfold-agents-sync#change-runner-left-out-for-omp and still passes specfold-agents-sync#roles-written, and `npm run check` passes

## 8. Hook probe

```yaml
files: [openspec/changes/add-parallel-changes/brief.md, openspec/changes/add-parallel-changes/knowledge.md]
depends: []
scenarios: []
agent: main-session
```

- [x] 8.1 In the main session with the user (Q24): create the scratch change `scratch-hook-probe` with `openspec new change scratch-hook-probe`, run `node scripts/specfold.mjs wt new scratch-hook-probe` with the bundled CLI as it is now (the old `wt new`: branch `scratch-hook-probe` from `HEAD`, no claim), start a subagent that runs `EnterWorktree` on that worktree, edits a file there, commits the edit and stops; record in knowledge.md's notes whether `claude-post-tool-use` and `claude-stop` ran against the worktree or the main checkout (openspec/changes/add-parallel-changes/design.md "Risks / Trade-offs", Q19); then remove the worktree, delete the branch `scratch-hook-probe` (`git branch -D scratch-hook-probe`) and delete the scratch change folder
  - Done when: knowledge.md's notes record the finding, `git worktree list` and `git branch --list '*scratch-hook-probe*'` name no scratch worktree or branch, and `openspec/changes/scratch-hook-probe/` does not exist
- [x] 8.2 If the hooks ran against the main checkout, ask the user how to proceed before any hook command changes, add the answer to brief.md with `spec-writer`, and, when the answer is a fix in `tools/specfold/src/hooks/install.ts`, have `spec-writer` add a new task group for it after the user agrees, never editing that file in this group
  - Done when: brief.md holds the answer as a decision and `node scripts/specfold.mjs change check add-parallel-changes` exits 0, or knowledge.md's notes say the hooks ran against the worktree and no question was needed

## 9. Spawn depth

```yaml
files: [.claude/settings.json, template/.claude/settings.json]
depends: []
scenarios: []
agent: implementer
```

- [x] 9.1 Set `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` to `"2"` in `template/.claude/settings.json` and copy the file to `.claude/settings.json`
  - Done when: `grep -n '"CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH": "2"' template/.claude/settings.json .claude/settings.json` prints a line for each and `diff template/.claude/settings.json .claude/settings.json` prints nothing

## 10. Change runner role

```yaml
files: [template/.claude/agents/**, .claude/agents/**]
depends: [8, 9]
scenarios: []
agent: implementer
```

- [x] 10.1 Write `template/.claude/agents/change-runner.md` after openspec/changes/add-parallel-changes/design.md "Agent layer" and "Change runner contract": `model: opus`, `effort: high`, `maxTurns: 200`, a description naming the input prompt and the four final words, `skills: [sf-apply]`, no `isolation`, tools `Agent(implementer, verifier, knowledge-curator, spec-writer)`, `EnterWorktree` and the rest, the implementer's `claude-no-push` PreToolUse hook, `EnterWorktree` first, sf-run's unattended rules, verify without archive, integrate mode (rebase, regeneration, re-verify, one fix round then park, the outward checks of `push`, `open-pr`, the merge method and force-push before archive (Q34), archive, sync), parks through `questions add`, final messages with the contract's fields
  - Done when: `grep -c "isolation" template/.claude/agents/change-runner.md` prints 0, `grep -nE "^tools:.*Agent\(implementer, verifier, knowledge-curator, spec-writer\)" template/.claude/agents/change-runner.md` prints a line, `grep -c "EnterWorktree"` prints at least 2, `grep -n` finds each of `claude-no-push`, `rebase --abort`, `open-pr`, `merge-pr` and `force-push`, and each of `DONE`, `PARKED`, `FAILED` and `TAKEN` is found by `grep -w` in the file
- [x] 10.2 Check that every other role keeps `Agent` out of its tools (the planner keeps only `Agent(plan-critic)`), and fix any that does not
  - Done when: `grep -L "Agent" template/.claude/agents/{knowledge-curator,plan-critic,scout,spec-writer,verifier}.md` lists all five and `grep -n "disallowedTools: Agent" template/.claude/agents/implementer.md` prints a line
- [x] 10.3 Copy the roles to the kit's `.claude/agents/`
  - Done when: `diff -r template/.claude/agents .claude/agents` prints nothing

## 11. Orchestrator and integrate skills

```yaml
files: [template/.agents/skills/sf-parallel/**, template/.agents/skills/sf-integrate/**, .agents/skills/sf-parallel/**, .agents/skills/sf-integrate/**]
depends: [8, 9]
scenarios: []
agent: implementer
```

- [x] 11.1 Write `template/.agents/skills/sf-parallel/SKILL.md` after openspec/changes/add-parallel-changes/design.md "Agent layer" and "Change runner contract": preflight (refusing at 0 slots and pointing to `sf-run`), `wt plan --ready --json`, `wt new` and a background `change-runner` per free slot with the contract's input prompt, collecting and resuming, attended questions and retro, the merge queue loop with `integrate lock` (resume in integrate mode, a `permissions` park when one of the outward checks before archive (`push`, `open-pr`, the merge method, force-push; Q34) fails, asked live per the permission it names when attended, push late with `--force-with-lease` only when reported, merge with the reported `merge_method`), PR, merge or wait, `wt clean`, `integrate unlock`, report; a description of at most 60 tokens
  - Done when: `node scripts/check-skills.mjs template/.agents/skills` exits 0 and `grep -n` on the file finds each of `0 slots`, `sf-run`, `wt plan --ready`, `integrate lock`, `integrate unlock`, `wt clean`, `force-with-lease` and `mode: integrate`
- [x] 11.2 Write `template/.agents/skills/sf-integrate/SKILL.md`: the attended merge of the waiting PRs in `integrate list` order (per change `integrate lock`, rebase, regenerate, re-verify, the outward checks of `push`, `open-pr`, the merge method and force-push before archive (Q34), ask once, merge, `wt clean`, `integrate unlock`) for `merge-pr: ask`
  - Done when: `node scripts/check-skills.mjs template/.agents/skills` exits 0 and `grep -n` on the file finds each of `integrate list`, `integrate lock`, `integrate unlock` and `wt clean`
- [x] 11.3 Copy the two skills to the kit's `.agents/skills/`
  - Done when: `diff -r` of each of the two template skill folders with its kit copy prints nothing, `node scripts/check-skills.mjs .agents/skills` exits 0, and `node scripts/specfold.mjs stats` lists `skill sf-parallel` and `skill sf-integrate` at 60 tokens or fewer

## 12. Runner and apply skills

```yaml
files: [template/.agents/skills/sf-run/**, template/.agents/skills/sf-apply/**, .agents/skills/sf-run/**, .agents/skills/sf-apply/**]
depends: [8, 9]
scenarios: []
agent: implementer
```

- [x] 12.1 Update `template/.agents/skills/sf-run/SKILL.md` after openspec/changes/add-parallel-changes/design.md "Agent layer": `next` without `--claim`, then `wt new <change>` (which writes the claim into the worktree) and `EnterWorktree` (or `cd` in other tools) before the first write; when `wt new` refuses because the branch or folder is taken, `next` again, any other refusal stops the run and is reported (Q37); resume into an existing worktree, re-attaching a `feat/<change>` branch without one with `git worktree add`; the finish through the queue loop with the lock and the outward checks of `push`, `open-pr`, the merge method and force-push before archive (Q34); after `ExitWorktree` with `keep`, `wt clean` from the main checkout, whose removal of the worktree removes the claim and is the release, and `next --release` only for a run that gives up inside the worktree (Q41); a pointer to `sf-parallel` when `parallel.max_changes` is above 1
  - Done when: `grep -n` on the file finds each of `wt new`, `git worktree add`, `ExitWorktree`, `integrate lock`, `wt clean`, `next --release`, `force-push` and `sf-parallel`, and `node scripts/check-skills.mjs template/.agents/skills` exits 0
- [x] 12.2 Update `template/.agents/skills/sf-apply/SKILL.md`: "Several changes at once" points to `sf-parallel`, the spawn rule reads "only the orchestrator and change runners spawn", a group with `agent: main-session` is worked by the orchestrator itself with the user, "In omp" unchanged
  - Done when: `grep -n` on the file finds `sf-parallel` and `main-session`, and the "In omp" section is byte-identical to before (`git diff` shows no line in it)
- [x] 12.3 Copy the two skills to the kit's `.agents/skills/`
  - Done when: `diff -r` of each of the two template skill folders with its kit copy prints nothing and `node scripts/check-skills.mjs .agents/skills template/.agents/skills` exits 0

## 13. Settings notes, docs and upgrade note

```yaml
files: [template/specfold.yaml, specfold.yaml, template/README.md, docs/workflow.md, upgrade/notes/*.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 13.1 Add a commented note after the `queue` block of `template/specfold.yaml` and the kit's `specfold.yaml` that `parallel.max_changes` is personal, lives in `.specfold/local.yaml` and is set with `specfold parallel set --changes <n>`, with `# parallel:` and `#   max_changes: 1` commented out
  - Done when: `grep -n "max_changes" template/specfold.yaml specfold.yaml` prints a commented line for each, and `npx vitest run test/repo.test.ts` passes in `tools/specfold`
- [x] 13.2 Name `parallel set --changes <n>` and `sf-parallel` in `template/README.md` and rewrite "Working in parallel" in `docs/workflow.md` for `sf-parallel`, the merge queue, `sf-integrate` and the `sf-run` fallback
  - Done when: `grep -n "sf-parallel" template/README.md docs/workflow.md` prints a line for each
- [x] 13.3 Write `upgrade/notes/<version>.md` for the next minor version after the latest release in `.release-please-manifest.json` at apply time (0.10.0 when it still reads 0.9.0; add to an existing file): `wt new` now creates `feat/<change>` from the default branch and writes the claim into the worktree; old `<change>` branches keep working with `wt clean`, nothing to migrate
  - Done when: the notes file holds that line and `node tools/specfold/release.mjs check` passes

## 14. Hooks follow the session's worktree

```yaml
files: [tools/specfold/src/hooks/command.ts, tools/specfold/src/hooks/run.ts, tools/specfold/src/hooks/claude.ts, tools/specfold/test/hooks-claude.test.ts]
depends: [8]
scenarios: [specfold-hooks#posttooluse-in-an-entered-worktree, specfold-hooks#stop-in-an-entered-worktree, specfold-hooks#no-cwd-falls-back]
agent: implementer
```

- [x] 14.1 For `hook claude-*` names, read the stdin event once in `hooks/command.ts` before `requireConfig`, resolve the root from its `cwd` with the current folder as fallback, and pass the parsed event in `HookContext` (`hooks/run.ts`); make `postToolUse` and `noPush` use it instead of reading stdin and `stop` receive it, as openspec/changes/add-parallel-changes/design.md "Hooks follow the session's worktree (Q42)" describes; git hooks read no stdin and keep resolving from the current folder
  - Done when: `npx vitest run test/hooks-claude.test.ts` in `tools/specfold` covers specfold-hooks#posttooluse-in-an-entered-worktree, specfold-hooks#stop-in-an-entered-worktree and specfold-hooks#no-cwd-falls-back with a linked worktree made by `git worktree add`, and `npm test` and `npm run check` pass

## 15. Bundle, generated files and skill links

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, .claude/skills/**, template/.claude/skills/**, .omp/agents/**, tools/specfold/test/agents-sync.test.ts, tools/specfold/test/init.test.ts, tools/specfold/test/init-profile.test.ts, tools/specfold/test/template-profiles.test.ts, tools/specfold/test/knowledge-profile.test.ts, tools/specfold/test/template-manifest.test.ts]
depends: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
scenarios: []
agent: implementer
```

- [x] 15.1 Rebuild the bundle into both copies, refresh the template manifest with `npx vitest run test/template-manifest.test.ts -u` and regenerate the command reference with `node tools/specfold/docs.mjs`; where a listed test counts the template's skills or roles, update its expectation for `sf-parallel`, `sf-integrate` and `change-runner`, and nothing else
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, and `npm test` and `npm run check` in `tools/specfold` pass
- [x] 15.2 Run `node scripts/specfold.mjs agents sync` in the kit and `cd template && node scripts/specfold.mjs agents sync` to link `sf-parallel` and `sf-integrate`, generating no `.omp/agents/change-runner.md`
  - Done when: `node scripts/specfold.mjs agents sync --check` in the kit and `cd template && node scripts/specfold.mjs agents sync --check` each exit 0, `git status --porcelain .omp/agents` prints nothing, and `node scripts/specfold.mjs parallel show` names spawn depth 2 from `.claude/settings.json`

## 16. Claim an agent worktree

```yaml
files: [tools/specfold/src/wt/worktrees.ts, tools/specfold/src/wt/command.ts, tools/specfold/test/wt.test.ts, tools/specfold/test/wt-claim.test.ts]
depends: [3]
scenarios: [specfold-wt#unknown-subcommand, specfold-wt#resume-outside-claim, specfold-wt#agent-worktree-claimed, specfold-wt#claim-without-a-default-branch, specfold-wt#claim-in-the-main-checkout, specfold-wt#claim-in-a-dirty-worktree, specfold-wt#claim-of-a-change-not-on-the-default-branch, specfold-wt#claimed-branch-exists-locally, specfold-wt#claimed-branch-exists-on-origin, specfold-wt#claimed-branch-resumed, specfold-wt#empty-agent-branch-deleted-on-resume, specfold-wt#agent-branch-with-commits-kept-on-resume, specfold-wt#resumed-branch-held-by-another-worktree, specfold-wt#resume-without-the-branch]
agent: implementer
```

- [x] 16.1 Add an exported `claimWorktree(root, change, resume, log)` to `wt/worktrees.ts` as openspec/changes/add-parallel-changes/design.md "Change runners claim their agent worktree with `wt claim` (Q60, Q61)" describes: refuse in the main checkout and in a dirty tree, check the change in the start point's tree and the taken branch as `newWorktree` does, `git branch -m feat/<change>` and `git reset --hard <start>`, or with `resume` switch to the existing local `feat/<change>` unless another worktree holds it and delete the left-behind agent branch when it has no commits beyond the start point, else keep it with a line (Q63), then write the claim, copy the included files from the main checkout and run `setupWorktree`, reusing `newWorktree`'s helpers; messages in the existing `wt` style (Q57)
  - Done when: `npx vitest run test/wt-claim.test.ts` in `tools/specfold` covers specfold-wt#agent-worktree-claimed, specfold-wt#claim-without-a-default-branch, specfold-wt#claim-in-the-main-checkout, specfold-wt#claim-in-a-dirty-worktree, specfold-wt#claim-of-a-change-not-on-the-default-branch, specfold-wt#claimed-branch-exists-locally, specfold-wt#claimed-branch-exists-on-origin, specfold-wt#claimed-branch-resumed, specfold-wt#empty-agent-branch-deleted-on-resume, specfold-wt#agent-branch-with-commits-kept-on-resume, specfold-wt#resumed-branch-held-by-another-worktree and specfold-wt#resume-without-the-branch with linked worktrees made by `git worktree add`, and `npm run check` passes
- [x] 16.2 Accept `wt claim <change> [--resume]` in `wt/command.ts`: usage line, the five subcommands in the unknown-subcommand message, one change name, `--resume` only with `claim`, exit 1 on a refusal and 2 on usage or environment errors
  - Done when: `npx vitest run test/wt.test.ts` covers specfold-wt#unknown-subcommand and specfold-wt#resume-outside-claim, and `npm test` and `npm run check` in `tools/specfold` pass

## 17. Change runner claims its agent worktree

```yaml
files: [template/.claude/agents/change-runner.md, .claude/agents/change-runner.md, template/.agents/skills/sf-parallel/**, .agents/skills/sf-parallel/**, template/.agents/skills/sf-integrate/**, .agents/skills/sf-integrate/**, template/.agents/skills/sf-run/**, .agents/skills/sf-run/**, docs/workflow.md]
depends: [10, 11, 12, 13]
scenarios: []
agent: implementer
```

- [x] 17.1 Update `template/.claude/agents/change-runner.md` after openspec/changes/add-parallel-changes/design.md "Change runner contract" and "Agent layer" (Q60, Q61): `isolation: worktree`, `EnterWorktree` dropped from `tools`, the input prompt without a `worktree:` line and with the optional line `resume: yes` (Q62), a Start section whose first command is `node scripts/specfold.mjs wt claim <change>` (with `--resume` when the prompt holds `resume: yes`), `TAKEN` with `expected` and `found` when `wt claim` refuses a taken branch and `FAILED` with `step: claim` on any other refusal; copy it to the kit's `.claude/agents/`
  - Done when: `grep -c "EnterWorktree" template/.claude/agents/change-runner.md` prints 0, `grep -n "^isolation: worktree$"` and `grep -n "wt claim <change> --resume"` on the file each print a line, `grep -c "worktree: .claude"` on it prints 0, and `diff template/.claude/agents/change-runner.md .claude/agents/change-runner.md` prints nothing
- [x] 17.2 Update `template/.agents/skills/sf-parallel/SKILL.md`: no `wt new` (each runner claims its own agent worktree), the runner prompt without a `worktree:` line, a `TAKEN` runner frees its slot for the next change, and the restart rule of the contract (when `feat/<change>` exists, remove the stale agent worktree holding it, found with `git worktree list`, with `git worktree remove`, never forced, then start a fresh runner with `resume: yes`, Q62; a dirty stale worktree is kept untouched and reported like `FAILED` with the dirty path, and the next change is taken, Q64); copy it to the kit's `.agents/skills/`
  - Done when: `grep -c "wt new"` and `grep -c "worktree: .claude"` on the file each print 0, `grep -n` finds `git worktree remove` and `resume: yes`, `node scripts/check-skills.mjs template/.agents/skills .agents/skills` exits 0, the kit copy is identical (`diff -r`), and `node scripts/specfold.mjs stats` lists `skill sf-parallel` at 60 tokens or fewer
- [x] 17.3 Update the orchestrator flow's other mentions: `sf-integrate` rebases `feat/<change>` in the worktree that holds it (`git worktree list`, such as a runner's agent worktree), else in one made with `git worktree add .claude/worktrees/<change> feat/<change>`, never with `wt new`, which refuses an existing branch; `sf-run`'s resume enters the worktree that holds `feat/<change>`, also an agent worktree left by `sf-parallel`, while its own start keeps `wt new` and `EnterWorktree`; `docs/workflow.md` "Several changes at once" says each change runner claims its agent worktree with `specfold wt claim <change>`, and the fallback keeps `wt new`; copy the two skills to the kit
  - Done when: `grep -c "wt new" template/.agents/skills/sf-integrate/SKILL.md` prints 0, `grep -n "git worktree list"` finds a line in `template/.agents/skills/sf-integrate/SKILL.md` and in `template/.agents/skills/sf-run/SKILL.md`, `grep -n "wt claim" docs/workflow.md` prints a line, `diff -r` of each template skill folder with its kit copy prints nothing, and `node scripts/check-skills.mjs template/.agents/skills .agents/skills` exits 0

## 18. Bundle and generated files for `wt claim`

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, tools/specfold/test/template-manifest.test.ts]
depends: [15, 16, 17]
scenarios: []
agent: implementer
```

- [x] 18.1 Rebuild the bundle into both copies, refresh the template manifest with `npx vitest run test/template-manifest.test.ts -u` and regenerate the command reference with `node tools/specfold/docs.mjs`, as group 15 did
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, `grep -n "wt claim" docs/commands.md` prints a line, `node scripts/specfold.mjs agents sync --check` exits 0, and `npm test` and `npm run check` in `tools/specfold` pass

## 19. Attended runs, the ready rule and locked agent worktrees

```yaml
files: [template/.claude/agents/change-runner.md, .claude/agents/change-runner.md, template/.agents/skills/sf-parallel/**, .agents/skills/sf-parallel/**]
depends: [17]
scenarios: []
agent: implementer
```

- [x] 19.1 Update `template/.claude/agents/change-runner.md` after openspec/changes/add-parallel-changes/design.md "Change runner contract" and "Agent layer" (Q67): the input prompt gains the line `run: attended` or `run: unattended`, also named in the description; with `run: unattended` integrate mode keeps today's outward checks against `permissions show --unattended --json`; with `run: attended` it runs them against `permissions show --json`, parks on none set to `ask` (`push`, `open-pr`, a needed force-push under `force-push: ask`) and still reports `force_push` and `merge_method` in `DONE`; copy it to the kit's `.claude/agents/`
  - Done when: `grep -n` on `template/.claude/agents/change-runner.md` finds each of `run: attended`, `run: unattended`, `permissions show --json` and `permissions show --unattended --json`, `grep -nE "^description:.*run"` on it prints a line, and `diff template/.claude/agents/change-runner.md .claude/agents/change-runner.md` prints nothing
- [ ] 19.2 Update `template/.agents/skills/sf-parallel/SKILL.md` after openspec/changes/add-parallel-changes/design.md "Change runner contract" and "Agent layer" (Q66-Q68): every runner prompt, also the resume in integrate mode and the restart with `resume: yes`, carries `run: attended` or `run: unattended` as the run is; attended, ask live per `push`, `force-push` and `open-pr` when they are `ask`, right before each action; the merge queue loop takes the first `ready` change whose runner has returned `DONE` in apply mode, the others wait; after a change merged, `git worktree unlock` on that runner's agent worktree (found with `git worktree list`), then `wt clean`; copy it to the kit's `.agents/skills/`
  - Done when: `grep -n` on `template/.agents/skills/sf-parallel/SKILL.md` finds each of `run: attended`, `run: unattended`, `returned DONE` and `git worktree unlock`, `node scripts/check-skills.mjs template/.agents/skills .agents/skills` exits 0, `diff -r template/.agents/skills/sf-parallel .agents/skills/sf-parallel` prints nothing, and `node scripts/specfold.mjs stats` lists `skill sf-parallel` at 60 tokens or fewer

## 20. Recorded run: setup and planning

```yaml
files: [examples/runs/parallel/setup.md]
depends: [18]
scenarios: []
agent: main-session
```

- [x] 20.1 In the main session with the user (Q24): copy the sample app outside the kit with this branch's payload, as the omp run did, ask the user which remote to use (a scratch GitHub repository for the PR steps, or a bare local remote where they are recorded as skipped), and record the setup in `examples/runs/parallel/setup.md`
  - Done when: the copy passes `node scripts/specfold.mjs doctor` and `parallel show` there names 2 slots after `parallel set --changes 2`
- [x] 20.2 Plan three small ready changes there with the planner and the user: two independent, one declaring `x-depends-on` on one of them, two of them adding a concept to the same knowledge folder so their `index.md` conflicts; merge their plan PRs so `wt new` finds them on the default branch, and add the plan to `setup.md`
  - Done when: `node scripts/specfold.mjs status --ready` in the copy lists all three and `wt plan --ready` puts the two independent ones in one batch
- [x] 20.3 In the main session with the user: reset the copy after the failed first attempt (Q60): remove the worktrees `.claude/worktrees/add-priorities` and `.claude/worktrees/add-tags` with `git worktree remove` and delete the branches `feat/add-priorities` and `feat/add-tags`, locally and on `origin` if pushed; copy the payload of groups 16-18 into the copy again (`scripts/specfold.mjs`, `.claude/agents/change-runner.md`, the skills `sf-parallel`, `sf-integrate` and `sf-run`); and add a section "First attempt" to `examples/runs/parallel/setup.md` recording that the change runners could not enter the worktrees `wt new` had made, because Claude Code refuses `EnterWorktree` from a subagent, and how the copy was reset
  - Done when: in the copy `git worktree list` shows only the main checkout, `git branch --list 'feat/*'` and `git ls-remote origin 'refs/heads/feat/*'` print nothing, its `scripts/specfold.mjs` is identical to the kit's `template/scripts/specfold.mjs`, `wt plan --ready` again puts `add-priorities` and `add-tags` in one batch, and `grep -n "First attempt" examples/runs/parallel/setup.md` in the kit prints a line

## 21. Recorded run: run and README

```yaml
files: [examples/runs/parallel/README.md, examples/README.md]
depends: [19, 20]
scenarios: []
agent: main-session
```

- [ ] 21.1 In the main session with the user: run `sf-parallel` in the copy: two runners in parallel, the dependent change after its dependency merged, one rebase with a regenerated `index.md` and a re-verify, all three merged in queue order, `wt clean` and `integrate list` empty at the end; note what Orca shows of the worktrees
  - Done when: the copy's default branch holds the three archived changes in order, `git worktree list` shows only the main checkout, and `integrate list` prints `no changes to integrate` and `lock: free`
- [ ] 21.2 Write `examples/runs/parallel/README.md` (setup from `setup.md`, timeline, final messages, the rebase and re-verify, merges, Orca notes, findings) and link it from `examples/README.md`
  - Done when: the README holds those sections and `grep -n "runs/parallel" examples/README.md` prints a line

## 22. CI run

```yaml
files: [.github/workflows/cli.yml]
depends: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
scenarios: []
agent: implementer
```

- [ ] 22.1 Run every step of `.github/workflows/cli.yml` locally, each in its working directory, without editing the workflow; a failing step is not fixed here but returned as a split proposal naming the step, its output and the group whose files the fix needs
  - Done when: every step exits 0, including `node tools/specfold/upgrade-fixtures.mjs` and `node scripts/specfold.mjs gate --base origin/main --local`

## 23. Knowledge

```yaml
files: [knowledge/**]
depends: [22]
scenarios: []
agent: knowledge-curator
```

- [ ] 23.1 Write the decision `decisions/parallel-changes-and-merge-queue.md` with the considered options from knowledge.md's notes, and the capability card `capabilities/specfold-integrate.md`
  - Done when: `node scripts/specfold.mjs validate` exits 0
- [ ] 23.2 Write the runbook `runbooks/run-parallel-changes-with-orca.md` from the recorded run
  - Done when: `node scripts/specfold.mjs validate` exits 0
- [ ] 23.3 Update the cards, the agent layer, the CLI architecture, the Claude Code reference, the two backlog items and the four decisions listed in knowledge.md; the Claude Code reference and the agent layer take the corrected facts of openspec/changes/add-parallel-changes/design.md "Claude Code facts" (no `EnterWorktree` from a subagent, `isolation: worktree` makes `.claude/worktrees/agent-<id>`), and `capabilities/specfold-wt.md` covers `wt claim` (Q60, Q61)
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-parallel-changes` reports no K-rule errors
- [ ] 23.4 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## Workflow follow-up

- Archive the change, then run `specfold sync add-parallel-changes`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
