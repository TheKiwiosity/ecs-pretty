export type TimestampFormat = "time" | "short" | "iso" | "relative";

/**
 * Creates a timestamp formatter for the given display format.
 *
 * @param format - One of: time, short, iso, relative
 * @returns A function that formats an ISO 8601 string for display.
 *          Accepts an optional previous ISO string for relative delta calculation.
 */
export function createTimestampFormatter(
  format: TimestampFormat,
): (isoString: string, prevIsoString?: string) => string {
  switch (format) {
    case "time":
      return formatTime;
    case "short":
      return formatShort;
    case "iso":
      return formatIso;
    case "relative":
      return formatRelative;
  }
}

/**
 * Extract HH:mm:ss.SSS from an ISO 8601 string via fixed-position slicing.
 * ISO 8601 format: YYYY-MM-DDTHH:mm:ss.SSSZ
 *                  0123456789012345678901234
 *                            ^11        ^23
 */
function formatTime(isoString: string): string {
  if (!isValidIso(isoString)) {
    return "";
  }
  // T is at index 10, time portion starts at 11
  // HH:mm:ss.SSS is 12 characters (indices 11-22)
  return isoString.slice(11, 23);
}

/**
 * Extract HH:mm:ss from an ISO 8601 string via fixed-position slicing.
 */
function formatShort(isoString: string): string {
  if (!isValidIso(isoString)) {
    return "";
  }
  // HH:mm:ss is 8 characters (indices 11-18)
  return isoString.slice(11, 19);
}

/**
 * Return the ISO string unchanged.
 */
function formatIso(isoString: string): string {
  if (!isoString || typeof isoString !== "string") {
    return "";
  }
  return isoString;
}

/**
 * Compute delta from prevIsoString. Falls back to time format if no previous.
 */
function formatRelative(
  isoString: string,
  prevIsoString?: string,
): string {
  if (!isValidIso(isoString)) {
    return "";
  }

  if (!prevIsoString || !isValidIso(prevIsoString)) {
    // Fallback to time format when there is no previous timestamp
    return formatTime(isoString);
  }

  const current = new Date(isoString).getTime();
  const previous = new Date(prevIsoString).getTime();

  if (Number.isNaN(current) || Number.isNaN(previous)) {
    return formatTime(isoString);
  }

  const deltaMs = current - previous;
  return formatDelta(deltaMs);
}

/**
 * Format a millisecond delta into a human-readable relative string.
 * Examples: +0ms, +150ms, +2.3s, +1m30s, +2h5m
 */
function formatDelta(ms: number): string {
  const sign = ms < 0 ? "-" : "+";
  const abs = Math.abs(ms);

  if (abs < 1000) {
    return `${sign}${abs}ms`;
  }

  if (abs < 60_000) {
    const seconds = abs / 1000;
    // Show one decimal place, drop trailing zero
    const formatted = seconds.toFixed(1).replace(/\.0$/, "");
    return `${sign}${formatted}s`;
  }

  if (abs < 3_600_000) {
    const minutes = Math.floor(abs / 60_000);
    const seconds = Math.floor((abs % 60_000) / 1000);
    if (seconds === 0) {
      return `${sign}${minutes}m`;
    }
    return `${sign}${minutes}m${seconds}s`;
  }

  const hours = Math.floor(abs / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  if (minutes === 0) {
    return `${sign}${hours}h`;
  }
  return `${sign}${hours}h${minutes}m`;
}

/**
 * Quick validation: string must be non-empty and contain a 'T' at index 10
 * (the fixed position in ISO 8601 date-time strings).
 */
function isValidIso(s: unknown): s is string {
  return typeof s === "string" && s.length >= 19 && s[10] === "T";
}
