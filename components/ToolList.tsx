import Link from "next/link";
import { NetworkBadge } from "@/components/ui";
import type { SiteTool } from "@/lib/tools";

/** Plain index of tools: name, what it does. */
export function ToolList({ tools }: { tools: Pick<SiteTool, "path" | "name" | "description" | "network">[] }) {
  return (
    <ul className="border-t border-border-subtle">
      {tools.map((tool) => (
        <li key={tool.path} className="border-b border-border-subtle">
          <Link
            href={`/${tool.path}/`}
            className="group block py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          >
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-mono text-sm font-semibold text-foreground underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-accent">
                {tool.name}
              </span>
              {tool.network && <NetworkBadge />}
            </span>
            <span className="mt-0.5 block text-sm leading-relaxed text-muted">{tool.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
