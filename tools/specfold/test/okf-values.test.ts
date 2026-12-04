import { describe, expect, it } from "vitest";
import { isAbsent, isActor, parseInstant, withoutAbsent } from "../src/okf-values.ts";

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

describe("parseInstant", () => {
  it("parses date-times with an explicit offset", () => {
    expect(parseInstant("2026-10-26T10:00:00Z")).toBe(Date.UTC(2026, 9, 26, 10));
    expect(parseInstant("2026-10-26T10:00:00+01:00")).toBe(Date.UTC(2026, 9, 26, 9));
  });

  it("accepts a plain date only with dateOnly", () => {
    expect(parseInstant("2026-10-26")).toBeUndefined();
    expect(parseInstant("2026-10-26", { dateOnly: true })).toBe(Date.UTC(2026, 9, 26));
  });

  it("rejects offset-less, impossible and free-text values", () => {
    expect(parseInstant("2026-10-26T10:00:00")).toBeUndefined();
    expect(parseInstant("2026-02-30", { dateOnly: true })).toBeUndefined();
    expect(parseInstant("2026-02-30T10:00:00Z")).toBeUndefined();
    expect(parseInstant("next spring", { dateOnly: true })).toBeUndefined();
    expect(parseInstant(undefined)).toBeUndefined();
  });
});
