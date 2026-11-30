import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EnvError } from "../src/errors.ts";
import { RUN_FILE, readClaim, releaseClaim, writeClaim } from "../src/queue/claim.ts";
import { write } from "./gate-helpers.ts";
import { run, tempDir } from "./helpers.ts";

const CLAIM = { change: "add-export", branch: "feat/add-export", started_at: "2026-11-30T20:00:00+01:00" };
const MALFORMED =
  ".specfold/run.json is not a valid claim (change, branch and started_at must be strings); clear it with specfold next --release";

describe("claim file", () => {
  it("reads a valid claim and ignores other keys", () => {
    const root = tempDir();
    write(root, RUN_FILE, JSON.stringify({ ...CLAIM, note: 1 }));
    expect(readClaim(root)).toEqual(CLAIM);
  });

  it("reads no claim without the file", () => {
    expect(readClaim(tempDir())).toBeUndefined();
  });

  it("rejects invalid JSON and a claim whose change is not a string", () => {
    for (const content of ["{not json", '{"change": 3}', "[]", "null"]) {
      const root = tempDir();
      write(root, RUN_FILE, content);
      expect(() => readClaim(root), content).toThrow(EnvError);
      expect(() => readClaim(root), content).toThrow(MALFORMED);
    }
  });

  it("writes the claim two-space indented, creating .specfold/", () => {
    const root = tempDir();
    writeClaim(root, CLAIM);
    expect(readFileSync(join(root, RUN_FILE), "utf8")).toBe(
      [
        "{",
        '  "change": "add-export",',
        '  "branch": "feat/add-export",',
        '  "started_at": "2026-11-30T20:00:00+01:00"',
        "}",
        "",
      ].join("\n"),
    );
    expect(readClaim(root)).toEqual(CLAIM);
  });

  it("releases a valid, a malformed and a missing claim", () => {
    const valid = tempDir();
    writeClaim(valid, CLAIM);
    expect(releaseClaim(valid)).toEqual({ released: "add-export", found: true });
    expect(existsSync(join(valid, RUN_FILE))).toBe(false);

    const malformed = tempDir();
    write(malformed, RUN_FILE, '{"change": 3}');
    expect(releaseClaim(malformed)).toEqual({ released: null, found: true });
    expect(existsSync(join(malformed, RUN_FILE))).toBe(false);

    expect(releaseClaim(tempDir())).toEqual({ released: null, found: false });
  });
});

/** A Specfold root without changes, outside git. */
function repo(): string {
  const root = tempDir();
  write(root, "specfold.yaml", "types: [Decision]\n");
  return root;
}

describe("next: claim and release through the CLI", () => {
  // spec: specfold-queue#nothing-to-claim
  it("writes no claim when the action is none", async () => {
    const root = repo();
    const result = await run(["next", "--claim", "--json"], root);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ action: "none", change: null });
    expect(existsSync(join(root, RUN_FILE))).toBe(false);
  });

  // spec: specfold-queue#release-a-claim
  it("releases a claim", async () => {
    const root = repo();
    writeClaim(root, { ...CLAIM, change: "a" });
    expect(await run(["next", "--release", "--json"], root)).toEqual({
      code: 0,
      stdout: `${JSON.stringify({ ok: true, released: "a" }, null, 2)}\n`,
      stderr: "",
    });
    expect(existsSync(join(root, RUN_FILE))).toBe(false);
    writeClaim(root, { ...CLAIM, change: "a" });
    expect(await run(["next", "--release"], root)).toMatchObject({ code: 0, stdout: "released a\n" });
  });

  // spec: specfold-queue#nothing-to-release
  it("reports that there is no claim to release", async () => {
    const root = repo();
    expect(await run(["next", "--release"], root)).toEqual({
      code: 0,
      stdout: "no claim to release\n",
      stderr: "",
    });
    expect(JSON.parse((await run(["next", "--release", "--json"], root)).stdout)).toEqual({
      ok: true,
      released: null,
    });
  });

  // spec: specfold-queue#broken-claim-file
  it("stops on a broken claim file and releases it", async () => {
    const root = repo();
    write(root, RUN_FILE, '{"change": 3}');
    const result = await run(["next"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(".specfold/run.json");
    expect(result.stderr).toContain("specfold next --release");
    expect(await run(["next", "--release"], root)).toMatchObject({
      code: 0,
      stdout: "released a malformed .specfold/run.json\n",
    });
    expect(existsSync(join(root, RUN_FILE))).toBe(false);
  });
});
