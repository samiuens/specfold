# Spec Delta

## MODIFIED Requirements

### Requirement: Knowledge profile file set
For the `knowledge` profile, the kit-owned files SHALL be those of `full` without `openspec/schemas/specfold/`, the skills `sf-plan`, `sf-apply`, `sf-run`, `sf-parallel`, `sf-integrate` and `sf-sync` in `.agents/skills/`, and every `.claude/agents/` file except `scout.md`. No command SHALL create `openspec/` or run `openspec init` for the knowledge profile.

#### Scenario: Knowledge install
- **WHEN** a repository is installed with the knowledge profile and the `claude` tool
- **THEN** `.agents/skills/` holds sf-lookup, sf-capture, sf-audit, sf-upgrade, sf-migrate and sf-interview, `.claude/agents/` holds only `scout.md`, and there is no `openspec/` folder

#### Scenario: Full install unchanged
- **WHEN** a repository is installed with the full profile
- **THEN** the installed kit-owned files are the same as before the `profile` setting existed

#### Scenario: Runner skill left out
- **WHEN** the kit-owned files are chosen for the knowledge profile
- **THEN** `.agents/skills/sf-run/SKILL.md` is left out, and the full profile keeps it

#### Scenario: Parallel skills left out
- **WHEN** the kit-owned files are chosen for the knowledge profile
- **THEN** `.agents/skills/sf-parallel/SKILL.md`, `.agents/skills/sf-integrate/SKILL.md` and `.claude/agents/change-runner.md` are left out, and the full profile keeps them
