import type { Config } from "../repo.ts";

/** The number of ready changes against the water marks, with the hint that applies, if any. */
export interface QueueSummary {
  ready: number;
  low: number;
  high: number;
  hint: "low" | "high" | null;
}

/** `low` below `queue.low`, `high` at or above `queue.high`, else null; `low <= high`, so at most one applies. */
export function queueSummary(config: Config, ready: number): QueueSummary {
  const { low, high } = config.queue;
  return { ready, low, high, hint: ready < low ? "low" : ready >= high ? "high" : null };
}

/** The hint line for a summary, or undefined between the marks. */
export function hintLine(summary: QueueSummary): string | undefined {
  if (summary.hint === "low")
    return `hint: ${summary.ready} ready, below queue.low ${summary.low}: plan more changes`;
  if (summary.hint === "high")
    return `hint: ${summary.ready} ready, at or above queue.high ${summary.high}: stop planning`;
  return undefined;
}
