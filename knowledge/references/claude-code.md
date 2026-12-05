---
type: Reference
title: Claude Code features Specfold relies on
description: Skills, hooks, question tool, subagents, plan mode, worktrees, permission rules and claude --settings, as documented on 2026-10-26, 2026-11-04 and 2026-11-30.
status: draft
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:41+01:00 }
stale_after: 2027-03-05T20:25:28+01:00
sources:
  - id: skills
    resource: https://code.claude.com/docs/en/skills.md
  - id: hooks
    resource: https://code.claude.com/docs/en/hooks.md
  - id: tools
    resource: https://code.claude.com/docs/en/tools-reference.md
  - id: subagents
    resource: https://code.claude.com/docs/en/sub-agents.md
  - id: memory
    resource: https://code.claude.com/docs/en/memory.md
  - id: modes
    resource: https://code.claude.com/docs/en/permission-modes.md
  - id: worktrees
    resource: https://code.claude.com/docs/en/worktrees.md
  - id: env
    resource: https://code.claude.com/docs/en/env-vars.md
  - id: permissions
    resource: https://code.claude.com/docs/en/permissions.md
  - id: cli
    resource: https://code.claude.com/docs/en/cli-reference.md
  - id: settings
    resource: https://code.claude.com/docs/en/settings.md
---

# Skills and instructions

- Skills load from `.claude/skills/` (project, personal, enterprise, nested, plugins), not from `.agents/skills/`. A skill entry can be a symlink to a folder elsewhere; it loads once even if several locations point at it.[^skills]
- All `SKILL.md` frontmatter fields are optional (`name` defaults to the folder name; `description` is recommended). `description` plus `when_to_use` is cut off at 1,536 characters in the skill listing. Supporting files such as `references/` load when `SKILL.md` links them. Outside Claude Code (claude.ai, the Skills API) only `name`, `description`, `license`, `compatibility`, `metadata` and `allowed-tools` are accepted.
- `AGENTS.md` is read natively only when no `CLAUDE.md` or `CLAUDE.local.md` exists; `@AGENTS.md` in `CLAUDE.md` loads both. `.agents/` is never read as instructions.[^memory]

# Hooks

- Events include `SessionStart`, `PreToolUse`, `PostToolUse`, `Stop`, `SubagentStop`, `WorktreeCreate` and others (34 in total as of 2026-11-30).[^hooks]
- `SessionStart`: plain stdout is added to context.
- `PostToolUse`: exit 2 shows stderr to Claude; the tool has already run.
- `Stop`: exit 2, or JSON `decision: "block"` with a `reason`, keeps Claude working. After 8 consecutive blocks the next one is overridden (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`).
- Hook output to context is capped at 10,000 characters; longer output is saved to a file with a 2,000-character preview.

# Questions

- `AskUserQuestion` asks multiple-choice questions; the user picks an option or types free text through an automatic "Other" row or a notes field.[^tools] The question and option limits are no longer stated on the tools page (checked 2026-11-30).
- `askUserQuestionTimeout` (`60s`, `5m`, `10m`; off by default) closes a question and tells Claude the user may be away, so it continues on its own judgment. It does not apply to plan approval or other permission prompts, and its timer never starts in background sessions, screen reader mode or Remote Control sessions.

# Subagents and plan mode

- Frontmatter in `.claude/agents/*.md`: `name`, `description`, `tools`, `disallowedTools`, `model`, `permissionMode`, `maxTurns`, `skills`, `mcpServers`, `hooks`, `memory`, `background`, `effort`, `isolation` (`worktree`), `color`, `initialPrompt` and others. Unknown keys are silently ignored.[^subagents]
- `claude --agent <name>` runs the main session with the agent's prompt, tools and model; a non-empty agent prompt replaces the default system prompt, and `CLAUDE.md` still loads. `"agent": "<name>"` in `.claude/settings.json` makes it the project default. `permissionMode` is documented only for subagents, so Specfold starts the planner with `--permission-mode plan` as well (checked 2026-10-26).
- Nested subagents are possible: a subagent that has `Agent` in its tools can start others, up to the spawn depth below. Specfold lets only the orchestrator and `change-runner` do so ([agent layer](/architecture/agent-layer.md)).
- `AskUserQuestion` is always removed from subagents, even when listed in `tools`; `ExitPlanMode` is removed unless the subagent's `permissionMode` is `plan`. That is why the planner runs as the main session.
- Approving `ExitPlanMode` switches to auto mode or manual-approve (default) mode, chosen by the user.[^modes]

# Worktrees and limits

- `claude --worktree <name>` creates `.claude/worktrees/<name>/` on branch `worktree-<name>`. `worktree.baseRef` is `fresh` (default, remote default branch) or `head`. `.worktreeinclude` (gitignore syntax) copies ignored files into new worktrees. Subagent worktrees without changes are removed automatically, unless they are locked as described below.[^worktrees]
- `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` counts per session, nested subagents included; its default is at least 20. `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` sets how deep subagents nest: nested subagents are on by default, three layers deep, and `1` turns nesting off (checked 2026-12-05).[^env]
- `SendMessage` resumes a subagent that has returned, with its context.
- A subagent with `isolation: worktree` starts in a fresh worktree `.claude/worktrees/agent-<id>` on a branch of its own. Claude Code keeps that worktree locked while the session that started the subagent lives, also after the subagent returned (recorded run, second attempt), so `git worktree remove` and Specfold's `wt clean` refuse it until `git worktree unlock`.
- `EnterWorktree` does not work from a subagent (recorded run, first attempt, 2026-12-05): a subagent without `isolation` starts in the repository root, where Claude Code refuses the switch, and one with `isolation: worktree` may not switch to another worktree. The main session can enter an existing worktree under `.claude/worktrees/` with a `path`.
- In a worktree entered with `EnterWorktree`, hook commands still run `cd "$CLAUDE_PROJECT_DIR"` into the main checkout, for the main session and for a subagent alike; the hook event's `cwd` field carries the session's folder (hook probe, 2026-12-05). After a subagent's switch, the Bash guard still names the first worktree and refuses compound `cd ... && git ...` commands, while plain single commands work.
- The docs do not state whether a nested subagent's `worktree.baseRef: "head"` follows the worktree its parent works in.
- Orca lists Claude Code worktrees as an external worktree source, hidden until the user shows them, with no folder or branch scheme of its own (orca.dev docs, checked 2026-12-05). After the recorded run, with nobody watching, Orca showed only `main`.

# Permissions

Checked against the permissions page on 2026-11-04.[^permissions]

- Rules are evaluated deny, then ask, then allow; the first match in that order decides, and specificity does not change it. An allow rule can't carve an exception out of a matching ask or deny rule. Deny and ask rules from any settings scope beat allow rules from any other scope.
- Project `permissions.allow` rules apply only after the user accepts the workspace trust dialog; `ask` and `deny` rules apply right away.
- Bash rules match the whole command text. `*` matches any text, spaces included, and can stand at the start, in the middle or at the end. Everything before the first `*` is matched as written. A trailing ` *` (space, then the rule's only `*`) also matches the bare command, so `Bash(git push *)` matches `git push`; the space is part of the rule, so `Bash(ls *)` misses `lsof`.
- `:*` is an equivalent trailing wildcard (`Bash(ls:*)` = `Bash(ls *)`), recognized only at the end of a rule. The permission dialog writes the space form. A rule that has to end in a literal `:` followed by anything can't be written.
- Claude Code warns at startup about an allow rule with a `*` before the subcommand, such as `Bash(git * main)`.
- Compound commands are split at `&&`, `||`, `;`, `|`, `|&`, `&` and newlines. Deny and ask rules apply when any subcommand matches, also inside subshells, command substitutions and loops, in every mode. Deny and ask rules also match past any leading variable assignment.
- Bash rules match only the form Claude writes: `Bash(git push *)` misses `git -C . push`, `git -c x=y push` and `git 'push'`. The docs call argument-constraining patterns fragile and point at sandboxing or PreToolUse hooks for hard boundaries.
- `Bash(command:...)` parameter rules are ignored with a startup warning; use `Bash(<command> *)`.
- `Read(./path/**)` deny rules cover file tools and recognized Bash file commands, not `grep -r`.

## Extra settings with `--settings`

Checked against the CLI reference, the settings page and the permissions page on 2026-11-30 for `.claude/settings.unattended.json`.[^cli][^settings][^permissions]

- `claude --settings <file-or-json>` takes a path to a settings JSON file (a regular file of at most 2 MiB) or an inline JSON string, for that session only; it writes nothing.
- Its level sits above user, project and local settings and below managed settings. A key set there overrides the same key in the files, and a key left out keeps its value from them.
- Lists merge instead of overriding: `permissions.allow`, `ask` and `deny` from `--settings` are combined with those of every settings file, so each source adds rules without removing another's.
- A deny at any level can't be allowed by another, and deny rules from every source are checked before allow rules; so the deny rules of an extra file hold against the project's allow rules.
- Workspace trust gates only the `allow` rules of the project's `.claude/settings.json`; the docs name no such wait for a file passed with `--settings`.
- A `/path` in a rule from a `--settings` file resolves against that file's directory.
- `permissions.denyInsteadOfPrompting: true`, from user settings or `--settings`, turns calls that would wait on a prompt into denials (Claude Code v2.1.319 or later); Specfold renders `ask` as a deny rule instead, which needs no setting.
