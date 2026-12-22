import { BookOpen, Dices, Fingerprint, Globe, KeyRound, Mail, Server, type LucideIcon } from "lucide-react";

/**
 * Canonical registry of tool *sections*: the path-grouped areas of the site
 * that sit alongside the home-page tools (lib/tools.ts).
 *
 * Home tools are the paste-and-transform family; sections hold everything
 * else: live lookups (DNS), email auth, generators, and reference material.
 * The ToolsMenu (hamburger) and sitemap derive from this registry.
 *
 * Entries are added only when the section's first tool is live, so the menu
 * and sitemap never point at routes that don't exist yet.
 */
export interface SectionTool {
  /** Last path segment, e.g. "headers" in "email/headers". */
  slug: string;
  name: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
  /** Full route relative to the site root, no leading/trailing slash, e.g. "email/headers". */
  path: string;
  /** True when the tool sends requests from the browser to outside services (only on a user action). */
  network?: boolean;
}

export interface Section {
  /** Route prefix, e.g. "email" for /email/. */
  slug: string;
  name: string;
  description: string;
  icon: LucideIcon;
  /** True when the section has its own landing page at `/${slug}/` (distinct from its tool routes). */
  landing: boolean;
  tools: SectionTool[];
}

export const SECTIONS: Section[] = [
  {
    slug: "dns",
    name: "DNS",
    description: "Domain and DNS inspection.",
    icon: Globe,
    // The /dns/ page is both the section and its (only) tool; no landing.
    landing: false,
    tools: [
      {
        slug: "dns",
        name: "Domain Inspector",
        description: "Look up a domain's DNS records, SPF, DKIM and DMARC, and certificates.",
        icon: Globe,
        keywords: [
          "dns",
          "domain",
          "dns lookup",
          "dns-over-https",
          "spf",
          "dmarc",
          "dkim",
          "certificate",
          "crt.sh",
          "dig",
          "nslookup",
        ],
        path: "dns",
        network: true,
      },
    ],
  },
  {
    slug: "email",
    name: "Email",
    description: "Email authentication (SPF, DKIM, DMARC) tools.",
    icon: Mail,
    // /email/ is a real landing page linking to the section's tools.
    landing: true,
    tools: [
      {
        slug: "headers",
        name: "Email Header Analyzer",
        description:
          "See a message's SPF, DKIM and DMARC results and the servers it went through.",
        icon: Mail,
        keywords: [
          "email",
          "email headers",
          "header analyzer",
          "spf",
          "dkim",
          "dmarc",
          "authentication-results",
          "received",
          "bounce",
          "phishing",
        ],
        path: "email/headers",
      },
      {
        slug: "dkim",
        name: "DKIM Key Generator",
        description:
          "Make a DKIM key pair: a TXT record for DNS and a private key for your mail server.",
        icon: KeyRound,
        keywords: ["dkim", "dkim key", "keypair", "rsa", "domainkey", "signing key", "txt record"],
        path: "email/dkim",
      },
    ],
  },
  {
    slug: "generate",
    name: "Generate",
    description: "Identifier and secret generators.",
    icon: Dices,
    // /generate/ is a real landing page linking to the section's tools.
    landing: true,
    tools: [
      {
        slug: "uuid",
        name: "UUIDs and ULIDs",
        description: "Up to 100 random IDs at a time.",
        icon: Fingerprint,
        keywords: ["uuid", "ulid", "guid", "id", "identifier"],
        path: "generate/uuid",
      },
      {
        slug: "password",
        name: "Passwords and Tokens",
        description:
          "Random passwords, passphrases and API tokens, and a strength check for your own.",
        icon: KeyRound,
        keywords: [
          "password",
          "passphrase",
          "token",
          "secret",
          "entropy",
          "api key",
          "generate",
          "random",
        ],
        path: "generate/password",
      },
    ],
  },
  {
    slug: "reference",
    name: "Reference",
    description: "Browse-only reference tables.",
    icon: BookOpen,
    // /reference/ is a real landing page linking to the section's tools.
    landing: true,
    tools: [
      {
        slug: "status",
        name: "HTTP Status Codes",
        description: "Every status code IANA has assigned, and what each one means.",
        icon: Server,
        keywords: ["http", "status", "status code", "404", "500", "rest", "api", "rfc"],
        path: "reference/status",
      },
    ],
  },
];
