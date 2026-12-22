import type { Metadata } from "next";
import { ToolList } from "@/components/ToolList";
import { PageHeader } from "@/components/ui";
import { SECTIONS } from "@/lib/sections";

export const metadata: Metadata = {
  alternates: { canonical: "/reference/" },
  title: "Reference",
  description:
    "Reference tables for developers: the full IANA HTTP status code registry with meanings and RFC references.",
};

const section = SECTIONS.find((s) => s.slug === "reference")!;

export default function ReferenceLanding() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader title="Reference" description="Tables to look things up in." />
      <ToolList tools={section.tools} />
    </div>
  );
}
