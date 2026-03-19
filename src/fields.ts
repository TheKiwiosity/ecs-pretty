export interface FieldOptions {
  exclude: Set<string>;
  include: Set<string>;
}

export interface ParsedEntry {
  message: string | undefined;
  level: string | undefined;
  timestamp: string | undefined;
  logger: string | undefined;
  pid: number | undefined;
  errorType: string | undefined;
  errorMessage: string | undefined;
  errorStack: string | undefined;
  extra: Array<[string, unknown]>;
}

const DEFAULT_EXCLUDE = new Set(["ecs.version"]);

/**
 * Read a value from `raw` by dot-notation key OR nested path.
 * For example, key "log.level" checks raw["log.level"] first,
 * then raw.log?.level.
 * If found, deletes from raw to avoid duplication in extras.
 */
function extractAndDelete(
  raw: Record<string, unknown>,
  dotKey: string,
): unknown {
  // 1. Check flat dot-notation key first
  if (dotKey in raw) {
    const val = raw[dotKey];
    delete raw[dotKey];
    return val;
  }

  // 2. Check nested path
  const parts = dotKey.split(".");
  if (parts.length < 2) return undefined;

  let current: unknown = raw;
  for (let i = 0; i < parts.length - 1; i++) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[parts[i]!];
  }

  if (current === null || typeof current !== "object") return undefined;

  const lastKey = parts[parts.length - 1]!;
  const obj = current as Record<string, unknown>;
  if (!(lastKey in obj)) return undefined;

  const val = obj[lastKey];
  delete obj[lastKey];

  // Clean up empty parent objects from raw
  // Walk down and delete empty containers
  cleanupEmpty(raw, parts.slice(0, -1));

  return val;
}

/**
 * Delete empty ancestor objects from raw after removing a nested key.
 */
function cleanupEmpty(
  raw: Record<string, unknown>,
  pathParts: string[],
): void {
  // Walk down to check if containers are empty, from deepest to shallowest
  for (let depth = pathParts.length - 1; depth >= 0; depth--) {
    let current: Record<string, unknown> = raw;
    for (let i = 0; i < depth; i++) {
      const next = current[pathParts[i]!];
      if (next === null || typeof next !== "object") return;
      current = next as Record<string, unknown>;
    }
    const key = pathParts[depth]!;
    const child = current[key];
    if (
      child !== null &&
      typeof child === "object" &&
      Object.keys(child as Record<string, unknown>).length === 0
    ) {
      delete current[key];
    }
  }
}

export function extractFields(
  raw: Record<string, unknown>,
  options: FieldOptions,
): ParsedEntry {
  // Deep-clone raw so we don't mutate the caller's object
  const obj: Record<string, unknown> = JSON.parse(JSON.stringify(raw));

  const message = extractAndDelete(obj, "message") as string | undefined;
  const level = extractAndDelete(obj, "log.level") as string | undefined;
  const timestamp = extractAndDelete(obj, "@timestamp") as string | undefined;
  const logger = extractAndDelete(obj, "log.logger") as string | undefined;
  const pid = extractAndDelete(obj, "process.pid") as number | undefined;
  const errorType = extractAndDelete(obj, "error.type") as string | undefined;
  const errorMessage = extractAndDelete(obj, "error.message") as
    | string
    | undefined;
  const errorStack = extractAndDelete(obj, "error.stack_trace") as
    | string
    | undefined;

  // Flatten remaining fields
  const allExtra = flatten(obj);

  // Build effective exclude set: defaults + user excludes - user includes
  const effectiveExclude = new Set<string>(DEFAULT_EXCLUDE);
  for (const key of options.exclude) {
    effectiveExclude.add(key);
  }
  for (const key of options.include) {
    effectiveExclude.delete(key);
  }

  const extra = allExtra.filter(([key]) => !effectiveExclude.has(key));

  return {
    message,
    level,
    timestamp,
    logger,
    pid,
    errorType,
    errorMessage,
    errorStack,
    extra,
  };
}

export function flatten(
  obj: Record<string, unknown>,
  prefix?: string,
): Array<[string, unknown]> {
  const result: Array<[string, unknown]> = [];

  for (const key of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];

    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      result.push(...flatten(value as Record<string, unknown>, fullKey));
    } else {
      result.push([fullKey, value]);
    }
  }

  result.sort((a, b) => a[0].localeCompare(b[0]));
  return result;
}
