import { Colors } from "./colors.js";
import { extractFields, ParsedEntry } from "./fields.js";

export interface FormatterOptions {
  colors: Colors;
  separator: (level: string, timestamp: string) => string;
  formatTimestamp: (isoString: string, prevIsoString?: string) => string;
  exclude: Set<string>;
  include: Set<string>;
}

/**
 * Creates a formatter function that takes a raw log object and returns
 * the fully formatted, colorized output string for a single entry.
 */
export function createFormatter(
  options: FormatterOptions,
): (raw: Record<string, unknown>, prevTimestamp?: string) => string {
  const { colors, separator, formatTimestamp, exclude, include } = options;

  return (raw: Record<string, unknown>, prevTimestamp?: string): string => {
    const entry: ParsedEntry = extractFields(raw, { exclude, include });
    const lines: string[] = [];

    // 1. Blank line (breathing room between entries)
    lines.push("");

    // 2. Separator line
    const formattedTimestamp = entry.timestamp
      ? formatTimestamp(entry.timestamp, prevTimestamp)
      : "";
    const separatorLine = separator(entry.level ?? "", formattedTimestamp);
    if (separatorLine) {
      lines.push(separatorLine);
    }

    // 3. Message — indented 2 spaces, bold
    if (entry.message !== undefined) {
      lines.push(`  ${colors.bold(entry.message)}`);
    }

    // 4. Metadata line — logger and pid, dimmed
    const metaParts: string[] = [];
    if (entry.logger !== undefined) {
      metaParts.push(`logger: ${entry.logger}`);
    }
    if (entry.pid !== undefined) {
      metaParts.push(`pid: ${entry.pid}`);
    }
    if (metaParts.length > 0) {
      lines.push(`  ${colors.dim(metaParts.join("  "))}`);
    }

    // 5. Error metadata fields (extracted separately but displayed as extra fields)
    if (entry.errorType !== undefined) {
      lines.push(`  ${colors.dim("error.type:")} ${entry.errorType}`);
    }
    if (entry.errorMessage !== undefined) {
      lines.push(`  ${colors.dim("error.message:")} ${entry.errorMessage}`);
    }

    // 6. Extra fields — one per line, indented 2 spaces
    for (const [key, value] of entry.extra) {
      const formattedValue = formatValue(value);
      lines.push(`  ${colors.dim(key + ":")} ${formattedValue}`);
    }

    // 7. Error stack — indented, in level color, preserving newlines
    if (entry.errorStack !== undefined) {
      const colorFn = colors.levelColor(entry.level ?? "");
      const stackLines = entry.errorStack.split("\n");
      for (const stackLine of stackLines) {
        lines.push(`  ${colorFn(stackLine)}`);
      }
    }

    return lines.join("\n");
  };
}

/**
 * Format a value for display as a field value.
 * - Arrays short enough (<=60 chars) are shown inline: [a, b, c]
 * - Long arrays are shown one-per-line with indent
 * - Everything else uses String()
 */
function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    const inline = `[${value.join(", ")}]`;
    if (inline.length <= 60) {
      return inline;
    }
    // Long array: one per line, indented
    const arrayLines = value.map((item) => `    ${String(item)}`);
    return "\n" + arrayLines.join("\n");
  }

  return String(value);
}
