import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { CsvTool } from "@/components/tools/CsvTool";

export const metadata: Metadata = {
  alternates: { canonical: "/csv/" },
  title: "CSV and JSON",
  description:
    "Convert between CSV and JSON with automatic delimiter detection, quoted fields, header mapping, and RFC 4180 output.",
};

export default function CsvPage() {
  return (
    <ToolShell
      title="CSV and JSON"
      description="Converts CSV to JSON and JSON to CSV. The delimiter is detected, or you can set it."
      route="/csv"
    >
      <CsvTool />
    </ToolShell>
  );
}
