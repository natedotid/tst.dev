import { describe, expect, it } from "vitest";
import { parseTime } from "./epoch";

const iso = (s: string) => parseTime(s)?.date.toISOString();

describe("parseTime", () => {
  it("reads plain numbers as epoch time, whatever their length", () => {
    expect(iso("0")).toBe("1970-01-01T00:00:00.000Z");
    expect(iso("5")).toBe("1970-01-01T00:00:05.000Z");
    expect(iso("-1")).toBe("1969-12-31T23:59:59.000Z");
    expect(iso("86400")).toBe("1970-01-02T00:00:00.000Z");
    expect(iso("123456789")).toBe("1973-11-29T21:33:09.000Z");
    expect(iso(" 1700000000 ")).toBe("2023-11-14T22:13:20.000Z");
  });

  it("picks the unit from the number of digits", () => {
    for (const [text, unit] of [
      ["1700000000", "seconds"],
      ["1700000000000", "milliseconds"],
      ["1700000000000000", "microseconds"],
      ["1700000000000000000", "nanoseconds"],
    ]) {
      expect(parseTime(text)?.unit).toBe(unit);
      expect(iso(text)).toBe("2023-11-14T22:13:20.000Z");
    }
  });

  it("accepts fractions of a second", () => {
    expect(iso("1700000000.123")).toBe("2023-11-14T22:13:20.123Z");
    expect(iso("1700000000.5")).toBe("2023-11-14T22:13:20.500Z");
  });

  it("still reads date strings", () => {
    expect(parseTime("2024-01-01T00:00:00Z")).toEqual({ date: new Date(Date.UTC(2024, 0, 1)), unit: null });
  });

  it("rejects everything else", () => {
    for (const bad of ["", "  ", "soon", "99999999999999999999999999"]) expect(parseTime(bad)).toBeNull();
  });
});
