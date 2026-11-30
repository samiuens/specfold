import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { splitSections } from "../change/brief.ts";
import type { Config } from "../repo.ts";
import { LOCAL_FILE } from "../verify/login.ts";
import { LATITUDE_SECTION, parseLatitude } from "./brief.ts";
import { type BriefLatitude, type Frame, resolveFrame } from "./frame.ts";
import { readLocalAutonomy } from "./local.ts";

export interface FrameError {
  /** Repository-relative file the error is in. */
  file: string;
  line: number | null;
  message: string;
}

export interface EffectiveFrame {
  /** Set only when there is no error. */
  frame?: Frame;
  errors: FrameError[];
}

/** The frame for the repository, or for one change when `change` is given. */
export function effectiveFrame(config: Config, change?: string): EffectiveFrame {
  const errors: FrameError[] = [];
  const { local, errors: localErrors } = readLocalAutonomy(config.root, config.autonomy);
  errors.push(...localErrors.map((message) => ({ file: LOCAL_FILE, line: null, message })));
  let latitude: BriefLatitude | undefined;
  if (change !== undefined) {
    const file = `openspec/changes/${change}/brief.md`;
    const path = join(config.root, file);
    const section = existsSync(path)
      ? splitSections(readFileSync(path, "utf8")).get(LATITUDE_SECTION)
      : undefined;
    if (section) {
      const parsed = parseLatitude(section);
      latitude = parsed.latitude;
      errors.push(...parsed.problems.map((p) => ({ file, line: p.line, message: p.message })));
    }
  }
  if (errors.length > 0) return { errors };
  return { frame: resolveFrame(config.autonomy, local, latitude), errors };
}
