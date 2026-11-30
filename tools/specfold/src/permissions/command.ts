import { register } from "../cli.ts";
import { EnvError, UsageError } from "../errors.ts";
import { plural } from "../findings.ts";
import { requireConfig } from "../repo.ts";
import { SETTINGS_FILE } from "./render.ts";
import { showLines, showPermissions } from "./show.ts";
import { planLines, readPermissionsSetting, syncPermissions } from "./sync.ts";
import { UNATTENDED_FILE } from "./unattended.ts";

register({
  name: "permissions",
  summary: "render the permissions in specfold.yaml into agent tool settings, or show their levels",
  usage: "specfold permissions sync [--check] [--json] | show [--unattended] [--json]",
  options: { check: { type: "boolean" }, unattended: { type: "boolean" }, json: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    const [sub, ...extra] = positionals;
    if (sub !== "sync" && sub !== "show")
      throw new UsageError(
        sub
          ? `unknown permissions subcommand '${sub}'`
          : "missing subcommand: specfold permissions sync or show",
      );
    if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);
    if (sub === "show") {
      if (values.check) throw new UsageError("permissions show does not take --check");
      const config = requireConfig(io.cwd);
      const unattended = values.unattended === true;
      const shown = showPermissions(readPermissionsSetting(config.root), unattended);
      const ok = shown.problems.length === 0;
      io.stdout(
        values.json
          ? `${JSON.stringify({ ok, unattended, ...shown }, null, 2)}\n`
          : `${showLines(shown).join("\n")}\n`,
      );
      return ok ? 0 : 1;
    }
    if (values.unattended) throw new UsageError("permissions sync does not take --unattended");
    const config = requireConfig(io.cwd);
    const check = values.check === true;
    const plan = syncPermissions(config, check);
    if (plan.conflict) throw new EnvError(`${SETTINGS_FILE} ${plan.conflict}; nothing was written`);
    if (plan.unattended.conflict)
      throw new EnvError(`${UNATTENDED_FILE} ${plan.unattended.conflict}; nothing was written`);
    const changes = [
      ...plan.changes,
      ...plan.unattended.changes.map((c) => ({ ...c, target: UNATTENDED_FILE })),
      ...(plan.omp?.changes ?? []),
    ];
    const ok = plan.problems.length === 0 && (!check || changes.length === 0);

    if (values.json) {
      const { target, problems } = plan;
      const omp_target = plan.omp?.target ?? null;
      const unattended_target = plan.unattended.target;
      io.stdout(
        `${JSON.stringify({ ok, check, target, omp_target, unattended_target, changes, problems }, null, 2)}\n`,
      );
    } else {
      const lines = planLines(plan);
      const name = `permissions sync${check ? " --check" : ""}`;
      if (plan.problems.length > 0)
        lines.push(
          `${name}: ${plural(plan.problems.length, "problem")} in 'permissions', nothing was written`,
        );
      else if (plan.target === null && plan.omp === undefined)
        lines.push(
          `${name}: no tool needs rendered rules (agents.targets has no .claude/skills and tools has no omp)`,
        );
      else
        lines.push(
          `${name}: ${changes.length === 0 ? "rules are up to date" : plural(changes.length, "change")}`,
        );
      io.stdout(`${lines.join("\n")}\n`);
    }
    return ok ? 0 : 1;
  },
});
