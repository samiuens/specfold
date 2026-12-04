import { describe, expect, it } from "vitest";
import { isAbsent, isActor, withoutAbsent } from "../src/okf-values.ts";

describe("isAbsent and withoutAbsent", () => {
  it("treats null, empty string and empty list as absent", () => {
    expect(isAbsent(null)).toBe(true);
    expect(isAbsent("")).toBe(true);
    expect(isAbsent([])).toBe(true);
    expect(isAbsent(0)).toBe(false);
    expect(isAbsent(false)).toBe(false);
    expect(isAbsent("x")).toBe(false);
  });

  it("drops top-level absent values and leaves nested ones", () => {
    const data = { a: null, b: "", c: [], d: "x", e: { f: "" }, g: [[]] };
    expect(withoutAbsent(data)).toEqual({ d: "x", e: { f: "" }, g: [[]] });
    expect(data.a).toBeNull();
  });
});

describe("isActor", () => {
  it("accepts producers and schemes", () => {
    expect(isActor("claude-code/x")).toBe(true);
    expect(isActor("team:payments")).toBe(true);
    expect(isActor("human:ada")).toBe(true);
  });

  it("rejects bare words and empty ids", () => {
    expect(isActor("claude")).toBe(false);
    expect(isActor("human:")).toBe(false);
    expect(isActor("Human:ada")).toBe(false);
    expect(isActor(5)).toBe(false);
  });
});
