import build from "pino-abstract-transport";
import { createColors } from "./colors.js";
import {
  createTimestampFormatter,
  type TimestampFormat,
} from "./timestamp.js";
import { createSeparator } from "./separator.js";
import { createFormatter } from "./formatter.js";
import { passesLevelFilter, extractLogLevel } from "./transform.js";

export interface TransportOptions {
  colorize?: boolean;
  separator?: "heavy" | "line" | "double" | "blank" | "none";
  timestampFormat?: TimestampFormat;
  includeFields?: string[];
  excludeFields?: string[];
  levelFilter?: string;
  destination?: NodeJS.WritableStream;
}

export default async function ecsPrettyTransport(
  opts: TransportOptions = {},
) {
  const output = opts.destination ?? process.stdout;

  const colors = createColors({
    forceColor: opts.colorize === true,
    noColor: opts.colorize === false,
  });

  const formatTimestamp = createTimestampFormatter(
    opts.timestampFormat ?? "time",
  );

  const separator = createSeparator({
    style: opts.separator ?? "heavy",
    width: (output as NodeJS.WriteStream).columns ?? 80,
    colors,
  });

  const include = new Set(opts.includeFields ?? []);
  const exclude = new Set(opts.excludeFields ?? []);

  const formatter = createFormatter({
    colors,
    separator,
    formatTimestamp,
    include,
    exclude,
  });

  let prevTimestamp: string | undefined;

  return build(async function (source) {
    for await (const obj of source) {
      const raw = obj as Record<string, unknown>;

      if (opts.levelFilter) {
        const level = extractLogLevel(raw);
        if (!passesLevelFilter(level, opts.levelFilter)) continue;
      }

      const result = formatter(raw, prevTimestamp);
      output.write(result + "\n");

      const ts = raw["@timestamp"];
      if (typeof ts === "string") prevTimestamp = ts;
    }
  });
}
