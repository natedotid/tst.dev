"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import cronstrue from "cronstrue";
import { stringify } from "yaml";
import { detect, type Detection } from "@/lib/detectors";
import { carryText, dropCarried } from "@/lib/carry";
import { passwordHint } from "@/lib/entropy";
import { cronstrueOptions, nextRuns, parseCron, toCronstrueExpression } from "@/lib/cron";
import { stringifyExact } from "@/lib/json-text";
import { cn, formatLocal, formatUtc, relativeTime } from "@/lib/utils";
import { Badge, CodePreview, CopyButton, NetworkBadge, RememberToggle } from "@/components/ui";
import { useRememberedField } from "@/lib/remember";

/** Ticking clock (1s) for relative-time displays; paused while `active` is false. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    // Refresh right away (as a callback, not a synchronous effect update),
    // then keep ticking once per second.
    const tick = () => setNow(Date.now());
    const immediate = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(immediate);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

function truncateLines(text: string, maxLines: number): string {
  const lines = text.split("\n");
  if (lines.length <= maxLines) return text;
  return `${lines.slice(0, maxLines).join("\n")}\n… (+${lines.length - maxLines} more lines)`;
}

/** Link to the tool that matches the pasted text, which opens with that text in `field`. */
function OpenTool({
  route,
  field,
  text,
  toolName,
  query = "",
  network = false,
}: {
  route: string;
  field: string;
  text: string;
  toolName: string;
  query?: string;
  network?: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <Link
        href={`/${route}/${query}`}
        // Not called when the link opens in a new tab: that tab couldn't take the text.
        onNavigate={() => carryText(route, field, text.trim())}
        className="text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
      >
        Open the {toolName}
      </Link>
      {network && <NetworkBadge />}
    </p>
  );
}

function JwtPreview({ d, now }: { d: Extract<Detection, { kind: "jwt" }>; now: number }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">JWT</Badge>
        {d.exp !== null &&
          (d.expired ? (
            <Badge tone="danger">Expired {relativeTime(new Date(d.exp * 1000), now)}</Badge>
          ) : (
            <Badge tone="success">Expires {relativeTime(new Date(d.exp * 1000), now)}</Badge>
          ))}
        {d.nbf !== null && d.nbf * 1000 > now && (
          <Badge tone="warning">Not valid yet, starts {relativeTime(new Date(d.nbf * 1000), now)}</Badge>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <CodePreview text={d.header ? truncateLines(stringifyExact(d.header, 2), 14) : `⚠ ${d.headerError}`} />
        <CodePreview text={d.payload ? truncateLines(stringifyExact(d.payload, 2), 14) : `⚠ ${d.payloadError}`} />
      </div>
    </div>
  );
}

function JsonPreview({ d }: { d: Extract<Detection, { kind: "json" }> }) {
  const asYaml = useMemo(() => {
    try {
      return stringify(d.data);
    } catch {
      return null;
    }
  }, [d.data]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Badge tone="accent">JSON</Badge>
        <span className="text-[13px] text-faint">
          {d.formatted.split("\n").length} lines, {d.minified.length.toLocaleString()} characters minified
        </span>
      </div>
      <CodePreview text={truncateLines(d.formatted, 24)} />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={d.minified} label="Copy minified" variant="secondary" />
        {asYaml && <CopyButton text={asYaml} label="Copy as YAML" variant="secondary" />}
      </div>
    </div>
  );
}

function EpochPreview({ d, now }: { d: Extract<Detection, { kind: "epoch" }>; now: number }) {
  return (
    <div className="space-y-3">
      <Badge tone="accent">Timestamp in {d.unit}</Badge>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-md border border-border bg-elevated/50 px-3 py-2">
          <div className="text-[13px] text-muted">UTC</div>
          <div className="mt-1 font-mono text-[13px] text-foreground">{formatUtc(d.date)}</div>
        </div>
        <div className="rounded-md border border-border bg-elevated/50 px-3 py-2">
          <div className="text-[13px] text-muted">Local</div>
          <div className="mt-1 font-mono text-[13px] text-foreground">{formatLocal(d.date)}</div>
        </div>
        <div className="rounded-md border border-border bg-elevated/50 px-3 py-2">
          <div className="text-[13px] text-muted">Relative</div>
          <div className="mt-1 text-[13px] text-foreground">{relativeTime(d.date, now)}</div>
        </div>
      </div>
    </div>
  );
}

function CronPreview({ d }: { d: Extract<Detection, { kind: "cron" }> }) {
  const sentence = useMemo(() => {
    const parsed = parseCron(d.expression);
    try {
      const format = (parsed.ok ? parsed.fields.sixFieldFormat : parsed.sixFieldFormat) ?? null;
      return cronstrue.toString(toCronstrueExpression(d.expression, format), cronstrueOptions(format));
    } catch {
      return null;
    }
  }, [d.expression]);
  const runs = useMemo(() => nextRuns(d.expression, new Date(), 5), [d.expression]);

  return (
    <div className="space-y-3">
      <Badge tone="accent">Cron</Badge>
      {sentence ? (
        <p className="text-[15px]">{sentence}</p>
      ) : (
        <p className="text-[13px] text-muted">This looks like cron, but there’s no description for it.</p>
      )}
      {runs.length > 0 && (
        <div className="space-y-1 font-mono text-[13px] text-muted">
          <div className="text-[13px] text-muted">Next 5 runs</div>
          {runs.map((r, i) => (
            <div key={i} className="flex gap-3">
              <span className="text-faint">{i + 1}.</span>
              <span>{formatLocal(r)}</span>
              <span className="text-faint">{formatUtc(r)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function UrlPreview({ d }: { d: Extract<Detection, { kind: "url" }> }) {
  return (
    <div className="space-y-3">
      <Badge tone="accent">URL</Badge>
      <div className="grid gap-2 font-mono text-[13px] sm:grid-cols-2">
        <div className="rounded-md border border-border bg-elevated/50 px-3 py-2">
          <span className="text-faint">host </span>
          <span className="text-foreground">{d.parsed.host}</span>
        </div>
        <div className="rounded-md border border-border bg-elevated/50 px-3 py-2">
          <span className="text-faint">path </span>
          <span className="text-foreground">{d.parsed.pathname}</span>
        </div>
      </div>
      {d.parsed.search && (
        <CodePreview text={d.parsed.searchParams.toString()} />
      )}
    </div>
  );
}

function Base64Preview({ d }: { d: Extract<Detection, { kind: "base64" }> }) {
  return (
    <div className="space-y-3">
      <Badge tone="accent">Base64</Badge>
      <CodePreview text={truncateLines(d.decoded, 12)} />
    </div>
  );
}

function HeadersPreview({ d }: { d: Extract<Detection, { kind: "headers" }> }) {
  const shown = d.pairs.slice(0, 6);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">Email headers</Badge>
        <span className="text-[13px] text-faint">
          {d.pairs.length} header{d.pairs.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="space-y-1 font-mono text-[13px]">
        {shown.map((p, i) => (
          <div key={i} className="break-all">
            <span className="text-foreground">{p.name}</span>
            <span className="text-faint">: </span>
            <span className="text-muted">{p.value.length > 80 ? p.value.slice(0, 80) + "…" : p.value}</span>
          </div>
        ))}
        {d.pairs.length > shown.length && <div className="text-faint">… (+{d.pairs.length - shown.length} more)</div>}
      </div>
    </div>
  );
}

function JsonlPreview({ d }: { d: Extract<Detection, { kind: "jsonl" }> }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">NDJSON</Badge>
        <span className="text-[13px] text-faint">
          {d.lineCount} lines
          {d.keyUnion.length > 0 && `, keys: ${d.keyUnion.slice(0, 8).join(", ")}${d.keyUnion.length > 8 ? " …" : ""}`}
        </span>
      </div>
      <CodePreview text={d.firstLine} />
    </div>
  );
}

function DomainPreview({ d }: { d: Extract<Detection, { kind: "domain" }> }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Badge tone="accent">Domain</Badge>
        <span className="font-mono text-[13px] text-foreground">{d.host}</span>
      </div>
      <p className="text-[13px] text-faint">
        The Domain Inspector can look up its DNS records, email settings and certificates.
      </p>
    </div>
  );
}

function HexPreview({ d }: { d: Extract<Detection, { kind: "hex" }> }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Badge tone="accent">Hex</Badge>
        <span className="text-[13px] text-faint">{d.byteLength} bytes</span>
      </div>
      {d.decoded ? (
        <CodePreview text={truncateLines(d.decoded, 12)} />
      ) : (
        <p className="text-[13px] text-faint">Binary data, not text.</p>
      )}
    </div>
  );
}

function Base32Preview({ d }: { d: Extract<Detection, { kind: "base32" }> }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Badge tone="accent">Base32</Badge>
        <span className="text-[13px] text-faint">{d.byteLength} bytes</span>
      </div>
      {d.decoded ? (
        <CodePreview text={truncateLines(d.decoded, 12)} />
      ) : (
        <p className="text-[13px] text-faint">Binary data, not text.</p>
      )}
    </div>
  );
}

const DETECTED_TOOL: Partial<
  Record<Detection["kind"], { route: string; field: string; name: string; query?: string; network?: boolean }>
> = {
  jwt: { route: "jwt", field: "token", name: "JWT Inspector" },
  json: { route: "json", field: "input", name: "JSON Formatter" },
  epoch: { route: "epoch", field: "input", name: "Epoch Converter" },
  cron: { route: "cron", field: "expression", name: "Cron Explainer" },
  url: { route: "url", field: "input", name: "URL Inspector" },
  base64: { route: "hash", field: "b64", name: "codec tool", query: "#codecs" },
  headers: { route: "email/headers", field: "headers", name: "Email Header Analyzer" },
  jsonl: { route: "json", field: "input", name: "JSON Formatter", query: "?mode=ndjson" },
  domain: { route: "dns", field: "domain", name: "Domain Inspector", network: true },
  hex: { route: "hash", field: "b64", name: "codec tool", query: "?codec=hex#codecs" },
  base32: { route: "hash", field: "b64", name: "codec tool", query: "?codec=base32#codecs" },
};

export function Scratchpad() {
  const [input, setInput] = useRememberedField("scratchpad", "input", "");
  // Coming back here means the last text either reached its tool or never will.
  useEffect(dropCarried, []);
  const detection = useMemo(() => detect(input), [input]);
  // Text-kind annotation (never its own kind): a single-line 8–128-char
  // paste with ≥2 character classes looks like a password candidate.
  const hint = detection?.kind === "text" ? passwordHint(input) : null;
  const tool = detection ? DETECTED_TOOL[detection.kind] : undefined;
  // Only epoch previews and JWTs with an `exp` claim show a relative time.
  const needsNow =
    detection !== null &&
    (detection.kind === "epoch" || (detection.kind === "jwt" && detection.exp !== null));
  const now = useNow(needsNow);

  return (
    <div className="w-full">
      <div
        className={cn(
          "overflow-hidden rounded-lg border bg-surface transition-colors focus-within:border-accent/60",
          detection && detection.kind !== "text" ? "border-accent/40" : "border-border",
        )}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="eyJhbGciOi…  or  1700000000  or  */15 9-17 * * MON-FRI"
          spellCheck={false}
          aria-label="Text to identify"
          className="block min-h-[160px] w-full resize-y bg-transparent p-4 font-mono text-sm leading-relaxed text-foreground outline-none placeholder:text-faint"
        />
      </div>
      <div className="mt-2 flex justify-end">
        <RememberToggle tool="scratchpad" />
      </div>

      {detection && (
        <div className="mt-4 space-y-3">
          {detection.kind === "jwt" && <JwtPreview d={detection} now={now} />}
          {detection.kind === "json" && <JsonPreview d={detection} />}
          {detection.kind === "epoch" && <EpochPreview d={detection} now={now} />}
          {detection.kind === "cron" && <CronPreview d={detection} />}
          {detection.kind === "url" && <UrlPreview d={detection} />}
          {detection.kind === "base64" && <Base64Preview d={detection} />}
          {detection.kind === "headers" && <HeadersPreview d={detection} />}
          {detection.kind === "jsonl" && <JsonlPreview d={detection} />}
          {detection.kind === "domain" && <DomainPreview d={detection} />}
          {detection.kind === "hex" && <HexPreview d={detection} />}
          {detection.kind === "base32" && <Base32Preview d={detection} />}
          {detection.kind === "text" &&
            (hint ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">Text</Badge>
                  <span className="text-[13px] text-muted">
                    Could be a password: about {hint.bits} bits of entropy, {hint.guess}.
                  </span>
                </div>
                {hint.notes.length > 0 && (
                  <p className="text-[13px] text-faint">
                    Counted as weaker for: {hint.notes.join(", ")}.
                  </p>
                )}
                <OpenTool
                  route="generate/password"
                  field="check"
                  text={input}
                  toolName="password checker"
                  query="#check"
                />
              </div>
            ) : (
              <p className="text-[13px] text-faint">
                Plain text, {detection.length.toLocaleString()} characters.
              </p>
            ))}
          {tool && (
            <OpenTool
              route={tool.route}
              field={tool.field}
              text={input}
              toolName={tool.name}
              query={tool.query}
              network={tool.network}
            />
          )}
        </div>
      )}
    </div>
  );
}
