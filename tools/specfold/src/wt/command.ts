import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { plural } from "../findings.ts";
import { readLimit, readMaxChanges, slots, TOOL_DEFAULT } from "../parallel/limit.ts";
import { requireConfig } from "../repo.ts";
import { planBatches, planReady } from "./plan.ts";
import {
  claimWorktree,
  cleanWorktrees,
  mainCheckout,
  newWorktree,
  type Outcome,
  setupWorktree,
} from "./worktrees.ts";

const SUBCOMMANDS = ["plan", "new", "claim", "setup", "clean"];

register({
  name: "wt",
  summary: "plan, create, set up and clean worktrees for parallel changes and task groups",
  usage:
    "specfold wt plan [--ready] | new <change> | claim <change> [--resume] | setup | clean [--base <ref>] [--json]",
  options: {
    base: { type: "string" },
    resume: { type: "boolean" },
    ready: { type: "boolean" },
    json: { type: "boolean" },
  },
  run: ({ io, values, positionals }) => {
    const [sub, ...args] = positionals;
    if (sub === undefined || !SUBCOMMANDS.includes(sub))
      throw new UsageError(
        `${sub ? `unknown wt subcommand '${sub}'` : "missing subcommand"}: plan, new, claim, setup or clean`,
      );
    const wanted = sub === "new" || sub === "claim" ? 1 : 0;
    if (args.length !== wanted)
      throw new UsageError(
        wanted === 1 ? `wt ${sub} takes one change name` : `unexpected argument '${args[0]}'`,
      );
    if (values.base !== undefined && sub !== "clean") throw new UsageError("--base works only with wt clean");
    if (values.resume && sub !== "claim") throw new UsageError("--resume works only with wt claim");
    if (values.ready && sub !== "plan") throw new UsageError("--ready works only with wt plan");
    const config = requireConfig(io.cwd);
    const root = config.root;
    const print = (lines: string[], json: Record<string, unknown>) =>
      io.stdout(values.json ? `${JSON.stringify(json, null, 2)}\n` : `${lines.join("\n")}\n`);
    const log = (text: string) => {
      if (text) io.stderr(text.endsWith("\n") ? text : `${text}\n`);
    };

    if (sub === "plan") {
      const limit = readLimit(root).value ?? TOOL_DEFAULT;
      const maxChanges = readMaxChanges(root).value;
      const { slots: count } = slots(limit, maxChanges);
      const size = Math.max(1, count);
      const { conflicts, batches, skipped } = values.ready
        ? planReady(config, io.cwd, size, mainCheckout(root))
        : { ...planBatches(root, size), skipped: [] };
      const changes = batches.reduce((n, b) => n + b.length, 0);
      print(
        [
          ...conflicts.map((c) => `conflict: ${c.first} and ${c.second}: ${c.reason}`),
          ...batches.map((b, i) => `batch ${i + 1}: ${b.join(", ")}`),
          ...skipped.map((s) => `skipped ${s.change}: ${s.reason}`),
          `wt plan: ${plural(changes, "active change")} in ${batches.length} ${batches.length === 1 ? "batch" : "batches"}, ${plural(count, "slot")} (parallel.max_changes ${maxChanges}, subagent limit ${limit})`,
        ],
        { ok: true, limit, maxChanges, slots: count, conflicts, batches, skipped },
      );
      return 0;
    }

    const outcome: Outcome =
      sub === "new"
        ? newWorktree(root, args[0] as string, log)
        : sub === "claim"
          ? claimWorktree(root, args[0] as string, values.resume === true, log)
          : sub === "setup"
            ? setupWorktree(io.cwd, log)
            : cleanWorktrees(root, values.base as string | undefined);
    if ((sub === "new" || sub === "claim") && !outcome.ok) {
      if (values.json) print([], { ok: false, error: outcome.lines.join("; ") });
      else {
        const nothing = sub === "new" ? "nothing was created" : "nothing was changed";
        io.stderr(`specfold: ${outcome.lines.join("; ")}; ${nothing}\n`);
      }
      return 1;
    }
    print(outcome.lines, { ok: outcome.ok, lines: outcome.lines });
    return outcome.ok ? 0 : 1;
  },
});
