import { diffLines, diffWords } from "diff";
import { formatJson } from "./json-text";

/** A run of text within one line. `changed` marks inline character edits. */
export interface Segment {
  text: string;
  changed: boolean;
}

export type SideLineType = "same" | "added" | "removed" | "gap";

export interface SideLine {
  type: SideLineType;
  /** 1-based line number in this side's source; null for gap placeholders. */
  lineNo: number | null;
  /** Original text of this line (empty for gaps). */
  raw: string;
  segments: Segment[];
}

export interface SideBySide {
  left: SideLine[];
  right: SideLine[];
  addedLines: number;
  removedLines: number;
  /**
   * True when a comparison was cut short to keep the page responsive: some
   * changed lines are marked whole, or lines are paired by position only.
   */
  simplified: boolean;
}

/**
 * Canonicalize a JSON document (same content, 2-space indent). Numbers are
 * compared as written, so two large IDs that round to the same value still
 * show up as different.
 * Returns null when the input is not valid JSON. In "Compare as JSON" mode
 * both sides are canonicalized before diffing, so pure formatting differences
 * don't show up as changes, while real edits (values, key order, structure)
 * still do.
 */
export function normalizeJson(text: string): string | null {
  if (!text.trim()) return null;
  try {
    JSON.parse(text);
    return formatJson(text, 2);
  } catch {
    return null;
  }
}

/** Time limits, because the comparison runs on the page's own thread. */
const LINE_DIFF_MS = 600;
const WORD_DIFF_MS = 400;
/** Beyond this, word highlighting is too slow to be worth it. */
const MAX_WORD_DIFF_LENGTH = 5_000;

/**
 * Word-level segments for a changed pair of lines, or null when the lines are
 * too long or the time is up.
 */
function wordSegments(a: string, b: string, timeout: number): { left: Segment[]; right: Segment[] } | null {
  if (timeout <= 0 || a.length > MAX_WORD_DIFF_LENGTH || b.length > MAX_WORD_DIFF_LENGTH) return null;
  const changes = diffWords(a, b, { timeout });
  if (!changes) return null;
  const left = changes.filter((c) => !c.added).map((c) => ({ text: c.value, changed: c.removed }));
  const right = changes.filter((c) => !c.removed).map((c) => ({ text: c.value, changed: c.added }));
  return { left, right };
}

type LineChange = { value: string; added: boolean; removed: boolean };

/**
 * The line diff to use when the real one takes too long: everything between
 * the common start and the common end counts as replaced.
 */
function coarseLineDiff(a: string, b: string): LineChange[] {
  const split = (s: string) => s.match(/[^\n]*\n|[^\n]+/g) ?? [];
  const x = split(a);
  const y = split(b);
  let start = 0;
  while (start < x.length && start < y.length && x[start] === y[start]) start++;
  let end = 0;
  while (end < x.length - start && end < y.length - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
  return [
    { value: x.slice(0, start).join(""), added: false, removed: false },
    { value: x.slice(start, x.length - end).join(""), added: false, removed: true },
    { value: y.slice(start, y.length - end).join(""), added: true, removed: false },
    { value: x.slice(x.length - end).join(""), added: false, removed: false },
  ].filter((c) => c.value !== "");
}

function valueToLines(value: string): string[] {
  const lines = value.split("\n");
  // A trailing "\n" produces one spurious empty element; the final line of the
  // document (no trailing newline) must be kept as-is.
  if (lines.length > 0 && value.endsWith("\n")) lines.pop();
  return lines;
}

/**
 * Compute a side-by-side line diff. Changed lines are paired (removed ↔ added)
 * so character-level edits are highlighted inline on both sides.
 */
export function computeSideBySide(a: string, b: string): SideBySide {
  const left: SideLine[] = [];
  const right: SideLine[] = [];
  let addedLines = 0;
  let removedLines = 0;
  // Real 1-based line counters, one per side (gap rows don't advance them).
  let leftLine = 1;
  let rightLine = 1;

  const exact = diffLines(a, b, { timeout: LINE_DIFF_MS });
  const changes: LineChange[] = exact ?? coarseLineDiff(a, b);
  let simplified = exact === undefined;
  const wordDeadline = Date.now() + WORD_DIFF_MS;
  let i = 0;
  while (i < changes.length) {
    const change = changes[i];
    if (!change.added && !change.removed) {
      for (const raw of valueToLines(change.value)) {
        left.push({ type: "same", lineNo: leftLine, raw, segments: [{ text: raw, changed: false }] });
        right.push({ type: "same", lineNo: rightLine, raw, segments: [{ text: raw, changed: false }] });
        leftLine++;
        rightLine++;
      }
      i++;
      continue;
    }

    // Collect the consecutive removed block, then the consecutive added block.
    const removed: string[] = [];
    const added: string[] = [];
    while (i < changes.length && changes[i].removed) {
      removed.push(...valueToLines(changes[i].value));
      i++;
    }
    while (i < changes.length && changes[i].added) {
      added.push(...valueToLines(changes[i].value));
      i++;
    }

    const pairs = Math.max(removed.length, added.length);
    for (let p = 0; p < pairs; p++) {
      const rl = p < removed.length ? removed[p] : undefined;
      const al = p < added.length ? added[p] : undefined;
      if (rl !== undefined && al !== undefined) {
        const words = wordSegments(rl, al, wordDeadline - Date.now());
        if (!words) simplified = true;
        left.push({
          type: "removed",
          lineNo: leftLine,
          raw: rl,
          segments: words?.left ?? [{ text: rl, changed: true }],
        });
        right.push({
          type: "added",
          lineNo: rightLine,
          raw: al,
          segments: words?.right ?? [{ text: al, changed: true }],
        });
        leftLine++;
        rightLine++;
        removedLines++;
        addedLines++;
      } else if (rl !== undefined) {
        left.push({ type: "removed", lineNo: leftLine, raw: rl, segments: [{ text: rl, changed: true }] });
        right.push({ type: "gap", lineNo: null, raw: "", segments: [] });
        leftLine++;
        removedLines++;
      } else {
        left.push({ type: "gap", lineNo: null, raw: "", segments: [] });
        right.push({ type: "added", lineNo: rightLine, raw: al!, segments: [{ text: al!, changed: true }] });
        rightLine++;
        addedLines++;
      }
    }
  }

  return { left, right, addedLines, removedLines, simplified };
}
