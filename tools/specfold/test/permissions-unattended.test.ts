import { describe, expect, it } from "vitest";
import { ACTIONS } from "../src/permissions/actions.ts";
import { resolveUnattended } from "../src/permissions/unattended.ts";

const every = <T>(value: T) => Object.fromEntries(ACTIONS.map((a) => [a, value]));

describe("permissions: unattended levels", () => {
  it("makes every action deny from missing-block without a block", () => {
    for (const setting of [undefined, null, {}, { push: "allow" }, { push: "allow", unattended: null }]) {
      const { levels, sources, errors } = resolveUnattended(setting);
      expect(errors).toEqual([]);
      expect(levels).toEqual(every("deny"));
      expect(sources).toEqual(every("missing-block"));
    }
  });

  it("makes an action the block leaves unset deny from default", () => {
    const { levels, sources, errors } = resolveUnattended({ push: "allow", unattended: { push: "ask" } });
    expect(errors).toEqual([]);
    expect(levels).toEqual({ ...every("deny"), push: "ask" });
    expect(sources).toEqual({ ...every("default"), push: "specfold.yaml" });
    expect(resolveUnattended({ unattended: {} }).sources).toEqual(every("default"));
  });

  it("rejects a block that is not a mapping", () => {
    expect(resolveUnattended({ unattended: "deny" }).errors).toEqual([
      "'permissions.unattended' must map action names to a level",
    ]);
    expect(resolveUnattended({ unattended: ["push"] }).errors).toHaveLength(1);
  });

  it("names an unknown action", () => {
    expect(resolveUnattended({ unattended: { "publish-release": "deny" } }).errors).toEqual([
      `'permissions.unattended.publish-release' is an unknown action; known actions: ${ACTIONS.join(", ")}`,
    ]);
  });

  it("names an unknown level and keeps the action at deny", () => {
    const { levels, sources, errors } = resolveUnattended({ unattended: { push: "sometimes" } });
    expect(errors).toEqual([
      "'permissions.unattended.push' has level 'sometimes'; allowed levels: allow, ask, deny",
    ]);
    expect(levels.push).toBe("deny");
    expect(sources.push).toBe("default");
  });

  it("rejects a level looser than permissions", () => {
    expect(resolveUnattended({ push: "ask", unattended: { push: "allow" } }).errors).toEqual([
      "'permissions.unattended.push: allow' is looser than 'permissions.push: ask'; an unattended run may only tighten permissions",
    ]);
  });

  it("rejects a sub-action looser than the block's push", () => {
    const setting = {
      push: "allow",
      "force-push": "allow",
      unattended: { push: "deny", "force-push": "allow" },
    };
    expect(resolveUnattended(setting).errors).toEqual([
      "'permissions.unattended.force-push: allow' is looser than 'permissions.unattended.push: deny'; the push rule matches it too, so set it to deny or stricter",
    ]);
  });

  it("reports every error in the order of the kinds", () => {
    const setting = {
      push: "ask",
      unattended: { "force-push": "allow", push: "sometimes", "publish-release": "deny" },
    };
    const errors = resolveUnattended(setting).errors;
    expect(errors).toHaveLength(4);
    expect(errors[0]).toContain("'permissions.unattended.publish-release' is an unknown action");
    expect(errors[1]).toContain("'permissions.unattended.push' has level 'sometimes'");
    expect(errors[2]).toContain("is looser than 'permissions.force-push: ask'");
    expect(errors[3]).toContain("is looser than 'permissions.unattended.push: deny'");
  });

  it("counts an invalid attended entry as ask", () => {
    expect(resolveUnattended({ push: "sometimes", unattended: { push: "ask" } }).errors).toEqual([]);
    expect(resolveUnattended({ push: "sometimes", unattended: { push: "allow" } }).errors).toEqual([
      "'permissions.unattended.push: allow' is looser than 'permissions.push: ask'; an unattended run may only tighten permissions",
    ]);
  });
});
