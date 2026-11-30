import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hintLine, queueSummary } from "../src/queue/hint.ts";
import { requireConfig } from "../src/repo.ts";
import { tempDir } from "./helpers.ts";

/** The config of a repository whose `specfold.yaml` is `yaml`. */
function config(yaml: string) {
  const root = tempDir();
  writeFileSync(join(root, "specfold.yaml"), yaml);
  return requireConfig(root);
}

describe("queue hint", () => {
  // spec: specfold-queue#below-the-low-mark
  it("hints low below queue.low", () => {
    const summary = queueSummary(config("types: []\n"), 1);
    expect(summary).toEqual({ ready: 1, low: 2, high: 8, hint: "low" });
    expect(hintLine(summary)).toBe("hint: 1 ready, below queue.low 2: plan more changes");
  });

  // spec: specfold-queue#at-the-high-mark
  it("hints high at queue.high", () => {
    const summary = queueSummary(config("types: []\nqueue:\n  low: 0\n  high: 1\n"), 1);
    expect(summary).toEqual({ ready: 1, low: 0, high: 1, hint: "high" });
    expect(hintLine(summary)).toBe("hint: 1 ready, at or above queue.high 1: stop planning");
  });

  // spec: specfold-queue#between-the-marks
  it("gives no hint between the marks", () => {
    const summary = queueSummary(config("types: []\n"), 3);
    expect(summary).toEqual({ ready: 3, low: 2, high: 8, hint: null });
    expect(hintLine(summary)).toBeUndefined();
  });
});
