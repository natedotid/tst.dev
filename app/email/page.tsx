import type { Metadata } from "next";
import Link from "next/link";
import { ToolList } from "@/components/ToolList";
import { PageHeader } from "@/components/ui";
import { SECTIONS } from "@/lib/sections";

export const metadata: Metadata = {
  alternates: { canonical: "/email/" },
  title: "Email Tools",
  description:
    "Analyze raw email headers (SPF, DKIM, DMARC, delivery path) and generate DKIM keypairs.",
};

const section = SECTIONS.find((s) => s.slug === "email")!;

export default function EmailLanding() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader title="Email" description="For setting up SPF, DKIM and DMARC, and for finding out why a message was marked as spam." />
      <ToolList tools={section.tools} />
      <p className="mt-6 text-sm text-muted">
        To see what a domain publishes, use the{" "}
        <Link href="/dns/" className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
          Domain Inspector
        </Link>
        .
      </p>
    </div>
  );
}
