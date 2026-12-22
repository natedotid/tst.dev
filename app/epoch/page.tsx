import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { EpochTool } from "@/components/tools/EpochTool";

export const metadata: Metadata = {
  alternates: { canonical: "/epoch/" },
  title: "Epoch Converter",
  description:
    "Convert Unix timestamps to human-readable UTC, local, and relative time, and back. Includes a live clock.",
};

export default function EpochPage() {
  return (
    <ToolShell
      title="Epoch Converter"
      description="Converts Unix timestamps to dates and back. The number of digits decides whether it’s seconds, milliseconds, microseconds or nanoseconds."
      route="/epoch"
    >
      <EpochTool />
    </ToolShell>
  );
}
