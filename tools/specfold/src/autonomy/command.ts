import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { requireConfig } from "../repo.ts";
import { changeDir } from "../tasks/command.ts";
import { effectiveFrame } from "./effective.ts";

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
    if (sub === "set") throw new UsageError("autonomy set is not available yet");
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
