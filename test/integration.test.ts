import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, "..", "bin", "ecs-pretty.js");
const FIXTURES_DIR = join(__dirname, "..", "..", "test", "fixtures");

const BASIC_FIXTURE = readFileSync(join(FIXTURES_DIR, "basic.ndjson"), "utf-8");
const EDGE_FIXTURE = readFileSync(
  join(FIXTURES_DIR, "edge-cases.ndjson"),
  "utf-8",
);

/**
 * Run the CLI binary with the given args and optional stdin input.
 * Returns { stdout, stderr, code }.
 */
function runCli(
  args: string[] = [],
  stdinInput?: string,
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    const child = execFile(
      process.execPath,
      [CLI_PATH, ...args],
      { timeout: 10000 },
      (error, stdout, stderr) => {
        resolve({
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          code: error ? (error as { code?: number }).code ?? 1 : 0,
        });
      },
    );

    if (stdinInput !== undefined && child.stdin) {
      child.stdin.write(stdinInput);
      child.stdin.end();
    }
  });
}

describe("Integration: basic.ndjson", () => {
  it("processes all entries without error (exit code 0)", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);
    assert.equal(result.code, 0);
    assert.equal(result.stderr, "");
  });

  it("produces separator + message + fields for each entry", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);

    // All 6 log levels should appear as separator badges
    assert.ok(result.stdout.includes("TRACE"), "missing TRACE separator");
    assert.ok(result.stdout.includes("DEBUG"), "missing DEBUG separator");
    assert.ok(result.stdout.includes("INFO"), "missing INFO separator");
    assert.ok(result.stdout.includes("WARN"), "missing WARN separator");
    assert.ok(result.stdout.includes("ERROR"), "missing ERROR separator");
    assert.ok(result.stdout.includes("FATAL"), "missing FATAL separator");

    // All messages should appear
    assert.ok(result.stdout.includes("Entering function getUser"));
    assert.ok(result.stdout.includes("Cache miss for key user:42"));
    assert.ok(result.stdout.includes("Request completed successfully"));
    assert.ok(result.stdout.includes("Slow query detected"));
    assert.ok(result.stdout.includes("Failed to connect to database"));
    assert.ok(
      result.stdout.includes("Unrecoverable error"),
      "missing fatal message",
    );
  });

  it("renders nested ECS fields with dot-notation", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);

    assert.ok(
      result.stdout.includes("http.request.method:"),
      "missing http.request.method field",
    );
    assert.ok(
      result.stdout.includes("url.path:"),
      "missing url.path field",
    );
    assert.ok(
      result.stdout.includes("http.response.status_code:"),
      "missing http.response.status_code field",
    );
    assert.ok(
      result.stdout.includes("event.duration:"),
      "missing event.duration field",
    );
  });

  it("renders logger and pid metadata", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);

    assert.ok(
      result.stdout.includes("logger: http.server"),
      "missing logger metadata",
    );
    assert.ok(
      result.stdout.includes("pid: 4821"),
      "missing pid metadata",
    );
  });

  it("excludes ecs.version by default", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);

    // ecs.version should not appear as a field key in the output
    assert.ok(
      !result.stdout.includes("ecs.version:"),
      "ecs.version should be excluded by default",
    );
  });
});

describe("Integration: edge-cases.ndjson", () => {
  it("processes all entries without error (exit code 0)", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.equal(result.code, 0);
    assert.equal(result.stderr, "");
  });

  it("passes through plain text lines unchanged", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.ok(
      result.stdout.includes("This is a plain text line that is not JSON"),
      "plain text should pass through unchanged",
    );
  });

  it("handles empty lines without crashing", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.equal(result.code, 0);
  });

  it("handles JSON with no message field", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    // The entry with no message still produces a separator with INFO
    // and renders the http.request.method field
    assert.ok(
      result.stdout.includes("http.request.method:"),
      "no-message entry should still show fields",
    );
  });

  it("handles JSON with no log.level field", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.ok(
      result.stdout.includes("No level here"),
      "no-level entry should still render its message",
    );
  });

  it("handles JSON with no @timestamp field", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.ok(
      result.stdout.includes("No timestamp here"),
      "no-timestamp entry should still render its message",
    );
  });

  it("handles minimal JSON: {}", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    // The empty object should not crash and should produce at least a separator
    assert.equal(result.code, 0);
  });

  it("renders deeply nested objects with dot notation", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.ok(
      result.stdout.includes("a.b.c.d:") &&
        result.stdout.includes("deep-value"),
      "deeply nested field should be flattened to dot notation",
    );
  });

  it("renders array values", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.ok(
      result.stdout.includes("tags:") &&
        result.stdout.includes("web"),
      "array field should render with its values",
    );
  });

  it("handles very long string values", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.ok(
      result.stdout.includes("Lorem ipsum dolor sit amet"),
      "long string value should be present in output",
    );
  });
});

describe("Integration: --no-color", () => {
  it("produces no ANSI escape codes", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);
    const hasAnsi = /\x1b\[/.test(result.stdout);
    assert.equal(
      hasAnsi,
      false,
      `Expected no ANSI codes, got: ${JSON.stringify(result.stdout.slice(0, 200))}`,
    );
  });
});

describe("Integration: --separator line", () => {
  it("uses light box-drawing character instead of heavy", async () => {
    const result = await runCli(
      ["--no-color", "--separator", "line"],
      BASIC_FIXTURE,
    );
    assert.equal(result.code, 0);
    // Light horizontal: U+2500 (─)
    assert.ok(
      result.stdout.includes("\u2500"),
      "expected light box-drawing char (─) for --separator line",
    );
    // Should NOT contain heavy horizontal: U+2501 (━)
    assert.ok(
      !result.stdout.includes("\u2501"),
      "should not contain heavy box-drawing char (━) with --separator line",
    );
  });
});

describe("Integration: --separator none", () => {
  it("produces no separator lines", async () => {
    const result = await runCli(
      ["--no-color", "--separator", "none"],
      BASIC_FIXTURE,
    );
    assert.equal(result.code, 0);
    // No box-drawing characters at all
    assert.ok(!result.stdout.includes("\u2501"), "no heavy separator");
    assert.ok(!result.stdout.includes("\u2500"), "no light separator");
    assert.ok(!result.stdout.includes("\u2550"), "no double separator");
    // Messages should still appear
    assert.ok(result.stdout.includes("Request completed successfully"));
  });
});

describe("Integration: --timestamp-format iso", () => {
  it("renders full ISO 8601 timestamps", async () => {
    const result = await runCli(
      ["--no-color", "--timestamp-format", "iso"],
      BASIC_FIXTURE,
    );
    assert.equal(result.code, 0);
    assert.ok(
      result.stdout.includes("2026-03-19T10:22:01.003Z"),
      "expected full ISO timestamp in output",
    );
  });
});

describe("Integration: --level-filter warn", () => {
  it("shows only warn/error/fatal entries", async () => {
    const result = await runCli(
      ["--no-color", "--level-filter", "warn"],
      BASIC_FIXTURE,
    );
    assert.equal(result.code, 0);

    // trace, debug, info messages should NOT appear
    assert.ok(
      !result.stdout.includes("Entering function getUser"),
      "trace message should be filtered out",
    );
    assert.ok(
      !result.stdout.includes("Cache miss for key user:42"),
      "debug message should be filtered out",
    );
    assert.ok(
      !result.stdout.includes("Request completed successfully"),
      "info message should be filtered out",
    );

    // warn, error, fatal messages SHOULD appear
    assert.ok(
      result.stdout.includes("Slow query detected"),
      "warn message should pass through",
    );
    assert.ok(
      result.stdout.includes("Failed to connect to database"),
      "error message should pass through",
    );
    assert.ok(
      result.stdout.includes("Unrecoverable error"),
      "fatal message should pass through",
    );
  });
});

describe("Integration: --exclude-fields", () => {
  it("omits specified fields from output", async () => {
    const result = await runCli(
      ["--no-color", "--exclude-fields", "event.duration,url.path"],
      BASIC_FIXTURE,
    );
    assert.equal(result.code, 0);

    assert.ok(
      !result.stdout.includes("event.duration:"),
      "event.duration should be excluded",
    );
    assert.ok(
      !result.stdout.includes("url.path:"),
      "url.path should be excluded",
    );

    // Other fields should still be present
    assert.ok(
      result.stdout.includes("http.request.method:"),
      "http.request.method should still show",
    );
  });
});

describe("Integration: error stack rendering", () => {
  it("preserves multiline stack traces", async () => {
    const result = await runCli(["--no-color"], BASIC_FIXTURE);
    assert.equal(result.code, 0);

    // Stack trace lines should be present in the output
    assert.ok(
      result.stdout.includes(
        "ConnectionError: ECONNREFUSED 127.0.0.1:5432",
      ),
      "first line of stack trace should appear",
    );
    assert.ok(
      result.stdout.includes("at Pool.connect (src/db/pool.js:42:11)"),
      "second line of stack trace should appear",
    );
    assert.ok(
      result.stdout.includes(
        "at async Handler.getUser (src/handlers/user.js:18:5)",
      ),
      "third line of stack trace should appear",
    );
  });

  it("renders edge-case multiline stack trace", async () => {
    const result = await runCli(["--no-color"], EDGE_FIXTURE);
    assert.equal(result.code, 0);

    assert.ok(
      result.stdout.includes("Error: Something broke"),
      "stack trace first line from edge-cases",
    );
    assert.ok(
      result.stdout.includes("at Object.<anonymous> (src/index.js:10:9)"),
      "stack trace inner line from edge-cases",
    );
  });
});

describe("Integration: empty/minimal JSON", () => {
  it("does not crash on empty JSON object", async () => {
    const result = await runCli(["--no-color"], "{}\n");
    assert.equal(result.code, 0);
    // Should produce some output (at least a blank line and separator)
    assert.ok(result.stdout.length > 0, "should produce some output for {}");
  });

  it("does not crash on empty input", async () => {
    const result = await runCli(["--no-color"], "");
    assert.equal(result.code, 0);
  });

  it("does not crash on only newlines", async () => {
    const result = await runCli(["--no-color"], "\n\n\n");
    assert.equal(result.code, 0);
  });
});
