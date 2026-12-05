import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { requireConfig } from "../repo.ts";
import { lockLine, lockPath, readLock, releaseLock, takeLock } from "./lock.ts";
import { integrationBase, readQueue } from "./queue.ts";

const SUBCOMMANDS = ["list", "lock", "unlock"];

register({
  name: "integrate",
  summary: "list the merge queue and take or release its lock",
  usage: "specfold integrate list | lock <change> | unlock <change> | unlock --stale [--json]",
  options: { json: { type: "boolean" }, stale: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    const [sub, ...args] = positionals;
    if (sub === undefined || !SUBCOMMANDS.includes(sub))
      throw new UsageError(
        `${sub ? `unknown integrate subcommand '${sub}'` : "missing subcommand"}: list, lock or unlock`,
      );
    const stale = values.stale === true;
    if (stale && sub !== "unlock") throw new UsageError("--stale works only with integrate unlock");
    if (sub === "unlock" && stale && args.length > 0)
      throw new UsageError("integrate unlock takes a change or --stale, not both");
    if (sub === "unlock" && !stale && args.length === 0)
      throw new UsageError("integrate unlock needs 'unlock <change>' or 'unlock --stale'");
    const wanted = sub === "lock" || (sub === "unlock" && !stale) ? 1 : 0;
    if (args.length !== wanted)
      throw new UsageError(
        wanted === 1 ? `integrate ${sub} takes one change name` : `unexpected argument '${args[0]}'`,
      );
    const root = requireConfig(io.cwd).root;
    const json = values.json === true;
    const path = lockPath(root);
    const out = (lines: string[], data: Record<string, unknown>) =>
      io.stdout(json ? `${JSON.stringify(data, null, 2)}\n` : `${lines.join("\n")}\n`);
    const refuse = (error: string, lock: unknown): number => {
      if (json) out([], { ok: false, error, lock });
      else io.stderr(`specfold: ${error}\n`);
      return 1;
    };

    if (sub === "list") {
      const queue = readQueue(root, integrationBase(root));
      const lock = readLock(path);
      out(
        [
          ...(queue.length === 0
            ? ["no changes to integrate"]
            : queue.map((e) => `${e.change}  ${e.branch}  ${e.state}  ${e.reason}`)),
          lockLine(lock),
        ],
        { ok: true, queue, lock: lock ?? null },
      );
      return 0;
    }

    if (sub === "lock") {
      const change = args[0] as string;
      // a held lock is reported first, whatever the change is
      const held = readLock(path);
      if (!held && !readQueue(root, integrationBase(root)).some((e) => e.change === change))
        return refuse(`'${change}' is not in the merge queue; see 'specfold integrate list'`, null);
      const result = takeLock(path, change);
      if (!result.ok) return refuse(result.error, result.lock);
      out([`locked for ${change}`], { ok: true, lock: result.lock });
      return 0;
    }

    const result = releaseLock(path, args[0] ?? "", stale);
    if (!result.ok) return refuse(result.error, result.lock);
    out([result.removed ? `unlocked ${result.lock?.change ?? "the lock"}` : "no lock to remove"], {
      ok: true,
      removed: result.removed,
      lock: result.lock,
    });
    return 0;
  },
});
