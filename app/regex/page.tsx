import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { RegexTool } from "@/components/tools/RegexTool";

export const metadata: Metadata = {
  alternates: { canonical: "/regex/" },
  title: "Regex Tester",
  description:
    "Interactive regular expression tester with flag toggles, live match highlighting, and capture group inspection.",
};

export default function RegexPage() {
  return (
    <ToolShell
      title="Regex Tester"
      description="Runs JavaScript regular expressions. Each match is listed with its groups."
      route="/regex"
    >
      <RegexTool />
    </ToolShell>
  );
}
