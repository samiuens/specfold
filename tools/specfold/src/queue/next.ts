// The pick of `specfold next`: resume the claim, park a stale plan, or run the first ready change that can start.

import { gitSucceeds } from "../git.ts";
import type { Config } from "../repo.ts";
import { changeRows, readyOrder } from "../tasks/states.ts";
import type { Claim } from "./claim.ts";
import { type QueueSummary, queueSummary } from "./hint.ts";

export interface NextPick {
  action: "resume" | "park" | "run" | "none";
  change: string | null;
  reason: string;
  queue: QueueSummary;
}

/** `name` when it is a local branch, else `origin/<name>` when that exists, else undefined; nothing outside git. */
export function takenBranch(root: string, name: string): string | undefined {
  const exists = (ref: string) => gitSucceeds(root, ["rev-parse", "--verify", "--quiet", ref]);
  if (exists(`refs/heads/${name}`)) return name;
  if (exists(`refs/remotes/origin/${name}`)) return `origin/${name}`;
  return undefined;
}

/**
 * The next action: the claim as `resume`; else the first `needs-refresh` change by name without a
 * `plan/<change>` branch as `park`; else the first change in ready order whose dependencies are all
 * archived and that has no `feat/<change>` branch as `run`; else `none`, noting why each ready change waits.
 */
export function pickNext(config: Config, cwd: string, claim: Claim | undefined): NextPick {
  const rows = changeRows(config, cwd);
  const order = readyOrder(config, rows);
  const queue = queueSummary(config, order.length);
  if (claim)
    return {
      action: "resume",
      change: claim.change,
      reason: `claimed on ${claim.branch} since ${claim.started_at}`,
      queue,
    };
  for (const row of rows) {
    if (row.state !== "needs-refresh" || takenBranch(config.root, `plan/${row.change}`)) continue;
    return {
      action: "park",
      change: row.change,
      reason: `needs refresh; R7 paths: ${row.refreshPaths.join(", ")}`,
      queue,
    };
  }
  const notes: string[] = [];
  for (const { change, dependsOn } of order) {
    if (dependsOn.length > 0) {
      notes.push(`${change} waits for ${dependsOn.join(", ")}`);
      continue;
    }
    const branch = takenBranch(config.root, `feat/${change}`);
    if (branch) {
      notes.push(`${change} has branch ${branch}`);
      continue;
    }
    return { action: "run", change, reason: "first ready change with every dependency archived", queue };
  }
  const reason = order.length === 0 ? "no ready changes" : `no ready change can start: ${notes.join("; ")}`;
  return { action: "none", change: null, reason, queue };
}
