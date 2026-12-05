# Specfold upgrade: 0.8.0 to 0.9.0

## Conflicts (0)

None.

## Changes

| Path | Action |
| --- | --- |
| `.specfold/profiles/knowledge/AGENTS.md` | replace |
| `.specfold/profiles/knowledge/leftovers.json` | replace |
| `openspec/schemas/specfold/schema.yaml` | replace |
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
| `openspec update` | 0 | Running from: /home/smi/repos/specfold/node_modules/@fission-ai/openspec |
| `specfold agents sync` | 0 | agents sync: links are up to date, 0 kept |
| `specfold permissions sync` | 0 | permissions sync: rules are up to date |
| `specfold hooks install` | 2 | specfold: specfold.yaml is in a subfolder of the git repository /home/smi/repos/specfold/.claude/worktrees/upgrade-sample-app-0-9-0; hooks are installed from the git root, because core.hooksPath applies to the whole repository |
| `specfold index` | 0 | 11 indexes, 0 written: 0 errors, 0 warnings |
| `specfold validate` | 0 | 21 files checked: 0 errors, 0 warnings |
| `specfold gate --base 62f53c8ecbccab00179b90a0276a5ac7c6ac84c5 --local` | 0 | gate: passed, 9 warnings |

## Upgrade notes

### 0.9.0

This release moves Specfold to OKF v0.3. The upgrade changed the template text, and its own `specfold index` follow-up moves the bundle-root index to OKF v0.3. The upgrade edits no `specfold.yaml` value except `kit_version`.

After the upgrade PR is merged, tell the user:

- The upgrade moved the root index to OKF v0.3 (`okf_version: "0.3"`, other root keys kept).
- Ask the user to change `requires.okf` to `"0.3"` in `specfold.yaml`; do not edit it yourself.
- Run `node scripts/specfold.mjs validate`. Fix any new errors, such as a `superseded_by` (P15) whose concept is not `status: deprecated` or whose path does not resolve to another concept in the bundle.
- Expect new `unverified` flags in `lookup` and `audit`: only a current `human:` verification clears them, so concepts verified before their last `generated.at`, or only by non-human actors (`process:`, `team:`, agents), are flagged until a human verifies them again.
