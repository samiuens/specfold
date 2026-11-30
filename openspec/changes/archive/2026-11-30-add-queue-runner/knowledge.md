## Delta

```yaml
ops:
  - op: create
    path: capabilities/specfold-queue.md
    type: Capability
    summary: Why specfold next only selects and a skill runs the loop, how the claim and branch skips keep one runner on track, and what the water marks signal.
  - op: update
    path: capabilities/specfold-doctor.md
    type: Capability
    summary: D2 also reports a broken queue setting through the loader.
  - op: update
    path: capabilities/specfold-profile.md
    type: Capability
    summary: The knowledge profile also leaves out sf-run, which needs sf-apply and OpenSpec.
  - op: update
    path: capabilities/specfold-tasks.md
    type: Capability
    summary: status and status --ready show the queue water-mark hint and share the change states with specfold next.
  - op: create
    path: decisions/queue-runner.md
    type: Decision
    summary: The CLI picks the next change and records one claim; the sf-run skill runs it; branches keep run results out of the queue; water marks only hint.
  - op: update
    path: architecture/agent-layer.md
    type: Component
    summary: Adds the sf-run skill, and the high-water warning and plan-PR offer of sf-plan and the planner.
  - op: update
    path: architecture/specfold-cli.md
    type: Component
    summary: Adds src/queue/ for specfold next, the claim file and the hint, and tasks/states.ts shared by status and next.
  - op: update
    path: backlog/add-queue-runner.md
    type: Backlog Item
    summary: Implemented by the change add-queue-runner.
  - op: update
    path: backlog/several-queue-runners-on-several-machines.md
    type: Backlog Item
    summary: next already skips changes with a feat or plan branch on origin; what remains is claiming a change atomically across machines.
empty_reason: ""
```

## Notes

- `decisions/queue-runner.md` records brief Q1-Q15 and the choices of design.md, with these considered options: the CLI starting agent processes (out of scope); a queue read from every branch instead of the default branch; enforcing the water marks; a list of handled changes in `run.json` or session memory instead of branch skips (Q12); the claim file committed instead of git-ignored; extra JSON keys for the claim and the R7 paths instead of the brief's shape; `--claim` claiming `park` actions too; `merge-pr: ask` parking the change instead of leaving the PR open; an `ask` autonomy effect asked live instead of parked in an unattended run; one fixed merge method instead of the first the repository allows, rebase before squash before merge (Q13); the planner answering a parked question on `plan/<change>` while still in plan mode, which allows no writes (Q14); a run releasing a malformed claim itself instead of stopping, and a resume starting a fresh branch when only the remote one exists (Q15).
- `capabilities/specfold-queue.md` links the new spec, `/decisions/queue-runner.md`, `/decisions/unattended-permissions-profile.md`, `/decisions/explicit-ready-marker.md` and `/decisions/parked-questions-in-the-change-folder.md`.
- `backlog/several-queue-runners-on-several-machines.md` keeps `state: open`; its idea narrows to an atomic claim (pushing the branch first), since `next` now skips remote `feat/` and `plan/` branches.
