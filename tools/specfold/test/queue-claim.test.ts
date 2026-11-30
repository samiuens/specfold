import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EnvError } from "../src/errors.ts";
import { RUN_FILE, readClaim, releaseClaim, writeClaim } from "../src/queue/claim.ts";
import { write } from "./gate-helpers.ts";
import { tempDir } from "./helpers.ts";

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
