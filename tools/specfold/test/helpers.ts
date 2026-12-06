import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach } from "vitest";
import { main } from "../src/cli.ts";
import "../src/commands.ts";

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs the CLI in-process with captured output and, optionally, text on stdin. */
export async function run(argv: string[], cwd: string, stdin?: string): Promise<RunResult> {
  let stdout = "";
  let stderr = "";
  const code = await main(argv, {
    cwd,
    stdout: (t) => {
      stdout += t;
    },
    stderr: (t) => {
      stderr += t;
    },
    ...(stdin === undefined ? {} : { readStdin: async () => stdin }),
  });
  return { code, stdout, stderr };
}

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A fresh temporary directory, removed after the test; optionally seeded with a fixture copy. */
export function tempDir(fixture?: string): string {
  const dir = mkdtempSync(join(tmpdir(), "specfold-"));
  temps.push(dir);
  if (fixture) cpSync(new URL(`./fixtures/${fixture}`, import.meta.url), dir, { recursive: true });
  return dir;
}

/** The PATH the tests started with, before any `vi.stubEnv`. */
const ORIGINAL_PATH = process.env.PATH ?? "";

/**
 * A PATH with only the system tools: `/usr/bin:/bin` behind a folder linking `git` and `node` from the original
 * PATH, so a test can hide OpenSpec or graphify where git is not in `/usr/bin` (NixOS).
 */
export function systemPath(): string {
  const bin = join(tempDir(), "bin");
  mkdirSync(bin);
  for (const tool of ["git", "node"]) {
    const found = ORIGINAL_PATH.split(delimiter)
      .map((dir) => join(dir, tool))
      .find((path) => existsSync(path));
    if (found) symlinkSync(found, join(bin, tool));
  }
  return `${bin}:/usr/bin:/bin`;
}
