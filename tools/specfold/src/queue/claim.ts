// `.specfold/run.json`: the change an unattended run is working on, written by `specfold next --claim`.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EnvError } from "../errors.ts";

export const RUN_FILE = ".specfold/run.json";

export interface Claim {
  change: string;
  branch: string;
  started_at: string;
}

/** The claim in `text`, or undefined when it is not a JSON object with the strings `change`, `branch` and `started_at`. */
function parseClaim(text: string): Claim | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return undefined;
  const { change, branch, started_at } = data as Record<string, unknown>;
  if (typeof change !== "string" || typeof branch !== "string" || typeof started_at !== "string")
    return undefined;
  return { change, branch, started_at };
}

/** The claim under `root`, undefined without the file; a malformed file is an environment error. */
export function readClaim(root: string): Claim | undefined {
  const path = join(root, RUN_FILE);
  if (!existsSync(path)) return undefined;
  const claim = parseClaim(readFileSync(path, "utf8"));
  if (!claim)
    throw new EnvError(
      `${RUN_FILE} is not a valid claim (change, branch and started_at must be strings); clear it with specfold next --release`,
    );
  return claim;
}

/** Writes the claim under `root`, creating `.specfold/` when missing. */
export function writeClaim(root: string, claim: Claim): void {
  const path = join(root, RUN_FILE);
  mkdirSync(dirname(path), { recursive: true });
  const { change, branch, started_at } = claim;
  writeFileSync(path, `${JSON.stringify({ change, branch, started_at }, null, 2)}\n`);
}

/** Deletes the claim file when there is one; `released` is its change when it held a valid claim, else null. */
export function releaseClaim(root: string): { released: string | null; found: boolean } {
  const path = join(root, RUN_FILE);
  if (!existsSync(path)) return { released: null, found: false };
  const claim = parseClaim(readFileSync(path, "utf8"));
  rmSync(path);
  return { released: claim?.change ?? null, found: true };
}
