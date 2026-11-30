## Delta

```yaml
ops:
  - op: create
    path: capabilities/specfold-questions.md
    type: Capability
    summary: Why agents log assumptions inside the frame and park a change with open questions outside it, and why the user answers them in one inbox.
  - op: update
    path: capabilities/specfold-tasks.md
    type: Capability
    summary: Status shows the state parked, ahead of every other state, with the number of open questions.
  - op: update
    path: capabilities/specfold-change-check.md
    type: Capability
    summary: Ready rule R6 keeps a change with open questions from being ready.
  - op: update
    path: capabilities/specfold-gate.md
    type: Capability
    summary: G21 warns for a touched change that is parked or whose assumptions.md or questions.md is malformed.
  - op: update
    path: capabilities/specfold-autonomy.md
    type: Capability
    summary: The frame is now acted on; point to specfold questions instead of the backlog item.
  - op: update
    path: decisions/rather-ask-than-assume.md
    type: Decision
    summary: Ask live at autonomy level off; otherwise decide and log inside the frame and park outside it.
  - op: create
    path: decisions/parked-questions-in-the-change-folder.md
    type: Decision
    summary: Assumptions and open questions are files in the change folder, written only by the orchestrator through the CLI; open questions alone make a change parked.
  - op: update
    path: architecture/specfold-cli.md
    type: Component
    summary: The CLI gains the questions module with both commands, R6 in change/ready.ts and G21.
  - op: update
    path: architecture/agent-layer.md
    type: Component
    summary: sf-apply logs assumptions and parks groups, implementers return PARKED, and the new sf-questions skill walks the inbox.
empty_reason: ""
```

## Notes

- The alternatives turned down in the brief and design (a parked marker in `.openspec.yaml`, implementers writing the files, `key: value` lines or a YAML file instead of Markdown sections, timestamps or a modulo count for the review window) go into the body of `decisions/parked-questions-in-the-change-folder.md` as considered options.
- The backlog item `backlog/add-park-and-question-inbox.md` is already `promoted` with `change: add-park-and-question-inbox`, and `backlog/notify-on-parked-questions.md` (brief Q17) already exists; neither needs an op.
