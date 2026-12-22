import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { JsonTool } from "@/components/tools/JsonTool";

export const metadata: Metadata = {
  alternates: { canonical: "/json/" },
  title: "JSON Formatter",
  description:
    "Format, minify, validate, and convert JSON to YAML or NDJSON, with error markers on the exact line.",
};

export default function JsonPage() {
  return (
    <ToolShell
      title="JSON Formatter"
      description="Formats, minifies, or converts to YAML or NDJSON. Numbers and key order stay as you wrote them."
      route="/json"
    >
      <JsonTool />
    </ToolShell>
  );
}
