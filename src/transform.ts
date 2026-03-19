import * as readline from "node:readline";

export interface TransformOptions {
  formatter: (raw: Record<string, unknown>, prevTimestamp?: string) => string;
  levelFilter?: string;
  input?: NodeJS.ReadableStream;
  output?: NodeJS.WritableStream;
}

const LEVEL_HIERARCHY: Record<string, number> = {
  trace: 0,
  debug: 1,
  info: 2,
  warn: 3,
  error: 4,
  fatal: 5,
};

/**
 * Checks whether the given log level passes the minimum level filter.
 * Unknown levels always pass through.
 */
export function passesLevelFilter(
  logLevel: string | undefined,
  minLevel: string,
): boolean {
  const minRank = LEVEL_HIERARCHY[minLevel.toLowerCase()];

  // If the filter level itself is unknown, let everything through
  if (minRank === undefined) {
    return true;
  }

  // If log has no level, let it through
  if (logLevel === undefined) {
    return true;
  }

  const logRank = LEVEL_HIERARCHY[logLevel.toLowerCase()];

  // Unknown log levels always pass through
  if (logRank === undefined) {
    return true;
  }

  return logRank >= minRank;
}

/**
 * Extract `log.level` from a parsed JSON object, handling both
 * flat dot-notation and nested forms.
 */
export function extractLogLevel(parsed: Record<string, unknown>): string | undefined {
  // Check flat key first
  if (typeof parsed["log.level"] === "string") {
    return parsed["log.level"];
  }

  // Check nested form
  const log = parsed["log"];
  if (log !== null && typeof log === "object" && !Array.isArray(log)) {
    const level = (log as Record<string, unknown>)["level"];
    if (typeof level === "string") {
      return level;
    }
  }

  return undefined;
}

/**
 * Extract `@timestamp` from a parsed JSON object.
 */
function extractTimestamp(parsed: Record<string, unknown>): string | undefined {
  const ts = parsed["@timestamp"];
  if (typeof ts === "string") {
    return ts;
  }
  return undefined;
}

/**
 * Set up readline on the input stream, process each line, and write
 * formatted output to the output stream. Non-JSON lines pass through
 * unchanged. Defaults to process.stdin / process.stdout.
 */
export function startTransform(options: TransformOptions): void {
  const {
    formatter,
    levelFilter,
    input = process.stdin,
    output = process.stdout,
  } = options;
  let prevTimestamp: string | undefined;

  const rl = readline.createInterface({ input: input as NodeJS.ReadableStream });

  rl.on("line", (line: string) => {
    // Try to parse as JSON
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line) as Record<string, unknown>;
    } catch {
      // Not valid JSON — pass through unchanged
      output.write(line + "\n");
      return;
    }

    // If parse succeeded but result is not an object, pass through
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      output.write(line + "\n");
      return;
    }

    // Apply level filter if set
    if (levelFilter) {
      const logLevel = extractLogLevel(parsed);
      if (!passesLevelFilter(logLevel, levelFilter)) {
        return;
      }
    }

    // Extract timestamp for relative tracking
    const timestamp = extractTimestamp(parsed);

    // Format and write
    const result = formatter(parsed, prevTimestamp);
    output.write(result + "\n");

    // Update prevTimestamp for next entry
    if (timestamp !== undefined) {
      prevTimestamp = timestamp;
    }
  });

  rl.on("close", () => {
    // Graceful shutdown — nothing to clean up
  });
}
