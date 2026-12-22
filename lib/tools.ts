import {
  Braces,
  CalendarClock,
  Clock,
  FileDiff,
  Hash,
  KeyRound,
  Link2,
  Regex,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { SECTIONS } from "./sections";

export interface Tool {
  /** Route without leading slash, e.g. "jwt". Links use `/${slug}/`. */
  slug: string;
  name: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
}

export const TOOLS: Tool[] = [
  {
    slug: "jwt",
    name: "JWT Inspector",
    description: "Read a token's header and claims, and see when it expires.",
    icon: KeyRound,
    keywords: ["jwt", "token", "json web token", "auth", "exp"],
  },
  {
    slug: "json",
    name: "JSON Formatter",
    description: "Format or minify JSON, find syntax errors, or convert to YAML or NDJSON.",
    icon: Braces,
    keywords: ["json", "yaml", "ndjson", "jsonl", "format", "minify", "pretty", "parse"],
  },
  {
    slug: "diff",
    name: "Text Diff",
    description: "Compare two texts line by line, or as JSON.",
    icon: FileDiff,
    keywords: ["diff", "compare", "compare text", "patch"],
  },
  {
    slug: "regex",
    name: "Regex Tester",
    description: "Try a JavaScript pattern and see its matches and groups.",
    icon: Regex,
    keywords: ["regex", "regexp", "pattern", "match", "capture"],
  },
  {
    slug: "hash",
    name: "Hashes and Codecs",
    description: "SHA hashes and HMAC, plus Base64, Base32 and hex both ways.",
    icon: Hash,
    keywords: ["hash", "sha", "sha256", "digest", "hmac", "signature", "base64", "base32", "hex", "codec", "encode", "decode"],
  },
  {
    slug: "epoch",
    name: "Epoch Converter",
    description: "Turn Unix timestamps into dates, and dates into timestamps.",
    icon: Clock,
    keywords: ["epoch", "unix", "timestamp", "time", "date", "utc"],
  },
  {
    slug: "cron",
    name: "Cron Explainer",
    description: "See what a cron expression means and when it runs next.",
    icon: CalendarClock,
    keywords: ["cron", "schedule", "crontab", "job"],
  },
  {
    slug: "url",
    name: "URL Inspector",
    description: "Split a URL into its parts, or percent-encode and decode text.",
    icon: Link2,
    keywords: ["url", "uri", "link", "encode", "decode", "percent", "query", "query string"],
  },
  {
    slug: "csv",
    name: "CSV and JSON",
    description: "Convert CSV to JSON, or JSON to CSV.",
    icon: Table2,
    keywords: ["csv", "json", "convert", "comma", "delimited", "table", "import"],
  },
];

/**
 * Every tool on the site in one flat list: the home tools, then the section
 * tools in registry order. The home page, the ⌘K palette and the 404 page
 * derive from this so they can't miss a tool.
 */
export interface SiteTool {
  name: string;
  description: string;
  icon: LucideIcon;
  /** Route relative to the site root, no leading/trailing slash: "jwt", "email/headers". */
  path: string;
  keywords: string[];
  /** True when the tool sends requests from the browser to outside services (only on a user action). */
  network?: boolean;
}

export const SITE_TOOLS: SiteTool[] = [
  ...TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    icon: t.icon,
    path: t.slug,
    keywords: t.keywords,
  })),
  ...SECTIONS.flatMap((section) =>
    section.tools.map((t) => ({
      name: t.name,
      description: t.description,
      icon: t.icon,
      path: t.path,
      keywords: t.keywords,
      network: t.network,
    })),
  ),
];
