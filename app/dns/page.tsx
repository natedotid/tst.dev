import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { DnsTool } from "@/components/tools/DnsTool";
import { NetworkBadge } from "@/components/ui";

export const metadata: Metadata = {
  alternates: { canonical: "/dns/" },
  title: "Domain Inspector",
  description:
    "DNS record lookup over DNS-over-HTTPS (A, AAAA, NS, MX, TXT, SOA, CAA), SPF/DMARC/DKIM email-auth explanation, resolver comparison, and certificate-transparency history.",
};

export default function DnsPage() {
  return (
    <ToolShell
      title="Domain Inspector"
      description="Looks up DNS records, explains the domain’s SPF, DKIM and DMARC settings, and finds its certificates."
      route="/dns"
      remember={false}
      aside={<NetworkBadge />}
    >
      <DnsTool />
    </ToolShell>
  );
}
