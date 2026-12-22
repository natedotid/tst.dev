import type { Metadata } from "next";
import { Scratchpad } from "@/components/scratchpad/Scratchpad";
import { ToolList } from "@/components/ToolList";
import { SECTIONS } from "@/lib/sections";
import { SITE_TOOLS, TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const headingClass = "mb-2 text-sm font-semibold text-foreground";

export default function Home() {
  const homeTools = SITE_TOOLS.slice(0, TOOLS.length);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-mono text-xl font-semibold">Paste a JWT, a timestamp or some JSON</h1>
      <p className="mt-2 mb-5 max-w-2xl text-[15px] leading-relaxed text-muted">
        You’ll get a readable version and a link to the right tool. Cron, URLs, email headers, domains, Base64,
        Base32 and hex work too. Everything on this page runs in your browser.
      </p>

      <Scratchpad />

      <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
        <section>
          <h2 className={headingClass}>Text and data</h2>
          <ToolList tools={homeTools} />
        </section>
        <div className="space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.slug}>
              <h2 className={headingClass}>{section.name}</h2>
              <ToolList tools={section.tools} />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
