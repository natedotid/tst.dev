import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { DiffTool } from "@/components/tools/DiffTool";

export const metadata: Metadata = {
  alternates: { canonical: "/diff/" },
  title: "Text Diff",
  description:
    "Side-by-side text comparison with line and character-level highlighting.",
};

export default function DiffPage() {
  return (
    <ToolShell
      title="Text Diff"
      description="Shows added, removed and changed lines side by side, with changed words highlighted."
      route="/diff"
    >
      <DiffTool />
    </ToolShell>
  );
}
