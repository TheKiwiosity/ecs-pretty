#!/usr/bin/env node

import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { createColors } from "../src/colors.js";
import { createTimestampFormatter, TimestampFormat } from "../src/timestamp.js";
import { createSeparator, SeparatorOptions } from "../src/separator.js";
import { createFormatter } from "../src/formatter.js";
import { startTransform } from "../src/transform.js";

const USAGE = `Usage: ecs-pretty [options]

Options:
  --no-color             Disable colorized output
  --color                Force colorized output (even non-TTY)
  --separator <style>    Separator style: heavy, line, double, blank, none (default: heavy)
  --timestamp-format <f> Timestamp format: iso, short, time, relative (default: time)
  --include-fields <f>   Comma-separated fields to always show
  --exclude-fields <f>   Comma-separated fields to hide
  --level-filter <l>     Minimum log level to display (default: trace)
  -h, --help             Show help
  -v, --version          Show version
`;

const VALID_SEPARATOR_STYLES = new Set([
  "heavy",
  "line",
  "double",
  "blank",
  "none",
]);
const VALID_TIMESTAMP_FORMATS = new Set(["time", "short", "iso", "relative"]);

// Handle SIGPIPE — clean exit when piped to head, etc.
process.on("SIGPIPE", () => process.exit(0));
process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EPIPE") {
    process.exit(0);
  }
  throw err;
});

const { values } = parseArgs({
  options: {
    "no-color": { type: "boolean" as const },
    color: { type: "boolean" as const },
    separator: { type: "string" as const, default: "heavy" },
    "timestamp-format": { type: "string" as const, default: "time" },
    "include-fields": { type: "string" as const },
    "exclude-fields": { type: "string" as const },
    "level-filter": { type: "string" as const, default: "trace" },
    help: { type: "boolean" as const, short: "h" },
    version: { type: "boolean" as const, short: "v" },
  },
  strict: true,
});

// --help
if (values.help) {
  process.stdout.write(USAGE);
  process.exit(0);
}

// --version
if (values.version) {
  const pkgPath = new URL("../../package.json", import.meta.url);
  const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as {
    version: string;
  };
  process.stdout.write(pkg.version + "\n");
  process.exit(0);
}

// Build colors
const colors = createColors({
  forceColor: !!values.color,
  noColor: !!values["no-color"],
});

// Build timestamp formatter
const timestampFormat = values["timestamp-format"] as string;
if (!VALID_TIMESTAMP_FORMATS.has(timestampFormat)) {
  process.stderr.write(
    `Error: Invalid timestamp format "${timestampFormat}". Must be one of: time, short, iso, relative\n`,
  );
  process.exit(1);
}
const formatTimestamp = createTimestampFormatter(
  timestampFormat as TimestampFormat,
);

// Build separator
const separatorStyle = values.separator as string;
if (!VALID_SEPARATOR_STYLES.has(separatorStyle)) {
  process.stderr.write(
    `Error: Invalid separator style "${separatorStyle}". Must be one of: heavy, line, double, blank, none\n`,
  );
  process.exit(1);
}
const separator = createSeparator({
  style: separatorStyle as SeparatorOptions["style"],
  width: process.stdout.columns || 80,
  colors,
});

// Parse include/exclude fields
const include = new Set<string>(
  values["include-fields"]
    ? values["include-fields"].split(",").map((s) => s.trim())
    : [],
);
const exclude = new Set<string>(
  values["exclude-fields"]
    ? values["exclude-fields"].split(",").map((s) => s.trim())
    : [],
);

// Build formatter
const formatter = createFormatter({
  colors,
  separator,
  formatTimestamp,
  exclude,
  include,
});

// Start transform pipeline
startTransform({
  formatter,
  levelFilter: values["level-filter"],
});
