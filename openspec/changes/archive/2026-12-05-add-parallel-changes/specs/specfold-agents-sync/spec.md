# Spec Delta

## MODIFIED Requirements

### Requirement: omp roles generated
When `tools` lists `omp`, agents sync SHALL write `.omp/agents/<name>.md` for every `.claude/agents/<name>.md` except `planner.md` and `change-runner.md`. The body SHALL be the source body after a first line naming the source file and that the file is generated. Without `omp`, it SHALL write no omp role.

#### Scenario: Roles written
- **WHEN** `tools` is `[agents, claude, omp]`, `.claude/agents/` holds `scout.md` and `planner.md`, and agents sync runs
- **THEN** `.omp/agents/scout.md` exists with the body of `.claude/agents/scout.md`, and `.omp/agents/planner.md` does not

#### Scenario: Not listed
- **WHEN** `tools` is `[agents, claude]` and agents sync runs
- **THEN** no `.omp/` folder is created

#### Scenario: Change runner left out for omp
- **WHEN** `tools` is `[agents, claude, omp]`, `.claude/agents/` holds `scout.md` and `change-runner.md`, and agents sync runs
- **THEN** `.omp/agents/scout.md` exists and `.omp/agents/change-runner.md` does not
