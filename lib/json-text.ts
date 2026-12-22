/**
 * JSON formatting that works on the text instead of on parsed values.
 *
 * JSON.parse followed by JSON.stringify rounds large numbers
 * (1234567890123456789 becomes 1234567890123456800), turns 1.0 into 1, and
 * keeps only the last of two equal keys. A formatter shouldn't change the
 * document, so these helpers re-space the original tokens.
 *
 * Callers must pass text that JSON.parse accepts.
 */

/** Strings, punctuation, then numbers and literals. */
const TOKEN_RE = /"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

function* tokens(text: string): Generator<string> {
  for (const m of text.matchAll(TOKEN_RE)) yield m[0];
}

/** Escapes are normalized the way JSON.stringify does it: \u0041 → A, \/ → /. */
function canonicalString(token: string): string {
  return token.includes("\\") ? JSON.stringify(JSON.parse(token)) : token;
}

/** Re-indent a JSON document. `indent` 0 minifies. */
export function formatJson(text: string, indent: number): string {
  const out: string[] = [];
  let depth = 0;
  let prev = "";
  const newline = () => (indent > 0 ? "\n" + " ".repeat(indent * depth) : "");
  for (const token of tokens(text)) {
    if (token === "}" || token === "]") {
      depth--;
      if (prev !== "{" && prev !== "[") out.push(newline());
      out.push(token);
    } else {
      if (prev === "{" || prev === "[") out.push(newline());
      if (token === "{" || token === "[") {
        out.push(token);
        depth++;
      } else if (token === ",") {
        out.push(",", newline());
      } else if (token === ":") {
        out.push(indent > 0 ? ": " : ":");
      } else {
        out.push(token[0] === '"' ? canonicalString(token) : token);
      }
    }
    prev = token;
  }
  return out.join("");
}

/** The items of a top-level JSON array, each minified. */
export function jsonArrayItems(text: string): string[] {
  const items: string[] = [];
  let current: string[] = [];
  let depth = 0;
  for (const token of tokens(text)) {
    if (token === "}" || token === "]") depth--;
    const separator = depth === 1 && token === ",";
    if (depth === 0 || separator) {
      if (current.length > 0) items.push(current.join(""));
      current = [];
    } else {
      current.push(token[0] === '"' ? canonicalString(token) : token);
    }
    if (token === "{" || token === "[") depth++;
  }
  return items;
}

/** A decimal literal as sign, digits and exponent, so 1.0, 1 and 10e-1 compare equal. */
function decimalKey(literal: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(literal);
  if (!m) return literal;
  const frac = m[3] ?? "";
  const digits = (m[2] + frac).replace(/^0+/, "");
  if (digits === "") return "0";
  const trimmed = digits.replace(/0+$/, "");
  const exponent = Number(m[4] ?? 0) - frac.length + (digits.length - trimmed.length);
  return `${m[1]}${trimmed}e${exponent}`;
}

export interface JsonHazards {
  /** Number literals a JavaScript number can't hold exactly. */
  roundedNumbers: string[];
  /** Keys that appear more than once in the same object. */
  repeatedKeys: string[];
}

/** Find the parts of a document that JSON.parse would change. */
export function findJsonHazards(text: string): JsonHazards {
  const rounded = new Set<string>();
  const repeated = new Set<string>();
  // One entry per open container: the keys seen so far, or null for an array.
  const stack: (Set<string> | null)[] = [];
  let expectKey = false;
  for (const token of tokens(text)) {
    if (token === "{") {
      stack.push(new Set());
      expectKey = true;
    } else if (token === "[") {
      stack.push(null);
      expectKey = false;
    } else if (token === "}" || token === "]") {
      stack.pop();
      expectKey = false;
    } else if (token === ",") {
      expectKey = Boolean(stack.at(-1));
    } else if (token[0] === '"') {
      const keys = stack.at(-1);
      if (expectKey && keys) {
        const key = JSON.parse(token) as string;
        if (keys.has(key)) repeated.add(key);
        keys.add(key);
      }
      expectKey = false;
    } else if (/^[-\d]/.test(token) && decimalKey(token) !== decimalKey(String(Number(token)))) {
      rounded.add(token);
    }
  }
  return { roundedNumbers: [...rounded], repeatedKeys: [...repeated] };
}

type SourceReviver = (key: string, value: unknown, context?: { source?: string }) => unknown;
const parseWithSource = JSON.parse as (text: string, reviver: SourceReviver) => unknown;
const rawJSON = (JSON as { rawJSON?: (text: string) => unknown }).rawJSON;

/**
 * JSON.parse that keeps large integers exact, as BigInt, in browsers that
 * give a reviver the source text. Elsewhere they are rounded as usual.
 */
export function parseJsonExact(text: string): unknown {
  return parseWithSource(text, (_key, value, context) =>
    rawJSON && typeof value === "number" && !Number.isSafeInteger(value) && /^-?\d+$/.test(context?.source ?? "")
      ? BigInt(context!.source!)
      : value,
  );
}

/** JSON.stringify that accepts the BigInts parseJsonExact returns. */
export function stringifyExact(value: unknown, indent?: number): string {
  return JSON.stringify(
    value,
    (_key, v: unknown) => (typeof v === "bigint" ? (rawJSON ? rawJSON(String(v)) : Number(v)) : v),
    indent,
  );
}

/** The rounded numbers that parseJsonExact can't save either. */
export function unsavedNumbers(hazards: JsonHazards): string[] {
  return hazards.roundedNumbers.filter((n) => !rawJSON || !/^-?\d+$/.test(n));
}

/** A short quoted list for a message: "a", "b" and 3 more. */
export function shortList(items: string[], max = 3): string {
  const shown = items.slice(0, max).join(", ");
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
}

const SPACE_RE = /[ \t\n\r]*/y;
const VALUE_RE =
  /"[^"\\\u0000-\u001f]*(?:\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})[^"\\\u0000-\u001f]*)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y;

/**
 * The 1-based line where a document stops being JSON, or null if it is valid.
 * JSON.parse can't tell: Safari never gives a position, and Chrome leaves it
 * out for some errors.
 */
export function jsonErrorLine(text: string): number | null {
  const open: string[] = [];
  let expect: "value" | "first item" | "first key" | "key" | "colon" | "separator" = "value";
  let at = 0;
  const lineHere = () => {
    // For a document that just ends, the last line with something on it.
    const before = text.slice(0, at);
    return (at === text.length ? before.trimEnd() : before).split("\n").length;
  };

  for (;;) {
    SPACE_RE.lastIndex = at;
    SPACE_RE.exec(text);
    at = SPACE_RE.lastIndex;
    const c = text[at];

    if (expect === "separator" && open.length === 0) return at === text.length ? null : lineHere();

    const inObject = open[open.length - 1] === "{";
    if (expect === "colon") {
      if (c !== ":") return lineHere();
      expect = "value";
      at++;
    } else if (c === (inObject ? "}" : "]") && open.length > 0 && /^(first|sep)/.test(expect)) {
      open.pop();
      expect = "separator";
      at++;
    } else if (expect === "separator") {
      if (c !== ",") return lineHere();
      expect = inObject ? "key" : "value";
      at++;
    } else if (expect === "key" || expect === "first key") {
      VALUE_RE.lastIndex = at;
      if (c !== '"' || !VALUE_RE.test(text)) return lineHere();
      expect = "colon";
      at = VALUE_RE.lastIndex;
    } else if (c === "{" || c === "[") {
      open.push(c);
      expect = c === "{" ? "first key" : "first item";
      at++;
    } else {
      VALUE_RE.lastIndex = at;
      if (!VALUE_RE.test(text)) return lineHere();
      expect = "separator";
      at = VALUE_RE.lastIndex;
    }
  }
}
