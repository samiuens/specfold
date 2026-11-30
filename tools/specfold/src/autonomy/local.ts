import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { LOCAL_FILE } from "../verify/login.ts";
import { type AutonomySetting, type LocalAutonomy, parseLocalAutonomy } from "./frame.ts";

/** The personal `autonomy` override in `.specfold/local.yaml`; an absent file or key tightens nothing. */
export function readLocalAutonomy(
  root: string,
  repo: AutonomySetting,
): { local?: LocalAutonomy; errors: string[] } {
  const path = join(root, LOCAL_FILE);
  if (!existsSync(path)) return { local: { park: [] }, errors: [] };
  let data: unknown;
  try {
    data = parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { errors: [`${LOCAL_FILE}: ${(error as Error).message.split("\n")[0]}`] };
  }
  const autonomy =
    typeof data === "object" && data !== null && "autonomy" in data ? data.autonomy : undefined;
  return parseLocalAutonomy(autonomy, repo, LOCAL_FILE);
}
