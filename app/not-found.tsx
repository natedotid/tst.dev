import type { Metadata } from "next";
import { ToolList } from "@/components/ToolList";
import { PageHeader } from "@/components/ui";
import { SITE_TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "Not Found",
  description: "There is no page at this address.",
};

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader title="Page not found" description="There’s no page at this address. These are all the tools:" />
      <ToolList tools={SITE_TOOLS} />
    </div>
  );
}
