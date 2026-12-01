# Specfold upgrade: 0.2.1 to 0.8.0

## Conflicts (0)

None.

## Changes

| Path | Action |
| --- | --- |
| `.agents/skills/sf-apply/SKILL.md` | replace |
| `.agents/skills/sf-capture/references/types.md` | replace |
| `.agents/skills/sf-interview/SKILL.md` | replace |
| `.agents/skills/sf-migrate/SKILL.md` | replace |
| `.agents/skills/sf-migrate/references/conversion.md` | replace |
| `.agents/skills/sf-migrate/references/plan.md` | replace |
| `.agents/skills/sf-migrate/references/report.md` | replace |
| `.agents/skills/sf-plan/SKILL.md` | replace |
| `.agents/skills/sf-questions/SKILL.md` | add |
| `.agents/skills/sf-run/SKILL.md` | add |
| `.claude/agents/implementer.md` | replace |
| `.claude/agents/plan-critic.md` | add |
| `.claude/agents/planner.md` | replace |
| `.specfold/profiles/knowledge/.github/pull_request_template.md` | add |
| `.specfold/profiles/knowledge/AGENTS.md` | add |
| `.specfold/profiles/knowledge/CLAUDE.md` | add |
| `.specfold/profiles/knowledge/leftovers.json` | add |
| `.specfold/tools/omp/hooks/pre/specfold.ts` | add |
| `openspec/schemas/specfold/schema.yaml` | replace |
| `openspec/schemas/specfold/templates/brief.md` | replace |
| `scripts/specfold.mjs` | replace |
| `AGENTS.md` | replace |
| `openspec/config.yaml` | merge |

## Kept

None.

## Migrations

None.

## Follow-up commands

| Command | Exit | Last line |
| --- | --- | --- |
| `openspec update` | 0 | Run "openspec init" to set up tools. |
| `specfold agents sync` | 0 | agents sync: 2 changes, 0 kept |
| `specfold permissions sync` | 0 | permissions sync: 30 changes |
| `specfold hooks install` | 2 | specfold: specfold.yaml is in a subfolder of the git repository /Users/smi/repos/specfold; hooks are installed from the git root, because core.hooksPath applies to the whole repository |
| `specfold index` | 0 | 11 indexes, 0 written: 0 errors, 0 warnings |
| `specfold validate` | 0 | 21 files checked: 0 errors, 0 warnings |
| `specfold gate --base 9745af801911bc53c3ce38dbe28e61d70984c321 --local` | 0 | gate: passed, 9 warnings |

## Upgrade notes

### 0.4.0

This release adds `permissions` to `specfold.yaml` and `specfold permissions sync`, which renders it into Claude Code's permission rules in `.claude/settings.json`. The upgrade's follow-up commands ran the sync, so the rules are already in place. With no `permissions` key, every action counts as `ask`.

After the upgrade PR is merged, tell the user:

- Claude Code now asks before `git push` (including force pushes, deleting remote branches and pushing tags) and before `gh pr create`, `gh pr merge` and `gh pr close`, including the `gh api` calls that merge or close a PR. `AGENTS.md` asks every other tool to do the same.
- To change that, they set a level per action under `permissions` in `specfold.yaml`: `allow`, `ask` or `deny`, for `push`, `force-push`, `delete-remote-branch`, `push-tags`, `open-pr`, `merge-pr` and `close-pr`. `force-push`, `delete-remote-branch` and `push-tags` must be at least as strict as `push`. Then run `node scripts/specfold.mjs permissions sync` and commit `.claude/settings.json`.

Ask the user whether to add the `permissions` block with the default `ask` levels to `specfold.yaml` so it is visible, recommending yes. The rules are best effort: a push written another way, such as `git -C . push`, isn't matched. `node scripts/specfold.mjs doctor` reports drift as check D8.
