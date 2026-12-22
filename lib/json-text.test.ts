import { describe, expect, it } from "vitest";
import {
  findJsonHazards,
  formatJson,
  jsonArrayItems,
  jsonErrorLine,
  parseJsonExact,
  shortList,
  stringifyExact,
} from "./json-text";

const SAMPLE =
  '{"a":[1,2,{"b":null}],"empty":{},"list":[],"s":"x, y: {z} [\\"q\\"]","n":-1.5e10,"t":true,"nested":[[1],[]]}';

describe("formatJson", () => {
  it("matches JSON.stringify on ordinary documents", () => {
    for (const doc of [SAMPLE, "[]", "{}", "1", '"x"', "null", "[[[]]]", '{"a":{"b":{"c":[1]}}}']) {
      const value: unknown = JSON.parse(doc);
      // -1.5e10 is written as -15000000000 by JSON.stringify; ours keeps it.
      const same = (s: string) => s.replace("-1.5e10", "-15000000000");
      expect(same(formatJson(doc, 2))).toBe(JSON.stringify(value, null, 2));
      expect(same(formatJson(doc, 4))).toBe(JSON.stringify(value, null, 4));
      expect(same(formatJson(doc, 0))).toBe(JSON.stringify(value));
    }
  });

  it("keeps numbers and repeated keys as written", () => {
    expect(formatJson('{ "id": 1234567890123456789, "v": 1.0, "k": 1, "k": 2 }', 0)).toBe(
      '{"id":1234567890123456789,"v":1.0,"k":1,"k":2}',
    );
  });

  it("normalizes string escapes the way JSON.stringify does", () => {
    expect(formatJson('["\\u0041\\/\\n"]', 0)).toBe('["A/\\n"]');
  });
});

describe("jsonArrayItems", () => {
  it("splits a top-level array without touching nested commas", () => {
    expect(jsonArrayItems('[ {"a": [1, 2]}, "x,y", 12345678901234567890, [] ]')).toEqual([
      '{"a":[1,2]}',
      '"x,y"',
      "12345678901234567890",
      "[]",
    ]);
    expect(jsonArrayItems("[]")).toEqual([]);
  });
});

describe("findJsonHazards", () => {
  it("reports only numbers a double can't hold", () => {
    expect(findJsonHazards("[1, 1.0, 0.1, 1e2, 100, -0, 9007199254740991, 1.50]").roundedNumbers).toEqual([]);
    expect(findJsonHazards("[1234567890123456789, 1e400, 0.12345678901234567890123]").roundedNumbers).toEqual([
      "1234567890123456789",
      "1e400",
      "0.12345678901234567890123",
    ]);
  });

  it("reports repeated keys per object, not across objects or values", () => {
    expect(findJsonHazards('{"a":1,"b":{"a":2},"c":"a","a":3}').repeatedKeys).toEqual(["a"]);
    expect(findJsonHazards('[{"a":1},{"a":2}]').repeatedKeys).toEqual([]);
    expect(findJsonHazards('{"\\u0061":1,"a":2}').repeatedKeys).toEqual(["a"]);
  });
});

describe("parseJsonExact and stringifyExact", () => {
  it("round-trips a large integer", () => {
    const text = '{"id":1234567890123456789,"n":5}';
    expect(stringifyExact(parseJsonExact(text))).toBe(text);
  });
});

describe("shortList", () => {
  it("cuts long lists", () => {
    expect(shortList(["a", "b"])).toBe("a, b");
    expect(shortList(["a", "b", "c", "d", "e"])).toBe("a, b, c and 2 more");
  });
});

describe("jsonErrorLine", () => {
  it("finds the line", () => {
    for (const [doc, line] of [
      ['{"a":1,\n "b":}', 2],
      ['{"a":1,\n "b":2,\n}', 3],
      ['{\n"a":1\n"b":2}', 3],
      ['[1,\n2,\n"y",\nzz]', 4],
      ["[1,\n01]", 2],
      ['{"a":\n"no end', 2],
      ['{"a":[1,2]\n\n\n', 1],
      ["[1]\n]", 2],
      ["", 1],
      ["{'a':1}", 1],
    ] as const) {
      expect([doc, jsonErrorLine(doc)]).toEqual([doc, line]);
    }
  });

  it("agrees with JSON.parse on what is valid", () => {
    // Break a valid document one character at a time.
    const doc = '{"a":[1,-2.5e+3,{"b":null}],"":{},"l":[],"s":"x\\n\\u00e9 \\"q\\"","t":true,"f":[[false],[]]}';
    const isValid = (text: string) => {
      try {
        JSON.parse(text);
        return true;
      } catch {
        return false;
      }
    };
    for (let i = 0; i <= doc.length; i++) {
      for (const text of [doc.slice(0, i), doc.slice(0, i) + doc.slice(i + 1), ...'0-.,:"[]{}\\ue\n'.split("").map((c) => doc.slice(0, i) + c + doc.slice(i))]) {
        expect([text, jsonErrorLine(text) === null]).toEqual([text, isValid(text)]);
      }
    }
  });

  it("handles long and deep documents", () => {
    expect(jsonErrorLine(`[${'{"k":"v"},\n'.repeat(100_000)}oops]`)).toBe(100_001);
    expect(jsonErrorLine(`"${"\\n".repeat(1_000_000)}"`)).toBeNull();
    expect(jsonErrorLine("[".repeat(100_000))).toBe(1);
  });
});
