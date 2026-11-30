## Delta

```yaml
ops:
  - op: create
    path: capabilities/specfold-autonomy.md
    type: Capability
    summary: Why the autonomy frame is a repository setting with a hard floor, a stricter-only personal override and a per-change brief section.
  - op: update
    path: capabilities/specfold-change-check.md
    type: Capability
    summary: Change check validates the brief's latitude section (B5) and checks and marks the ready state (R1-R5, --ready, --mark).
  - op: update
    path: capabilities/specfold-tasks.md
    type: Capability
    summary: Status shows a state per change and lists ready changes with dependencies first.
  - op: update
    path: capabilities/specfold-gate.md
    type: Capability
    summary: G20 warns when a change marked ready stops passing the ready check; B5 errors are G13 warnings.
  - op: update
    path: capabilities/specfold-schema.md
    type: Capability
    summary: The brief template has an optional Agent latitude section and asks once about deviating from the frame.
  - op: update
    path: capabilities/specfold-doctor.md
    type: Capability
    summary: D2 reports autonomy setting errors through the settings loader.
  - op: create
    path: decisions/agent-latitude-levels.md
    type: Decision
    summary: Agents get latitude by level and category, set by the user beforehand; five categories form a hard floor that is never delegated.
  - op: create
    path: decisions/explicit-ready-marker.md
    type: Decision
    summary: Ready is an explicit marker in .openspec.yaml, set only when the ready check passes, rather than a state derived on the fly.
  - op: update
    path: architecture/specfold-cli.md
    type: Component
    summary: The CLI gains the autonomy module and the ready rules in change/ready.ts.
  - op: create
    path: backlog/add-park-and-question-inbox.md
    type: Backlog Item
    summary: Agents log decided assumptions for the PR, park a change outside the frame, and collect questions in specfold questions.
  - op: update
    path: architecture/agent-layer.md
    type: Component
    summary: sf-interview, sf-plan and the planner ask about the autonomy frame and mark approved plans ready.
  - op: create
    path: backlog/add-refresh-check.md
    type: Backlog Item
    summary: Mark a ready change as needs-refresh when merges since its base touch what it plans.
  - op: create
    path: backlog/add-queue-runner.md
    type: Backlog Item
    summary: specfold next across ready changes, queue low and high water marks, and an unattended permissions profile.
  - op: update
    path: backlog/plan-critic-subagent-role.md
    type: Backlog Item
    summary: Promoted to high priority, with a dry run over the task packets before a change is marked ready.
empty_reason: ""
```

## Notes

- The alternatives turned down in the brief (a derived ready state, `x-depends-on` in the brief, the base at HEAD or at creation time, no personal override, a commented-out template block, G13 blocking on B5) go into the bodies of the two decisions as considered options.
- `/decisions/rather-ask-than-assume.md` stays unchanged; `add-park-and-question-inbox` updates it.
