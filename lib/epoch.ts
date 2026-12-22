/** Timestamp parsing for the epoch converter. */

export type EpochUnit = "seconds" | "milliseconds" | "microseconds" | "nanoseconds";

export interface ParsedTime {
  date: Date;
  /** The unit a plain number was read as; null for a date string. */
  unit: EpochUnit | null;
}

/**
 * Parse a timestamp. A plain number is always an epoch time, never a year or
 * a month, and its length decides the unit: up to 11 digits is seconds
 * (through the year 5138), then milliseconds, microseconds and nanoseconds.
 * Anything else goes to the browser's date parser.
 */
export function parseTime(raw: string): ParsedTime | null {
  const text = raw.trim();
  const number = /^([+-]?)(\d+)(\.\d+)?$/.exec(text);
  if (!number) {
    const date = new Date(text);
    return text === "" || Number.isNaN(date.getTime()) ? null : { date, unit: null };
  }
  const digits = number[2].replace(/^0+(?=\d)/, "").length;
  const [unit, msPerUnit]: [EpochUnit, number] =
    digits <= 11
      ? ["seconds", 1000]
      : digits <= 14
        ? ["milliseconds", 1]
        : digits <= 17
          ? ["microseconds", 1e-3]
          : ["nanoseconds", 1e-6];
  // Rounded to the microsecond first, so 1700000000.123 s isn't cut to .122.
  const date = new Date(Math.floor(Math.round(Number(text) * msPerUnit * 1000) / 1000));
  return Number.isNaN(date.getTime()) ? null : { date, unit };
}
