"use client";

import { useEffect, useState } from "react";

/**
 * Text on its way from the home page to a tool.
 *
 * It lives in a module variable, so it survives a click on a link but not a
 * reload, and it never reaches the URL or localStorage. The next tool to open
 * reads its own text, if any, and then the variable is cleared.
 */

let carried: { tool: string; field: string; text: string } | null = null;

/** Hand `text` to one field of a tool, just before opening that tool. */
export function carryText(tool: string, field: string, text: string): void {
  carried = { tool, field, text };
}

/** The text meant for this field, or null when there is none. */
export function peekCarried(tool: string, field: string): string | null {
  return carried !== null && carried.tool === tool && carried.field === field ? carried.text : null;
}

export function dropCarried(): void {
  carried = null;
}

/**
 * The text the home page sent to this field, or null. Reading it during the
 * first render means the tool never shows its default text first. Clearing it
 * waits for an effect, when every field of the tool has had its turn.
 */
export function useCarriedText(tool: string, field: string): string | null {
  const [text] = useState(() => peekCarried(tool, field));
  useEffect(dropCarried, []);
  return text;
}
