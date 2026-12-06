## Delta

```yaml
ops:
  - op: update
    path: capabilities/specfold-questions.md
    type: Capability
    summary: assumptions list and questions list read an archived change, so sf-apply can build the PR body after the archive.
  - op: update
    path: capabilities/specfold-change-check.md
    type: Capability
    summary: The ready marker quotes its values, so YAML 1.1 parsers such as PyYAML's check-yaml accept it.
  - op: update
    path: capabilities/specfold-migrate.md
    type: Capability
    summary: migrate status keeps a gap after every step name.
empty_reason: ""
```

## Notes

Fixes GitHub issues #107 and #120.
