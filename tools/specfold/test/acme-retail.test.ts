import { describe, expect, it } from "vitest";
import { run, tempDir } from "./helpers.ts";

describe("validate: OKF sample acme_retail", () => {
  // spec: specfold-validate#okf-v0-3-sample-passes
  it("passes the unpatched OKF v0.3 copy with no findings", async () => {
    const dir = tempDir("acme-retail");
    const res = await run(["validate", "--okf-only", "--json", "--bundle", "acme_retail"], dir);
    expect(res.code).toBe(0);
    expect(JSON.parse(res.stdout).findings).toEqual([]);
  });
});
