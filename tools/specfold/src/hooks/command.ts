import { existsSync, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { type Io, register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { plural } from "../findings.ts";
import { findRepoRoot, loadConfig, requireConfig } from "../repo.ts";
import { installHooks } from "./install.ts";
import { type HookEvent, runHook } from "./run.ts";

register({
  name: "hooks",
  summary: "install Specfold's git hooks, or add them to the repository's hook manager",
  usage: "specfold hooks install [--json]",
  options: { json: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    const [sub, ...extra] = positionals;
    if (sub !== "install")
      throw new UsageError(
        sub ? `unknown hooks subcommand '${sub}'` : "missing subcommand: specfold hooks install",
      );
    if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);
    const result = installHooks(requireConfig(io.cwd));
    if (values.json) {
      io.stdout(`${JSON.stringify({ ok: true, ...result }, null, 2)}\n`);
      return 0;
    }
    const target = result.manager ?? "built-in hooks";
    const lines = [
      ...result.actions.map((a) => `${a.path}: ${a.action}`),
      result.actions.length === 0
        ? `hooks install: ${target} are up to date`
        : `hooks install: ${plural(result.actions.length, "change")} (${target})`,
      ...(result.next ? [`next: ${result.next}`] : []),
    ];
    io.stdout(`${lines.join("\n")}\n`);
    return 0;
  },
});

/** The hook event Claude Code sends on stdin, read once; undefined when missing or unreadable. */
async function readEvent(io: Io): Promise<HookEvent | undefined> {
  try {
    const parsed: unknown = JSON.parse((await io.readStdin?.()) ?? "");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as HookEvent)
      : undefined;
  } catch {
    return undefined;
  }
}

/** The config of the repository the session works in: from the event's `cwd`, else from the current folder. */
function configFor(cwd: string, event: HookEvent | undefined) {
  const dir = event?.cwd;
  if (typeof dir === "string" && isAbsolute(dir) && existsSync(dir) && statSync(dir).isDirectory()) {
    const root = findRepoRoot(dir);
    if (root) return loadConfig(root);
  }
  return requireConfig(cwd);
}

register({
  name: "hook",
  summary: "run one hook: Specfold's checks for it, then hooks.extra (called by the installed hooks)",
  usage: "specfold hook <name> [args...]",
  options: {},
  run: async ({ io, positionals }) => {
    const [name, ...args] = positionals;
    if (!name) throw new UsageError("missing hook name: specfold hook <name> [args...]");
    if (!/^[a-z]+(?:-[a-z]+)*$/.test(name)) throw new UsageError(`'${name}' is not a hook name`);
    if (!name.startsWith("claude-")) return runHook(name, { config: requireConfig(io.cwd), io, args });
    const event = await readEvent(io);
    return runHook(name, { config: configFor(io.cwd, event), io, args, event });
  },
});
