import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMPLATE } from "./migrate-helpers.ts";

describe("queue: template", () => {
  // spec: specfold-queue#template-ignores-the-claim
  it("ignores the claim of an unattended run", () => {
    const lines = readFileSync(join(TEMPLATE, ".gitignore"), "utf8").split("\n");
    expect(lines).toContain(".specfold/run.json");
  });
});
