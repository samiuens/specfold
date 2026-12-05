import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { requireConfig } from "../repo.ts";
import {
  LIMIT_VARIABLE,
  readLimit,
  readMaxChanges,
  readSpawnDepth,
  slots,
  TOOL_DEFAULT,
  writeLimit,
  writeMaxChanges,
} from "./limit.ts";

const whole = /^[1-9]\d*$/;

register({
  name: "parallel",
  summary: "set or show your personal limit on subagents running at the same time",
  usage: "specfold parallel set [<n>] [--changes <n>] | show [--json]",
  options: { json: { type: "boolean" }, changes: { type: "string" } },
  run: ({ io, values, positionals }) => {
    const [sub, ...args] = positionals;
    if (sub !== "set" && sub !== "show") throw new UsageError("missing or unknown subcommand: set or show");
    const root = requireConfig(io.cwd).root;
    const print = (line: string, json: Record<string, unknown>) =>
      io.stdout(values.json ? `${JSON.stringify(json, null, 2)}\n` : `${line}\n`);
    if (sub === "show") {
      if (args.length > 0) throw new UsageError(`unexpected argument '${args[0]}'`);
      if (values.changes !== undefined) throw new UsageError("--changes belongs to parallel set");
      const limit = readLimit(root);
      const maxChanges = readMaxChanges(root);
      const depth = readSpawnDepth(root);
      const s = slots(limit.value ?? TOOL_DEFAULT, maxChanges.value);
      const lines = [
        limit.value === undefined
          ? `subagent limit: not set, so the tool's default applies (Claude Code: ${TOOL_DEFAULT})`
          : `subagent limit: ${limit.value} (from ${limit.source})`,
        maxChanges.source === "default"
          ? "change limit: 1 (default)"
          : `change limit: ${maxChanges.value} (from ${maxChanges.source})`,
        depth.source === "Claude Code default"
          ? `spawn depth: ${depth.value} (Claude Code default)`
          : `spawn depth: ${depth.value} (from ${depth.source})`,
        `slots: ${s.slots}, ${s.implementersPerRunner} implementers per change runner${s.slots === 0 ? " (change runners need a subagent limit of at least 2)" : ""}`,
        `load: ${s.load} implementers at once`,
      ];
      print(lines.join("\n"), {
        ok: true,
        value: limit.value ?? null,
        source: limit.source,
        maxChanges: { value: maxChanges.value, source: maxChanges.source },
        spawnDepth: { value: depth.value, source: depth.source },
        slots: s.slots,
        implementersPerRunner: s.implementersPerRunner,
        load: s.load,
      });
      return 0;
    }
    if (args.length > 1 || (args[0] !== undefined && !whole.test(args[0])))
      throw new UsageError(`parallel set takes one positive whole number, got '${args.join(" ")}'`);
    if (values.changes !== undefined && !whole.test(String(values.changes)))
      throw new UsageError(`--changes takes a positive whole number, got '${values.changes}'`);
    if (args.length === 0 && values.changes === undefined)
      throw new UsageError("parallel set needs <n>, --changes <n> or both");
    const n = args[0] === undefined ? undefined : Number(args[0]);
    const c = values.changes === undefined ? undefined : Number(values.changes as string);
    const text: string[] = [];
    const json: Record<string, unknown> = { ok: true };
    const written = (changed: string[]) =>
      changed.length === 0 ? ", already set" : `, written to ${changed.join(" and ")}`;
    if (n !== undefined) {
      const changed = writeLimit(root, n);
      text.push(
        `subagent limit: ${n}${n === 1 ? " (task groups run one after another)" : ""}${written(changed)}`,
      );
      Object.assign(json, { value: n, changed, variable: LIMIT_VARIABLE });
    }
    if (c !== undefined) {
      const changed = writeMaxChanges(root, c);
      text.push(`change limit: ${c}${written(changed)}`);
      if (n === undefined) json.changed = changed;
      json.maxChanges = c;
    }
    print(text.join("\n"), json);
    return 0;
  },
});
