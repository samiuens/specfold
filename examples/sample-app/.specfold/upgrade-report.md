# Specfold upgrade: 0.9.0 to 0.10.0

## Conflicts (0)

None.

## Changes

| Path | Action |
| --- | --- |
| `.agents/skills/sf-apply/SKILL.md` | replace |
| `.agents/skills/sf-integrate/SKILL.md` | add |
| `.agents/skills/sf-parallel/SKILL.md` | add |
| `.agents/skills/sf-run/SKILL.md` | replace |
| `.claude/agents/change-runner.md` | add |
| `scripts/specfold.mjs` | replace |
| `.claude/settings.json` | merge |

## Kept

None.

## Migrations

None.

## Follow-up commands

| Command | Exit | Last line |
| --- | --- | --- |
| `openspec update` | 0 | Running from: /home/smi/repos/specfold/node_modules/@fission-ai/openspec |
| `specfold agents sync` | 0 | agents sync: 2 changes, 0 kept |
| `specfold permissions sync` | 0 | permissions sync: rules are up to date |
| `specfold hooks install` | 2 | specfold: specfold.yaml is in a subfolder of the git repository /home/smi/repos/specfold; hooks are installed from the git root, because core.hooksPath applies to the whole repository |
| `specfold index` | 0 | 11 indexes, 0 written: 0 errors, 0 warnings |
| `specfold validate` | 0 | 21 files checked: 0 errors, 0 warnings |
| `specfold gate --base 669e10c9efc60bbe61bd65ab0af60c88e28d6ef5 --local` | 0 | gate: passed, 9 warnings |

## Upgrade notes

### 0.10.0

This release changes where `wt new` puts a change. It now creates the branch `feat/<change>` from the default branch and writes the claim into the new worktree's `.specfold/run.json`. Branches created by older releases under the plain `<change>` name keep working with `wt clean`, so there is nothing to migrate.
