import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { StatusTool } from "@/components/tools/StatusTool";

export const metadata: Metadata = {
  alternates: { canonical: "/reference/status/" },
  title: "HTTP Status Codes",
  description:
    "Every assigned HTTP status code from the IANA registry, with plain-English meaning and RFC references. Filter by code or keyword.",
};

export default function StatusPage() {
  return (
    <ToolShell
      title="HTTP Status Codes"
      description="Every status code IANA has assigned. Filter by number or by a word like “redirect”."
      route="/reference/status"
      remember={false}
    >
      <StatusTool />
    </ToolShell>
  );
}
