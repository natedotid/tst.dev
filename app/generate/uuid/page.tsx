import type { Metadata } from "next";
import { ToolShell } from "@/components/tools/ToolShell";
import { UuidTool } from "@/components/tools/UuidTool";

export const metadata: Metadata = {
  alternates: { canonical: "/generate/uuid/" },
  title: "UUIDs and ULIDs",
  description:
    "Bulk-generate UUID v4 and ULID identifiers, with a count slider and one-click copy.",
};

export default function UuidPage() {
  return (
    <ToolShell
      title="UUIDs and ULIDs"
      description="Random (version 4) UUIDs, and ULIDs, which sort by the time they were made."
      route="/generate/uuid"
      remember={false}
    >
      <UuidTool />
    </ToolShell>
  );
}
