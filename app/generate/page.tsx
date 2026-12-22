import type { Metadata } from "next";
import Link from "next/link";
import { ToolList } from "@/components/ToolList";
import { PageHeader } from "@/components/ui";
import { SECTIONS } from "@/lib/sections";

export const metadata: Metadata = {
  alternates: { canonical: "/generate/" },
  title: "Generators",
  description:
    "Generate UUIDs, ULIDs, random passwords, EFF wordlist passphrases, and API tokens.",
};

const section = SECTIONS.find((s) => s.slug === "generate")!;

export default function GenerateLanding() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader title="Generate" description="Made in your browser with crypto.getRandomValues(). Nothing here is saved." />
      <ToolList tools={section.tools} />
      <p className="mt-6 text-sm text-muted">
        The{" "}
        <Link href="/email/dkim/" className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
          DKIM key generator
        </Link>{" "}
        is with the email tools.
      </p>
    </div>
  );
}
