/**
 * SPF (Sender Policy Framework) record parsing and explanation.
 * Pure: SPF records are short text, no browser APIs needed.
 */

export type SpfQualifier = "+" | "-" | "~" | "?";

export interface SpfMechanism {
  /** Mechanism name: all, include, ip4, ip6, a, mx, ptr, exists. */
  type: string;
  qualifier: SpfQualifier;
  /** Argument: what follows the colon, or a bare prefix length for `a/24`. Empty when there is none. */
  value: string;
}

export interface SpfParse {
  /** "spf1" when the version tag is valid; null when missing or wrong. */
  version: string | null;
  mechanisms: SpfMechanism[];
  /** Non-mechanism key=value tokens (exp, redirect, reroot, …). */
  modifiers: Record<string, string>;
  /** Qualifier of the `all` mechanism, if present. */
  all: SpfQualifier | null;
  /** Tokens that are neither a known mechanism nor a modifier; likely typos. */
  unknownTokens: string[];
  /** Set when the record has no usable `v=spf1` version tag. */
  error: string | null;
}

/** Mechanism types that require an argument after a colon (`exist` is the pre-RFC alias of `exists`). */
const ARG_MACHINES = new Set(["include", "ip4", "ip6", "exists", "exist"]);
/** Mechanism types with an optional domain argument (RFC 7208 §5). */
const OPTARG_MACHINES = new Set(["a", "mx", "ptr"]);
const BARE_MACHINES = new Set(["all"]);

// Names are case-insensitive (RFC 7208 §4.6.1). `a` and `mx` may carry a
// prefix length with no colon: a/24, mx//64.
const MECHANISM_RE = /^([+~?-]?)([a-z][a-z0-9]*)(?::(.+)|(\/.+))?$/i;
const MODIFIER_RE = /^([a-z][a-z0-9-]*)=(.+)$/i;

export function parseSpf(record: string): SpfParse {
  const out: SpfParse = {
    version: null,
    mechanisms: [],
    modifiers: {},
    all: null,
    unknownTokens: [],
    error: null,
  };
  const tokens = record.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    out.error = "Empty record";
    return out;
  }

  // The version tag must be the first token and must be exactly `v=spf1`.
  const [versionTag, ...rest] = tokens;
  const vMatch = versionTag.match(/^v=([a-z0-9-]+)$/);
  if (!vMatch || vMatch[1] !== "spf1") {
    out.error = `Missing or invalid version tag (expected "v=spf1", found "${versionTag}")`;
    return out;
  }
  out.version = "spf1";

  for (const token of rest) {
    const mech = token.match(MECHANISM_RE);
    if (mech) {
      const qualifier = (mech[1] || "+") as SpfQualifier;
      const type = mech[2].toLowerCase();
      const value = mech[3] ?? mech[4] ?? "";
      const known = ARG_MACHINES.has(type) || OPTARG_MACHINES.has(type) || BARE_MACHINES.has(type);
      const missingRequiredArg = ARG_MACHINES.has(type) && value === "";
      if (!known || missingRequiredArg) {
        out.unknownTokens.push(token);
        continue;
      }
      out.mechanisms.push({ type, qualifier, value });
      if (type === "all") out.all = qualifier;
      continue;
    }
    const mod = token.match(MODIFIER_RE);
    if (mod) {
      out.modifiers[mod[1].toLowerCase()] = mod[2];
      continue;
    }
    out.unknownTokens.push(token);
  }
  return out;
}

/**
 * Count the terms that cause DNS lookups during evaluation (RFC 7208
 * §4.6.4): a, mx, ptr, include, exists, and the redirect modifier. The limit
 * is 10 per evaluation. Static count only: an `include`'s own record can add
 * more.
 */
export function countSpfLookups(record: string): { staticLookups: number; wouldExceed: boolean } {
  const parsed = parseSpf(record);
  const mechanisms = parsed.mechanisms.filter((m) =>
    ["a", "mx", "ptr", "include", "exists", "exist"].includes(m.type),
  ).length;
  // redirect is only followed when there is no `all` (§6.1).
  const staticLookups = mechanisms + (parsed.modifiers.redirect && parsed.all === null ? 1 : 0);
  return { staticLookups, wouldExceed: staticLookups > 10 };
}

const QUALIFIER_WORD: Record<SpfQualifier, string> = {
  "+": "pass",
  "-": "fail",
  "~": "softfail",
  "?": "neutral",
};

/** "this domain", or the named host, with any prefix length spelled out. */
function hostArg(value: string): string {
  const slash = value.indexOf("/");
  const host = slash === -1 ? value : value.slice(0, slash);
  return `${host || "this domain"}${slash === -1 ? "" : `, widened to ${value.slice(slash)}`}`;
}

/** One sentence per term of a parsed SPF record. */
export function explainSpf(record: string): string[] {
  const parsed = parseSpf(record);
  if (parsed.error) return [parsed.error];

  const lines: string[] = [];
  for (const m of parsed.mechanisms) {
    // Anything but a plain pass changes what the mechanism means, so say so.
    const q = m.qualifier === "+" ? "" : ` Result: ${QUALIFIER_WORD[m.qualifier]}.`;
    switch (m.type) {
      case "all":
        lines.push(
          m.qualifier === "-"
            ? "Any other sender fails (-all)."
            : m.qualifier === "~"
              ? "Any other sender gets a softfail: usually accepted, but marked as suspicious (~all)."
              : m.qualifier === "+"
                ? "Any other sender passes too (+all), so this record doesn't restrict anyone."
                : "Any other sender is neutral (?all), which is treated the same as having no SPF result.",
        );
        break;
      case "include":
        lines.push(`Includes the SPF record of ${m.value} (its lookups count toward yours).${q}`);
        break;
      case "ip4":
        lines.push(`Matches the IPv4 address or range ${m.value}.${q}`);
        break;
      case "ip6":
        lines.push(`Matches the IPv6 address or range ${m.value}.${q}`);
        break;
      case "a":
        lines.push(`Matches the A and AAAA records of ${hostArg(m.value)}.${q}`);
        break;
      case "mx":
        lines.push(`Matches the mail servers (MX) of ${hostArg(m.value)}.${q}`);
        break;
      case "ptr":
        lines.push(`Matches senders whose reverse DNS is under ${hostArg(m.value)}. RFC 7208 says not to use ptr.${q}`);
        break;
      case "exists":
      case "exist":
        lines.push(`Matches if ${m.value} has an A record.${q}`);
        break;
    }
  }
  if (parsed.all === null && !parsed.modifiers.redirect) {
    lines.push('There is no "all" at the end, so any other sender is neutral.');
  }
  for (const [key, value] of Object.entries(parsed.modifiers)) {
    if (key === "exp") lines.push(`The explanation for a fail is published at ${value}.`);
    else if (key === "redirect") {
      lines.push(
        parsed.all === null
          ? `Any other sender is checked against the SPF record of ${value}, which decides the result.`
          : `redirect=${value} is ignored, because the record has an "all".`,
      );
    }
  }
  for (const token of parsed.unknownTokens) {
    lines.push(`Unrecognized token: ${token}`);
  }
  return lines;
}
