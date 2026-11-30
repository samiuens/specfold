// `specfold next`: name the next change for an unattended run, and record or clear the claim on it.

import { register } from "../cli.ts";
import { UsageError } from "../errors.ts";
import { isoWithOffset } from "../new/command.ts";
import { requireConfig } from "../repo.ts";
import { RUN_FILE, readClaim, releaseClaim, writeClaim } from "./claim.ts";
import { hintLine } from "./hint.ts";
import { pickNext } from "./next.ts";

register({
  name: "next",
  summary: "name the next change for an unattended run; --claim records it, --release clears it",
  usage: "specfold next [--claim | --release] [--json]",
  options: { claim: { type: "boolean" }, release: { type: "boolean" }, json: { type: "boolean" } },
  run: ({ io, values, positionals }) => {
    if (positionals.length > 0) throw new UsageError(`unexpected argument '${positionals[0]}'`);
    if (values.claim && values.release) throw new UsageError("--claim and --release exclude each other");
    const config = requireConfig(io.cwd);

    if (values.release) {
      const { released, found } = releaseClaim(config.root);
      if (values.json) io.stdout(`${JSON.stringify({ ok: true, released }, null, 2)}\n`);
      else if (!found) io.stdout("no claim to release\n");
      else io.stdout(released === null ? `released a malformed ${RUN_FILE}\n` : `released ${released}\n`);
      return 0;
    }

    const pick = pickNext(config, io.cwd, readClaim(config.root));
    const claimed = values.claim === true && pick.action === "run" ? pick.change : null;
    if (claimed !== null)
      writeClaim(config.root, {
        change: claimed,
        branch: `feat/${claimed}`,
        started_at: isoWithOffset(new Date()),
      });
    if (values.json) {
      io.stdout(`${JSON.stringify({ ok: true, ...pick }, null, 2)}\n`);
      return 0;
    }
    const { ready, low, high } = pick.queue;
    const hint = hintLine(pick.queue);
    const lines = [
      pick.change === null ? pick.action : `${pick.action} ${pick.change}`,
      ...(claimed === null ? [] : [`claimed ${claimed} on feat/${claimed}`]),
      `reason: ${pick.reason}`,
      `queue: ${ready} ready (low ${low}, high ${high})`,
      ...(hint === undefined ? [] : [hint]),
    ];
    io.stdout(`${lines.join("\n")}\n`);
    return 0;
  },
});
