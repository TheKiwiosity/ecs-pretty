import { Colors } from "./colors.js";

export interface SeparatorOptions {
  style: "heavy" | "line" | "double" | "blank" | "none";
  width: number;
  colors: Colors;
}

const STYLE_CHARS: Record<string, string> = {
  heavy: "\u2501",
  line: "\u2500",
  double: "\u2550",
};

export function createSeparator(
  options: SeparatorOptions,
): (level: string, timestamp: string) => string {
  const { style, width, colors } = options;

  return (level: string, timestamp: string): string => {
    if (style === "none") {
      return "";
    }

    if (style === "blank") {
      return "\n";
    }

    const char = STYLE_CHARS[style];

    // Build inner text segments
    const parts: string[] = [];

    if (level) {
      parts.push(`${char}${char} ${level.toUpperCase()} ${char}${char}`);
    }

    if (timestamp) {
      parts.push(timestamp);
    }

    let inner: string;
    if (parts.length > 0) {
      inner = parts.join(" ") + " ";
    } else {
      inner = "";
    }

    // Pad with separator char to fill width
    const remaining = width - inner.length;
    const line =
      remaining > 0 ? inner + char.repeat(remaining) : inner;

    // Apply level color to the entire line
    const colorFn = colors.levelColor(level);
    return colorFn(line);
  };
}
