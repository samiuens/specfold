## Delta

```yaml
ops:
  - op: update
    path: capabilities/specfold-permissions.md
    type: Capability
    summary: Adds the unattended profile, its rendering into .claude/settings.unattended.json with ask as deny, and permissions show with level sources.
  - op: update
    path: capabilities/specfold-doctor.md
    type: Capability
    summary: D2 reports a broken permissions.unattended block through the loader; D8 also compares .claude/settings.unattended.json.
  - op: create
    path: decisions/unattended-permissions-profile.md
    type: Decision
    summary: Unattended runs get their own permissions block that only tightens; missing means deny, ask renders as deny, skills read it via permissions show.
  - op: update
    path: decisions/agent-permissions.md
    type: Decision
    summary: The attended levels gain a stricter unattended profile in the same block, rendered into its own committed settings file.
  - op: update
    path: references/claude-code.md
    type: Reference
    summary: Records how claude --settings loads an extra settings file and how its permission rules combine with the project's.
  - op: update
    path: backlog/add-queue-runner.md
    type: Backlog Item
    summary: The unattended permissions profile moved into its own change, add-unattended-permissions, which add-queue-runner depends on.
empty_reason: ""
```

## Notes

- `decisions/unattended-permissions-profile.md` records brief Q2-Q7 and the choices of design.md, with these considered options: a top-level key instead of `permissions.unattended`; an unset action in the block counting as `ask` or inheriting the attended level instead of `deny`; rendering `ask` as `ask`; rendering deny rules only; an omp file (Q5, out of scope); reporting a broken block as a sync problem (exit 1) instead of a loader error; a `Config.unattended` field; shipping the rendered file in the template and tracking it in the manifest.
- `decisions/agent-permissions.md` keeps its decision and gains a short paragraph and a link to the new decision; its `AGENTS.md` sentence stays attended-only.
- `references/claude-code.md`: the curator checks `--settings` against Claude Code's CLI reference and settings page before writing, and cites them.
- `backlog/several-queue-runners-on-several-machines.md` already exists (brief Q9) and needs no op.
