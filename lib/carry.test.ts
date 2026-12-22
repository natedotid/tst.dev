import { afterEach, describe, expect, it } from "vitest";
import { carryText, dropCarried, peekCarried } from "./carry";

afterEach(dropCarried);

describe("text carried from the home page", () => {
  it("is only for the field it was sent to", () => {
    carryText("hash", "b64", "aGVsbG8=");
    expect(peekCarried("hash", "input")).toBeNull();
    expect(peekCarried("json", "b64")).toBeNull();
    expect(peekCarried("hash", "b64")).toBe("aGVsbG8=");
  });

  it("is gone once dropped", () => {
    carryText("jwt", "token", "a.b.c");
    dropCarried();
    expect(peekCarried("jwt", "token")).toBeNull();
  });

  it("is replaced by newer text", () => {
    carryText("json", "input", "[1]");
    carryText("json", "input", "[2]");
    expect(peekCarried("json", "input")).toBe("[2]");
  });
});
