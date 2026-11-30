import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isMap, isScalar, parseDocument } from "yaml";
import { register } from "../cli.ts";
import { EnvError, UsageError } from "../errors.ts";
import { CONFIG_FILE, requireConfig } from "../repo.ts";
import { changeDir } from "../tasks/command.ts";
import { Splice } from "../yaml.ts";
import { effectiveFrame } from "./effective.ts";
import { isLevel, LEVELS, type Level } from "./frame.ts";

/** Sets `autonomy.level` in specfold.yaml, keeping every other line; returns whether the file changed. */
function writeLevel(root: string, level: Level): boolean {
  const path = join(root, CONFIG_FILE);
  const source = readFileSync(path, "utf8");
  const doc = parseDocument(source);
  const splice = new Splice(CONFIG_FILE, path, source);
  const autonomy = doc.get("autonomy", true);
  if (isMap(autonomy) && !autonomy.flow) {
    const current = autonomy.get("level", true);
    if (isScalar(current) && current.value === level) return false;
    if (autonomy.has("level")) splice.replace(current, level);
    else {
      // insert as the first entry, at the mapping's indentation
      const key = autonomy.items[0]?.key as { range?: [number, number] } | undefined;
      if (!key?.range) throw new EnvError(`${CONFIG_FILE}: set 'autonomy.level' by hand`);
      const start = key.range[0];
      const pad = start - (source.lastIndexOf("\n", start - 1) + 1);
      splice.replace(key, `level: ${level}\n${" ".repeat(pad)}${source.slice(start, key.range[1])}`);
    }
  } else if (doc.has("autonomy") && isScalar(autonomy) && autonomy.value === null) {
    splice.fill(autonomy, `  level: ${level}`);
  } else if (!doc.has("autonomy")) {
    splice.append(`autonomy:\n  level: ${level}`);
  } else
    throw new EnvError(`${CONFIG_FILE}: 'autonomy' is not a block mapping; set 'autonomy.level' by hand`);
  splice.commit((d) => d.getIn(["autonomy", "level"]) === level);
  return true;
}

register({
  name: "autonomy",
  summary: "show the frame of what agents may decide alone, or set its level",
  usage: "specfold autonomy show [<change>] [--json] | set <level> [--json]",
  options: { json: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    const [sub, ...args] = positionals;
    if (sub !== "set" && sub !== "show") throw new UsageError("missing or unknown subcommand: show or set");
    const config = requireConfig(io.cwd);
    const json = (data: Record<string, unknown>) => io.stdout(`${JSON.stringify(data, null, 2)}\n`);
    if (sub === "set") {
      if (args.length !== 1 || !isLevel(args[0]))
        throw new UsageError(`autonomy set takes one level (${LEVELS.join(", ")}), got '${args.join(" ")}'`);
      const level = args[0];
      const changed = writeLevel(config.root, level);
      if (values.json) json({ ok: true, level, changed });
      else
        io.stdout(
          changed
            ? `autonomy level: ${level}, written to ${CONFIG_FILE}\n`
            : `autonomy level: ${level}, already set\n`,
        );
      return 0;
    }
    if (args.length > 1) throw new UsageError(`unexpected argument '${args[1]}'`);
    const change = args[0];
    if (change !== undefined) changeDir(config, change);
    const { frame, errors } = effectiveFrame(config, change);
    if (!frame) {
      if (values.json)
        json({
          ok: false,
          level: config.autonomy.level,
          levelSource: config.autonomy.levelSet ? "specfold.yaml" : "default",
          maxAssumptions: config.autonomy.maxAssumptions,
          categories: [],
          errors,
        });
      else
        for (const e of errors) io.stdout(`${e.file}${e.line === null ? "" : `:${e.line}`} ${e.message}\n`);
      return 1;
    }
    if (values.json) {
      json({ ok: true, ...frame, errors: [] });
      return 0;
    }
    const width = Math.max(...frame.categories.map((c) => c.id.length));
    io.stdout(
      `level: ${frame.level} (from ${frame.levelSource})\nmax_assumptions: ${frame.maxAssumptions}\n`,
    );
    for (const c of frame.categories)
      io.stdout(`${c.id.padEnd(width)}  ${c.effect.padEnd(6)}  ${c.source}\n`);
    return 0;
  },
});
