## MODIFIED Requirements

### Requirement: G13 brief confirmed
For every active change the diff touches, the gate SHALL block with rule `G13` for each brief-rule error B0-B4 of `specfold change check`, and warn with rule `G13` for each `B5` error.

#### Scenario: Unconfirmed brief
- **WHEN** a touched change's brief has an empty `confirmed_by`
- **THEN** a blocking `G13` finding is reported

#### Scenario: Latitude error warns
- **WHEN** the diff touches an active change whose brief delegates `security` in its `Agent latitude` section
- **THEN** a `G13` warning names `security` and no blocking `G13` finding is reported for it

## ADDED Requirements

### Requirement: G20 ready changes stay ready
For every active change the diff adds or changes that carries `x-ready` in its `.openspec.yaml`, the gate SHALL warn with rule `G20` for each error of `specfold change check <change> --ready`, naming the change and the failing rule.

#### Scenario: Marked change no longer ready
- **WHEN** the diff changes a task of a change marked ready so that its `Done when:` holds no code span or scenario id
- **THEN** a `G20` warning names the change and `R2`, and the gate does not block for it

#### Scenario: Unmarked change ignored
- **WHEN** the diff touches an active change without `x-ready` that has no `x-base`
- **THEN** no `G20` finding is reported
