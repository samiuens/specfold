## Delta

```yaml
ops:
  - op: create
    path: capabilities/specfold-plan-critic.md
    type: Capability
    summary: Why the plan_critic setting exists, why the CLI only checks and reports it, and where the critic's role and review steps live.
  - op: update
    path: capabilities/specfold-doctor.md
    type: Capability
    summary: D2 also reports a broken plan_critic setting through the loader.
  - op: update
    path: capabilities/specfold-tasks.md
    type: Capability
    summary: The JSON of status and status --ready also reports the plan_critic setting, which the planning roles read there.
  - op: create
    path: decisions/plan-critic.md
    type: Decision
    summary: A read-only plan-critic on another model reviews and dry-runs a plan before it is marked ready; it only advises, and a setting can switch it off.
  - op: update
    path: architecture/agent-layer.md
    type: Component
    summary: Adds the plan-critic role and the review step of the planner and sf-plan; plan-critic no longer waits as a backlog item.
  - op: update
    path: backlog/plan-critic-subagent-role.md
    type: Backlog Item
    summary: Promoted and implemented by the change add-plan-critic.
  - op: update
    path: backlog/council-mode-for-review.md
    type: Backlog Item
    summary: A single plan critic now exists; council mode would add more reviewers on more models to it and to verify.
empty_reason: ""
```

## Notes

- `decisions/plan-critic.md` records brief Q1-Q11 and the choices of design.md, links `/backlog/council-mode-for-review.md`, and lists these considered options: recording the critic's verdict as an `x-critic` marker that `--ready --mark` requires (dropped, Q7); several critics on several models (backlog, council mode); a critic in unattended runs (they do not plan); always on without a setting (Q3); the critic on the planner's model; unlimited review rounds instead of two (Q8); the agents reading `plan_critic` from `specfold.yaml` instead of `status --json`; a non-boolean value read as true instead of a settings error; `sf-plan` repeating the checklist instead of following the role file.
- `capabilities/specfold-plan-critic.md` links the new spec, `/decisions/plan-critic.md`, `/decisions/rather-ask-than-assume.md`, `/decisions/agent-latitude-levels.md` and `/decisions/task-breakdown.md`.
- `architecture/agent-layer.md`: a `plan-critic` row (sonnet, high, read-only), the review step in the `sf-plan` and `planner` rows, and the "Two roles wait" bullet narrowed to `integrator`.
- `backlog/plan-critic-subagent-role.md` gets `state: promoted` and `change: add-plan-critic`, as `/backlog/add-queue-runner.md` did.
