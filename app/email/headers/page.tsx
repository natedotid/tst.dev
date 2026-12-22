import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { EmailHeaderTool } from "@/components/tools/EmailHeaderTool";

export const metadata: Metadata = {
  alternates: { canonical: "/email/headers/" },
  title: "Email Header Analyzer",
  description:
    "Paste raw email headers to read the SPF, DKIM, and DMARC results, the delivery path with per-hop delays, and a plain-English summary.",
};

export default function EmailHeadersPage() {
  return (
    <ToolShell
      title="Email Header Analyzer"
      description="Shows whether a message passed SPF, DKIM and DMARC, and how long each server took to pass it on."
      route="/email/headers"
    >
      <EmailHeaderTool />
    </ToolShell>
  );
}
