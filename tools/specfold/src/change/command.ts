import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { agentBy } from "../actor.ts";
import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { plural } from "../findings.ts";
import { localBase } from "../hooks/base.ts";
import { isoWithOffset } from "../new/command.ts";
import { type Config, requireConfig, resolveBundleRoot } from "../repo.ts";
import { changeDir, checkChangeTasks, taskFindingLine } from "../tasks/command.ts";
import type { TaskFinding } from "../tasks/rules.ts";
import { checkBrief } from "./brief.ts";
import { checkKnowledge } from "./knowledge.ts";
import { checkReady, plannedBase, type ReadyOptions, readChangeMeta, writeReadyMarker } from "./ready.ts";

/** `skip_specs: true` in the change's .openspec.yaml. */
function skipsSpecs(dir: string): boolean {
  const path = join(dir, ".openspec.yaml");
  if (!existsSync(path)) return false;
  try {
    return (parse(readFileSync(path, "utf8")) as { skip_specs?: unknown } | null)?.skip_specs === true;
  } catch {
    return false;
  }
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Brief, knowledge and tasks findings for one active change, ordered by file, line and rule. */
export function checkChange(config: Config, bundleRoot: string, change: string): TaskFinding[] {
  const dir = changeDir(config, change);
  const findings = [
    ...checkBrief(bundleRoot, dir, change, skipsSpecs(dir)),
    ...checkKnowledge(config, bundleRoot, dir, { relDir: `openspec/changes/${change}` }).findings.filter(
      (f) => !(skipsSpecs(dir) && f.rule === "K5"),
    ),
    ...checkChangeTasks(config, change),
  ];
  return findings.sort(
    (a, b) => compare(a.file, b.file) || (a.line ?? 0) - (b.line ?? 0) || compare(a.rule, b.rule),
  );
}

/** `checkChange` once the change has tasks.md; before that it is being planned and only its brief is checked. */
export function checkPlannedChange(config: Config, bundleRoot: string, change: string): TaskFinding[] {
  const findings = checkChange(config, bundleRoot, change);
  return existsSync(join(changeDir(config, change), "tasks.md"))
    ? findings
    : findings.filter((f) => f.rule.startsWith("B"));
}

/** `checkChange` plus the ready rules R1-R7, ordered the same way. */
export function checkChangeReady(
  config: Config,
  bundleRoot: string,
  change: string,
  opts: ReadyOptions = {},
): TaskFinding[] {
  return [...checkChange(config, bundleRoot, change), ...checkReady(config, change, opts)].sort(
    (a, b) => compare(a.file, b.file) || (a.line ?? 0) - (b.line ?? 0) || compare(a.rule, b.rule),
  );
}

register({
  name: "change",
  summary: "check a change's brief.md, knowledge.md and tasks.md; --ready checks and --mark marks it ready",
  usage: "specfold change check <change> [--ready [--mark [--refresh]] [--by <actor>]] [--json]",
  options: {
    json: { type: "boolean" },
    ready: { type: "boolean" },
    mark: { type: "boolean" },
    refresh: { type: "boolean" },
    by: { type: "string" },
  },
  run: ({ io, values, positionals }) => {
    const [sub, change, ...extra] = positionals;
    if (sub !== "check")
      throw new UsageError(
        sub ? `unknown change subcommand '${sub}'` : "missing subcommand: specfold change check",
      );
    if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);
    if (values.mark && !values.ready) throw new UsageError("--mark needs --ready");
    if (values.refresh && !values.mark) throw new UsageError("--refresh needs --mark");
    if (values.by !== undefined && !values.mark) throw new UsageError("--by needs --mark");
    const config = requireConfig(io.cwd);
    changeDir(config, change);
    const name = change as string;
    const bundleRoot = resolveBundleRoot(io.cwd, undefined, config);
    const recorded = readChangeMeta(config, name).base;
    const hasBase = typeof recorded === "string" && recorded !== "";
    // --mark writes the merge base when none is recorded, and --refresh replaces the recorded one,
    // so the check judges that base
    const base = values.mark && (values.refresh || !hasBase) ? plannedBase(config) : undefined;
    if (values.refresh && hasBase && recorded === base) {
      const ref = localBase(config.root);
      const message = `not refreshed: x-base ${recorded.slice(0, 7)} is still the merge base with ${ref}; merge ${ref} into this branch first`;
      const json = { ok: false, change, errors: 0, warnings: 0, findings: [], marked: false, message };
      io.stdout(values.json ? `${JSON.stringify(json, null, 2)}\n` : `${message}\n`);
      return 1;
    }
    const findings = values.ready
      ? checkChangeReady(config, bundleRoot, name, {
          base,
          marking: values.mark === true,
          refreshing: values.refresh === true,
        })
      : checkChange(config, bundleRoot, name);
    const errors = findings.filter((f) => f.severity === "error").length;
    const warnings = findings.length - errors;
    let marked: { by: string; at: string } | undefined;
    if (values.mark && errors === 0) {
      const model = process.env.SPECFOLD_MODEL;
      const by =
        (values.by as string | undefined) ?? (model ? agentBy(config, model) : "process:specfold-change");
      marked = { by, at: isoWithOffset(new Date()) };
      writeReadyMarker(config, name, { ...marked, base });
    }
    if (values.json) {
      io.stdout(
        `${JSON.stringify({ ok: errors === 0, change, errors, warnings, findings, ...(values.mark ? { marked: marked ?? null } : {}) }, null, 2)}\n`,
      );
    } else {
      // ready-rule warnings (R7 without a default branch) are printed too; other warnings stay summary-only
      const lines = findings
        .filter((f) => f.severity === "error" || f.rule.startsWith("R"))
        .map(taskFindingLine);
      lines.push(`change check ${change}: ${plural(errors, "error")}, ${plural(warnings, "warning")}`);
      if (values.mark)
        lines.push(
          marked ? `marked ${change} ready (by ${marked.by})` : `not marked: ${change} is not ready`,
        );
      io.stdout(`${lines.join("\n")}\n`);
    }
    return errors === 0 ? 0 : 1;
  },
});
