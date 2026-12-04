---
type: Backlog Item
title: G15 blocks plan-only PRs
description: Gate G15 blocks a plan PR, whose tasks.md has scenarios without tests by design, so sf-plan's "offer a plan PR" step cannot pass pre-push or CI.
status: draft
state: open
priority: medium
origin: human
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-04T22:15:39+01:00 }
sources: []
---

# Idea

The sf-plan skill offers to push `plan/<change>` and open a PR so the plan joins the queue for unattended runs. Gate rule G15 blocks every touched change that has a `tasks.md` and scenarios without a test reference, which a plan-only branch always has. Found on 2026-12-04 when the plan of `adopt-okf-v0-3` was pushed: the pre-push gate reported 44 blocking G15 findings and nothing else. The plan stayed local and is built on its `feat/` branch instead.

A fix could let G15 skip changes whose diff touches only `openspec/changes/<change>/` and no code, or warn instead of block for changes with no checked task yet.

# Related

- [specfold gate](/capabilities/specfold-gate.md)
