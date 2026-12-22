"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Badge, Button, ErrorBanner, Field, Panel } from "@/components/ui";
import {
  failureReason,
  isValidDomain,
  joinTxtStrings,
  lookupDoh,
  lookupOutcome,
  normalizeDomainInput,
  type DohAnswer,
  type DohResult,
  type DohType,
} from "@/lib/doh";
import { useCarriedText } from "@/lib/carry";
import { crtShUrl, newestCerts, parseCrtSh, type CtParse } from "@/lib/ct";
import { countSpfLookups, explainSpf, parseSpf } from "@/lib/spf";
import { explainDmarc, parseDmarc } from "@/lib/dmarc";
import { explainDkim, parseDkimRecord } from "@/lib/dkim-records";

const RECORD_TYPES: DohType[] = ["A", "AAAA", "NS", "MX", "TXT", "SOA", "CAA"];

/** DKIM selectors are one or more DNS labels (RFC 6376 §3.1). */
const SELECTOR_RE = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;

type ResolverId = "cloudflare" | "google";
const RESOLVERS: { id: ResolverId; label: string }[] = [
  { id: "cloudflare", label: "Cloudflare" },
  { id: "google", label: "Google" },
];

interface LookupState {
  domain: string;
  resolver: ResolverId;
  records: Record<DohType, DohResult>;
  /** TXT for `_dmarc.<domain>` (where DMARC lives), separate from the apex TXT. */
  dmarc: DohResult;
  secondary?: { resolver: ResolverId; records: Record<DohType, DohResult> };
}

interface CertState {
  domain: string;
  parse: CtParse;
}

/** Diff two answer sets for the resolver-comparison view. */
function diffAnswers(a: DohAnswer[], b: DohAnswer[]) {
  // Resolvers may quote or split the same TXT record differently.
  const key = (x: DohAnswer) => `${x.name}|${x.type}|${x.type === "TXT" ? joinTxtStrings(x.data) : x.data}`;
  const setA = new Set(a.map(key));
  const setB = new Set(b.map(key));
  const added = b.filter((x) => !setA.has(key(x))); // in the other resolver, not primary
  const removed = a.filter((x) => !setB.has(key(x))); // in primary, not the other
  return { added, removed, match: added.length === 0 && removed.length === 0 };
}

function resolverLabel(id: ResolverId): string {
  return RESOLVERS.find((r) => r.id === id)?.label ?? id;
}

export function DnsTool() {
  // Text from the home page only fills in the name. The lookup waits for a click.
  const [domain, setDomain] = useState(useCarriedText("dns", "domain") ?? "");
  const [resolver, setResolver] = useState<ResolverId>("cloudflare");
  const [compare, setCompare] = useState(false);
  const [lookup, setLookup] = useState<LookupState | null>(null);
  const [looking, setLooking] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [certs, setCerts] = useState<CertState | null>(null);
  const [checkingCerts, setCheckingCerts] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  const [dkimSelector, setDkimSelector] = useState("");
  const [dkim, setDkim] = useState<{ selector: string; record: string | null; error: string | null } | null>(null);
  const [checkingDkim, setCheckingDkim] = useState(false);

  const trimmed = normalizeDomainInput(domain);

  // Every new lookup gets a number. A reply that belongs to an older one is
  // dropped, so results for one domain never show up under another.
  const lookupRun = useRef(0);

  async function handleLookup() {
    if (!isValidDomain(trimmed)) {
      setLookupError("Enter a valid domain to look up (e.g. example.com).");
      return;
    }
    const run = ++lookupRun.current;
    setLookupError(null);
    setLookup(null);
    setCerts(null);
    setCertError(null);
    setCheckingCerts(false);
    setDkim(null);
    setCheckingDkim(false);
    setLooking(true);
    try {
      const other: ResolverId = resolver === "cloudflare" ? "google" : "cloudflare";
      const [recordResults, dmarcResult, secResults] = await Promise.all([
        Promise.all(RECORD_TYPES.map((t) => lookupDoh(resolver, trimmed, t))),
        lookupDoh(resolver, `_dmarc.${trimmed}`, "TXT"),
        compare ? Promise.all(RECORD_TYPES.map((t) => lookupDoh(other, trimmed, t))) : Promise.resolve(null),
      ]);
      const records = {} as Record<DohType, DohResult>;
      RECORD_TYPES.forEach((t, i) => {
        records[t] = recordResults[i];
      });
      let secondary;
      if (secResults) {
        const secRecords = {} as Record<DohType, DohResult>;
        RECORD_TYPES.forEach((t, i) => {
          secRecords[t] = secResults[i];
        });
        secondary = { resolver: other, records: secRecords };
      }
      if (run !== lookupRun.current) return;
      setLookup({ domain: trimmed, resolver, records, dmarc: dmarcResult, secondary });
    } finally {
      if (run === lookupRun.current) setLooking(false);
    }
  }

  async function handleCerts() {
    if (!lookup) return;
    const d = lookup.domain;
    const run = lookupRun.current;
    setCertError(null);
    setCerts(null);
    setCheckingCerts(true);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 30_000);
    try {
      const res = await fetch(crtShUrl(d), { headers: { accept: "application/json" }, signal: ac.signal });
      if (!res.ok) throw new Error(`crt.sh returned HTTP ${res.status}`);
      const parse = parseCrtSh(await res.json(), d);
      if (run !== lookupRun.current) return;
      if (parse.error) {
        setCertError(parse.error);
        return;
      }
      setCerts({ domain: d, parse });
    } catch (e) {
      if (run !== lookupRun.current) return;
      setCertError(
        ac.signal.aborted
          ? "crt.sh didn’t answer within 30 seconds. It’s often overloaded, so try again later."
          : e instanceof Error && e.message.startsWith("crt.sh")
            ? e.message
            : "crt.sh couldn’t be reached, or sent something that isn’t certificate data.",
      );
    } finally {
      clearTimeout(timer);
      if (run === lookupRun.current) setCheckingCerts(false);
    }
  }

  async function handleDkim() {
    if (!lookup) return;
    const selector = dkimSelector.trim();
    if (!SELECTOR_RE.test(selector)) {
      setDkim({ selector, record: null, error: "Enter a selector: letters, digits, '-', '_' or '.'." });
      return;
    }
    const run = lookupRun.current;
    setCheckingDkim(true);
    try {
      const name = `${selector}._domainkey.${lookup.domain}`;
      const res = await lookupDoh(lookup.resolver, name, "TXT");
      if (run !== lookupRun.current) return;
      if (lookupOutcome(res) === "failed") {
        setDkim({ selector, record: null, error: `Couldn’t check: ${failureReason(res)}.` });
        return;
      }
      // DKIM names are often CNAMEs to a provider; only TXT answers hold the key.
      const texts = res.answers.filter((a) => a.type === "TXT").map((a) => joinTxtStrings(a.data));
      // v= is optional in DKIM records (RFC 6376 §3.6.1), so also accept a bare p= record.
      const record = texts.find((t) => /^\s*v=DKIM1\b/i.test(t) || /(^|;)\s*p=/.test(t)) ?? null;
      setDkim({ selector, record, error: null });
    } finally {
      if (run === lookupRun.current) setCheckingDkim(false);
    }
  }

  const email = useMemo(() => {
    if (!lookup) return null;
    // TXT answers arrive as quoted character-strings; join them before matching.
    const apexTxt = lookup.records.TXT.answers.map((a) => joinTxtStrings(a.data));
    const spfTexts = apexTxt.filter((t) => /^v=spf1(\s|$)/i.test(t.trim()));
    const dmarcTexts = lookup.dmarc.answers
      .map((a) => joinTxtStrings(a.data))
      .filter((t) => /^v\s*=\s*DMARC1\b/i.test(t.trim()));
    const spfText = spfTexts[0];
    const dmarcText = dmarcTexts[0];
    return {
      spfFailure: lookupOutcome(lookup.records.TXT) === "failed" ? failureReason(lookup.records.TXT) : null,
      spfCount: spfTexts.length,
      dmarcFailure: lookupOutcome(lookup.dmarc) === "failed" ? failureReason(lookup.dmarc) : null,
      dmarcCount: dmarcTexts.length,
      spf: spfText ? parseSpf(spfText) : null,
      spfLookups: spfText ? countSpfLookups(spfText) : null,
      spfExplain: spfText ? explainSpf(spfText) : null,
      dmarc: dmarcText ? parseDmarc(dmarcText) : null,
      dmarcExplain: dmarcText ? explainDmarc(dmarcText) : null,
    };
  }, [lookup]);

  return (
    <div className="space-y-4">
      {/* ------------------------------- Controls ------------------------------- */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-56 flex-1 overflow-hidden rounded-md border border-border bg-surface focus-within:border-accent/40">
          <input
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleLookup()}
            placeholder="example.com"
            spellCheck={false}
            autoComplete="off"
            aria-label="Domain to look up"
            className="block h-9 w-full bg-transparent px-3 font-mono text-sm text-foreground outline-none placeholder:font-sans placeholder:text-faint"
          />
        </div>
        <label className="flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-3 text-[13px] text-muted">
          <span className="whitespace-nowrap">Resolver</span>
          <select
            value={resolver}
            onChange={(e) => setResolver(e.target.value as ResolverId)}
            aria-label="DNS-over-HTTPS resolver"
            className="bg-transparent text-foreground outline-none"
          >
            {RESOLVERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <Button variant="primary" onClick={handleLookup} disabled={looking}>
          {looking ? "Looking up…" : "Look up"}
        </Button>
      </div>

      <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] text-muted">
        <input
          type="checkbox"
          checked={compare}
          onChange={(e) => setCompare(e.target.checked)}
          className="h-3.5 w-3.5 accent-accent"
        />
        Compare with the other resolver
      </label>

      {lookupError && <ErrorBanner>{lookupError}</ErrorBanner>}

      {looking && !lookup && <p className="text-[13px] text-faint">Looking up…</p>}

      {lookup && (
        <RecordsPanel lookup={lookup} />
      )}

      {lookup && email && (
        <EmailAuthPanel
          email={email}
          lookup={lookup}
          dkimSelector={dkimSelector}
          setDkimSelector={setDkimSelector}
          dkim={dkim}
          checkingDkim={checkingDkim}
          onDkim={handleDkim}
        />
      )}

      {lookup?.secondary && (
        <ResolversPanel lookup={lookup} />
      )}

      {lookup && (
        <CertificatesPanel
          domain={lookup.domain}
          certs={certs}
          checking={checkingCerts}
          error={certError}
          onCheck={handleCerts}
        />
      )}

      <PrivacyNote />
    </div>
  );
}

/* ------------------------------ Records panel ------------------------------ */

function RecordsPanel({ lookup }: { lookup: LookupState }) {
  return (
    <Panel
      title={`${lookup.domain}, from ${resolverLabel(lookup.resolver)}`}
    >
      <div className="space-y-0.5">
        {RECORD_TYPES.map((t) => (
          <RecordRow key={t} type={t} result={lookup.records[t]} />
        ))}
      </div>
    </Panel>
  );
}

function RecordRow({ type, result }: { type: DohType; result: DohResult }) {
  const answers = result.answers;
  const outcome = lookupOutcome(result);
  return (
    <div className="border-b border-border-subtle py-2 last:border-0">
      <div className="mb-1 flex items-center gap-2">
        <Badge tone="accent" className="font-mono">
          {type}
        </Badge>
        {outcome === "failed" && (
          <span className="text-[13px] text-danger">Lookup failed: {failureReason(result)}.</span>
        )}
        {outcome === "empty" && (
          <span className="text-[13px] text-faint">
            {result.status === "NXDOMAIN" ? "This name doesn’t exist (NXDOMAIN)." : "None."}
          </span>
        )}
      </div>
      <div className="space-y-1">
        {answers.map((a, i) => (
          <div key={i} className="flex gap-3 font-mono text-[13px] leading-relaxed">
            <span className="w-40 shrink-0 break-all text-faint">{a.name}</span>
            <span className="min-w-0 break-all text-foreground/90">{a.data}</span>
            <span className="ml-auto shrink-0 text-faint">{a.ttl}s</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------- Email auth panel ------------------------------ */

type DkimState = { selector: string; record: string | null; error: string | null } | null;

function EmailAuthPanel({
  email,
  lookup,
  dkimSelector,
  setDkimSelector,
  dkim,
  checkingDkim,
  onDkim,
}: {
  email: EmailShape;
  lookup: LookupState;
  dkimSelector: string;
  setDkimSelector: (value: string) => void;
  dkim: DkimState;
  checkingDkim: boolean;
  onDkim: () => void;
}) {
  const dkimParsed = dkim?.record ? parseDkimRecord(dkim.record) : null;
  return (
    <Panel title="Email authentication">
      <div className="space-y-4">
        {/* SPF */}
        <div>
          <SubHeading label="SPF" present={!!email.spf} failed={email.spfFailure !== null} />
          {email.spfCount > 1 && (
            <p className="text-[13px] text-danger">
              This domain has {email.spfCount} SPF records. Receivers treat that as an error and ignore all of
              them. The first one is explained here.
            </p>
          )}
          {email.spf && email.spfExplain && email.spfLookups ? (
            <div className="space-y-1">
              <ul className="space-y-0.5 text-[13px] leading-relaxed text-foreground/90">
                {email.spfExplain.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              <Field label="DNS lookups" mono={false}>
                {email.spfLookups.staticLookups} of 10
                {email.spfLookups.wouldExceed && (
                  <span className="ml-1 text-danger">(over the limit)</span>
                )}
              </Field>
              {email.spf.unknownTokens.length > 0 && (
                <p className="text-[13px] text-warning">
                  Unrecognized: {email.spf.unknownTokens.join(", ")}
                </p>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-faint">
              {email.spfFailure !== null
                ? `The TXT lookup failed (${email.spfFailure}), so there may still be an SPF record.`
                : `No SPF record in the TXT records of ${lookup.domain}.`}
            </p>
          )}
        </div>

        {/* DMARC */}
        <div>
          <SubHeading label="DMARC" present={!!email.dmarc} failed={email.dmarcFailure !== null} />
          {email.dmarcCount > 1 && (
            <p className="text-[13px] text-danger">
              There are {email.dmarcCount} DMARC records here. Receivers ignore all of them. The first one is
              explained here.
            </p>
          )}
          {email.dmarc && email.dmarcExplain ? (
            <div className="space-y-1">
              <ul className="space-y-0.5 text-[13px] leading-relaxed text-foreground/90">
                {email.dmarcExplain.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              {email.dmarc.unknownTags.length > 0 && (
                <p className="text-[13px] text-warning">Unrecognized tags: {email.dmarc.unknownTags.join(", ")}</p>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-faint">
              {email.dmarcFailure !== null ? (
                `The DMARC lookup failed (${email.dmarcFailure}), so there may still be a record.`
              ) : (
                <>
                  No DMARC record at <span className="font-mono">_dmarc.{lookup.domain}</span>. If this is a
                  subdomain, the parent domain’s record applies.
                </>
              )}
            </p>
          )}
        </div>

        {/* DKIM */}
        <div>
          {dkim ? (
            <SubHeading label="DKIM" present={!!dkim.record} failed={dkim.error !== null} />
          ) : (
            <h3 className="mb-1.5 text-[13px] font-medium text-foreground">DKIM</h3>
          )}
          <p className="text-[13px] leading-relaxed text-muted">
            DKIM keys live at{" "}
            <span className="font-mono text-foreground/90">&lt;selector&gt;._domainkey.{lookup.domain}</span>.
            Find the selector (the s= tag) in a message&rsquo;s DKIM-Signature header with the{" "}
            <Link
              href="/email/headers/"
              className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
            >
              email header analyzer
            </Link>
            .
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center rounded-md border border-border bg-surface px-3 transition-colors focus-within:border-accent/40">
              <input
                type="text"
                value={dkimSelector}
                onChange={(e) => setDkimSelector(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && onDkim()}
                placeholder="selector, e.g. google"
                spellCheck={false}
                autoComplete="off"
                aria-label="DKIM selector"
                className="block h-8 w-full min-w-0 bg-transparent font-mono text-[13px] text-foreground outline-none placeholder:font-sans placeholder:text-faint"
              />
            </div>
            <Button size="sm" onClick={onDkim} disabled={checkingDkim}>
              {checkingDkim ? "Checking…" : "Check"}
            </Button>
          </div>
          {dkim && dkim.error && <ErrorBanner className="mt-2">{dkim.error}</ErrorBanner>}
          {dkim && !dkim.error && dkim.record ? (
            <div className="mt-2 space-y-1">
              <ul className="space-y-0.5 text-[13px] leading-relaxed text-foreground/90">
                {explainDkim(dkim.record).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              {dkimParsed && dkimParsed.unknownTags.length > 0 && (
                <p className="text-[13px] text-warning">Unrecognized tags: {dkimParsed.unknownTags.join(", ")}</p>
              )}
            </div>
          ) : (
            dkim && !dkim.error && (
              <p className="mt-2 text-[13px] text-faint">
                No DKIM record at{" "}
                <span className="font-mono">
                  {dkim.selector}._domainkey.{lookup.domain}
                </span>
                .
              </p>
            )
          )}
        </div>
      </div>
    </Panel>
  );
}

// The derived email-authentication shape computed by the useMemo in DnsTool.
type EmailShape = {
  spfFailure: string | null;
  spfCount: number;
  dmarcFailure: string | null;
  dmarcCount: number;
  spf: ReturnType<typeof parseSpf> | null;
  spfLookups: ReturnType<typeof countSpfLookups> | null;
  spfExplain: string[] | null;
  dmarc: ReturnType<typeof parseDmarc> | null;
  dmarcExplain: string[] | null;
};

function SubHeading({ label, present, failed }: { label: string; present: boolean; failed: boolean }) {
  return (
    <div className="mb-1.5 flex items-center gap-2">
      <h3 className="text-[13px] font-medium text-foreground">{label}</h3>
      <Badge tone={present ? "success" : failed ? "danger" : "neutral"}>
        {present ? "found" : failed ? "lookup failed" : "not found"}
      </Badge>
    </div>
  );
}

/* ---------------------------- Resolvers panel ------------------------------ */

function ResolversPanel({ lookup }: { lookup: LookupState }) {
  if (!lookup.secondary) return null;
  const primary = lookup.resolver;
  const other = lookup.secondary.resolver;
  return (
    <Panel title={`${resolverLabel(primary)} compared with ${resolverLabel(other)}`}>
      <div className="space-y-0.5">
        {RECORD_TYPES.map((t) => {
          const a = lookup.records[t];
          const b = lookup.secondary!.records[t];
          const failed = [
            lookupOutcome(a) === "failed" ? resolverLabel(primary) : null,
            lookupOutcome(b) === "failed" ? resolverLabel(other) : null,
          ].filter(Boolean);
          const diff = diffAnswers(a.answers, b.answers);
          return (
            <div key={t} className="border-b border-border-subtle py-2 last:border-0">
              <div className="mb-1 flex items-center gap-2">
                <Badge tone="accent" className="font-mono">
                  {t}
                </Badge>
                {failed.length > 0 ? (
                  <span className="text-[13px] text-danger">
                    Can’t compare: the lookup through {failed.join(" and ")} failed.
                  </span>
                ) : diff.match ? (
                  <span className="text-[13px] text-success">identical</span>
                ) : (
                  <span className="text-[13px] text-warning">
                    {diff.added.length > 0 && `+${diff.added.length}`}
                    {diff.added.length > 0 && diff.removed.length > 0 && " "}
                    {diff.removed.length > 0 && `−${diff.removed.length}`}
                  </span>
                )}
              </div>
              {failed.length === 0 && !diff.match && (
                <div className="space-y-1 font-mono text-[13px]">
                  {diff.added.map((x, i) => (
                    <div key={`a${i}`} className="flex gap-2 text-success">
                      <span className="shrink-0">+</span>
                      <span className="min-w-0 break-all">{x.data}</span>
                    </div>
                  ))}
                  {diff.removed.map((x, i) => (
                    <div key={`r${i}`} className="flex gap-2 text-danger">
                      <span className="shrink-0">−</span>
                      <span className="min-w-0 break-all">{x.data}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* --------------------------- Certificates panel ---------------------------- */

/** Dates only: crt.sh doesn't say here whether a certificate was revoked. */
function certState(notAfter: string): { label: string; tone: "danger" | "success" | "neutral" } {
  const t = new Date(notAfter.replace(" ", "T") + "Z").getTime();
  if (Number.isNaN(t)) return { label: "unknown", tone: "neutral" };
  return t < Date.now() ? { label: "expired", tone: "danger" } : { label: "not expired", tone: "success" };
}

function CertificatesPanel({
  domain,
  certs,
  checking,
  error,
  onCheck,
}: {
  domain: string;
  certs: CertState | null;
  checking: boolean;
  error: string | null;
  onCheck: () => void;
}) {
  return (
    <Panel
      title="Certificates"
      actions={
        <Button size="sm" onClick={onCheck} disabled={checking}>
          {checking ? "Checking…" : "Check certificates"}
        </Button>
      }
    >
      <p className="mb-2 text-[13px] text-muted">
        Searches crt.sh, a public log of issued certificates, for {domain}.
      </p>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {certs && (
        <div className="space-y-3">
          {certs.parse.certs.length === 0 ? (
            <p className="text-[13px] text-faint">No certificates found for {certs.domain}.</p>
          ) : (
            <>
              {certs.parse.certs.length > 200 && (
                <p className="text-[13px] text-faint">
                  Showing the 200 newest of {certs.parse.certs.length} certificates.
                </p>
              )}
              <div className="overflow-x-auto rounded-md border border-border-subtle">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-[13px] text-muted">
                      <th className="px-3 py-2 font-medium">Common name</th>
                      <th className="px-3 py-2 font-medium">Issuer</th>
                      <th className="px-3 py-2 font-medium">Valid until</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newestCerts(certs.parse.certs, 200).map((c, i) => {
                      const st = certState(c.notAfter);
                      return (
                        <tr key={i} className="border-b border-border-subtle last:border-0">
                          <td className="break-all px-3 py-2 font-mono text-foreground/90">{c.commonName}</td>
                          <td className="break-all px-3 py-2 text-muted">{c.issuer}</td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-muted">{c.notAfter}</td>
                          <td className="px-3 py-2">
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {certs.parse.subdomains.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[13px] text-muted">
                    Subdomains in these certificates
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {certs.parse.subdomains.map((s) => (
                      <Badge key={s} tone="info" className="font-mono">
                        {s}.{certs.domain}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------ Privacy note ------------------------------- */

function PrivacyNote() {
  return (
    <p className="max-w-2xl text-[13px] leading-relaxed text-muted">
      Your browser sends the domain straight to the resolver you pick, Cloudflare or Google, when you click
      Look up. The DKIM check uses the same resolver. Certificates come from crt.sh, and only when you ask
      for them.
    </p>
  );
}
