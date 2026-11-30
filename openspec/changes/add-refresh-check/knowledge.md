## Delta

```yaml
ops:
  - op: update
    path: capabilities/specfold-change-check.md
    type: Capability
    summary: Ready rule R7 reports a marked plan that merges since x-base made stale; refresh.ignore and --refresh complete it.
  - op: update
    path: capabilities/specfold-tasks.md
    type: Capability
    summary: Status shows the state needs-refresh for a marked, unstarted change that fails R7, after parked, done and in-progress.
  - op: update
    path: decisions/explicit-ready-marker.md
    type: Decision
    summary: A marked plan goes stale when merges since x-base touch what it covers; --refresh rewrites x-base and x-ready after a review.
  - op: create
    path: decisions/stale-plan-by-overlap.md
    type: Decision
    summary: A ready plan is stale when commits since x-base touch its owned files, modified main specs or delta concepts; dependencies and generated files never count.
  - op: update
    path: architecture/specfold-cli.md
    type: Component
    summary: The change module gains change/refresh.ts for R7, and repo.ts reads refresh.ignore.
  - op: update
    path: architecture/agent-layer.md
    type: Component
    summary: sf-plan and the planner gain a refresh step that fetches, shows the overlaps, revises with approval and re-marks with --refresh.
empty_reason: ""
```

## Notes

- `decisions/stale-plan-by-overlap.md` records brief Q1, Q4, Q5, Q6, Q8, Q9 and Q12-Q15 and the choices of design.md, with the alternatives as considered options: fetching inside the CLI, a new gate rule instead of G20, counting owned knowledge globs or telling the Knowledge group by its `agent`, exempting only a dependency's trailer commits, skipping R7 on the first `--mark`, and counting the change's own commits.
- `backlog/add-refresh-check.md` is already `promoted` with `change: add-refresh-check`, and `backlog/add-queue-runner.md` already records brief Q11; neither needs an op.
- `capabilities/specfold-gate.md` needs no op: the `specfold-gate` spec does not change, and its G20 line already says the rule warns for a touched marked change that no longer passes.
