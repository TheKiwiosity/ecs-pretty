import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { startTransform, TransformOptions, passesLevelFilter } from "../src/transform.js";

/**
 * Helper: run startTransform with in-memory streams and capture output.
 * Returns the collected output lines once the input stream ends.
 */
function runTransform(
  inputLines: string[],
  overrides: Partial<TransformOptions> = {},
): Promise<string[]> {
  return new Promise((resolve) => {
    const input = new PassThrough();
    const output = new PassThrough();
    const chunks: Buffer[] = [];

    output.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });

    // Mock formatter: returns a simple representation
    const defaultFormatter = (
      raw: Record<string, unknown>,
      prevTimestamp?: string,
    ): string => {
      const logObj = raw["log"];
      const nestedLevel =
        logObj !== null && typeof logObj === "object" && !Array.isArray(logObj)
          ? (logObj as Record<string, unknown>)["level"]
          : undefined;
      const level = raw["log.level"] ?? nestedLevel ?? "unknown";
      const message = raw["message"] ?? "no-message";
      const prev = prevTimestamp ? ` prev=${prevTimestamp}` : "";
      return `[${level}] ${message}${prev}`;
    };

    const options: TransformOptions = {
      formatter: overrides.formatter ?? defaultFormatter,
      levelFilter: overrides.levelFilter,
      input,
      output,
    };

    startTransform(options);

    // Write all input lines then close
    for (const line of inputLines) {
      input.write(line + "\n");
    }
    input.end();

    // When the output stream finishes receiving data after input closes,
    // collect the results. We listen on input 'end' + a tick for readline to flush.
    input.on("end", () => {
      setTimeout(() => {
        const text = Buffer.concat(chunks).toString("utf-8");
        // Split by newline; the last element after a trailing \n is empty
        const lines = text.split("\n");
        if (lines.length > 0 && lines[lines.length - 1] === "") {
          lines.pop();
        }
        resolve(lines);
      }, 50);
    });
  });
}

describe("startTransform", () => {
  describe("JSON parsing and formatting", () => {
    it("parses valid JSON lines and passes them to the formatter", async () => {
      const input = [
        '{"log.level":"info","message":"hello world","@timestamp":"2026-03-19T10:22:01.003Z"}',
      ];

      const output = await runTransform(input);

      assert.equal(output.length, 1);
      assert.ok(output[0]!.includes("[info]"));
      assert.ok(output[0]!.includes("hello world"));
    });

    it("handles multiple JSON lines", async () => {
      const input = [
        '{"log.level":"info","message":"first"}',
        '{"log.level":"warn","message":"second"}',
      ];

      const output = await runTransform(input);

      assert.equal(output.length, 2);
      assert.ok(output[0]!.includes("first"));
      assert.ok(output[1]!.includes("second"));
    });
  });

  describe("non-JSON passthrough", () => {
    it("passes non-JSON lines through unchanged", async () => {
      const input = [
        "this is not json",
        '{"log.level":"info","message":"valid json"}',
        "another plain text line",
      ];

      const output = await runTransform(input);

      assert.equal(output.length, 3);
      assert.equal(output[0], "this is not json");
      assert.ok(output[1]!.includes("[info]"));
      assert.equal(output[2], "another plain text line");
    });

    it("passes through empty lines", async () => {
      const input = [
        "",
        '{"log.level":"info","message":"test"}',
        "",
      ];

      const output = await runTransform(input);

      assert.equal(output.length, 3);
      assert.equal(output[0], "");
      assert.ok(output[1]!.includes("[info]"));
      assert.equal(output[2], "");
    });

    it("passes through lines that parse to non-objects", async () => {
      const input = [
        '"just a string"',
        "42",
        "[1, 2, 3]",
        "true",
        "null",
      ];

      const output = await runTransform(input);

      assert.equal(output.length, 5);
      assert.equal(output[0], '"just a string"');
      assert.equal(output[1], "42");
      assert.equal(output[2], "[1, 2, 3]");
      assert.equal(output[3], "true");
      assert.equal(output[4], "null");
    });
  });

  describe("level filtering", () => {
    it("filters out levels below the threshold", async () => {
      const input = [
        '{"log.level":"trace","message":"trace msg"}',
        '{"log.level":"debug","message":"debug msg"}',
        '{"log.level":"info","message":"info msg"}',
        '{"log.level":"warn","message":"warn msg"}',
        '{"log.level":"error","message":"error msg"}',
        '{"log.level":"fatal","message":"fatal msg"}',
      ];

      const output = await runTransform(input, { levelFilter: "warn" });

      assert.equal(output.length, 3);
      assert.ok(output[0]!.includes("warn msg"));
      assert.ok(output[1]!.includes("error msg"));
      assert.ok(output[2]!.includes("fatal msg"));
    });

    it("lets through all levels when filter is trace", async () => {
      const input = [
        '{"log.level":"trace","message":"trace msg"}',
        '{"log.level":"debug","message":"debug msg"}',
        '{"log.level":"info","message":"info msg"}',
      ];

      const output = await runTransform(input, { levelFilter: "trace" });

      assert.equal(output.length, 3);
    });

    it("lets through entries with unknown levels", async () => {
      const input = [
        '{"log.level":"custom","message":"custom msg"}',
        '{"log.level":"debug","message":"debug msg"}',
      ];

      const output = await runTransform(input, { levelFilter: "warn" });

      // custom is unknown so passes through; debug is below warn so filtered
      assert.equal(output.length, 1);
      assert.ok(output[0]!.includes("custom msg"));
    });

    it("lets through entries with no level", async () => {
      const input = [
        '{"message":"no level msg"}',
        '{"log.level":"debug","message":"debug msg"}',
      ];

      const output = await runTransform(input, { levelFilter: "error" });

      // no level => passes through; debug < error => filtered
      assert.equal(output.length, 1);
      assert.ok(output[0]!.includes("no level msg"));
    });

    it("does not filter when levelFilter is not set", async () => {
      const input = [
        '{"log.level":"trace","message":"trace msg"}',
        '{"log.level":"fatal","message":"fatal msg"}',
      ];

      const output = await runTransform(input);

      assert.equal(output.length, 2);
    });

    it("handles nested log.level for filtering", async () => {
      const input = [
        '{"log":{"level":"debug"},"message":"nested debug"}',
        '{"log":{"level":"error"},"message":"nested error"}',
      ];

      const output = await runTransform(input, { levelFilter: "warn" });

      assert.equal(output.length, 1);
      assert.ok(output[0]!.includes("nested error"));
    });
  });

  describe("previous timestamp tracking", () => {
    it("passes previous timestamp to formatter for second entry onward", async () => {
      const input = [
        '{"log.level":"info","message":"first","@timestamp":"2026-03-19T10:00:00.000Z"}',
        '{"log.level":"info","message":"second","@timestamp":"2026-03-19T10:00:01.000Z"}',
        '{"log.level":"info","message":"third","@timestamp":"2026-03-19T10:00:03.000Z"}',
      ];

      const output = await runTransform(input);

      // First entry has no prev
      assert.ok(!output[0]!.includes("prev="));
      // Second entry has prev from first
      assert.ok(output[1]!.includes("prev=2026-03-19T10:00:00.000Z"));
      // Third entry has prev from second
      assert.ok(output[2]!.includes("prev=2026-03-19T10:00:01.000Z"));
    });

    it("does not update prevTimestamp when entry has no timestamp", async () => {
      const input = [
        '{"log.level":"info","message":"with ts","@timestamp":"2026-03-19T10:00:00.000Z"}',
        '{"log.level":"info","message":"no ts"}',
        '{"log.level":"info","message":"after no ts","@timestamp":"2026-03-19T10:00:05.000Z"}',
      ];

      const output = await runTransform(input);

      // Third entry's prev should still be the first entry's timestamp
      assert.ok(output[2]!.includes("prev=2026-03-19T10:00:00.000Z"));
    });
  });
});

describe("passesLevelFilter", () => {
  it("returns true when log level is at the minimum", () => {
    assert.equal(passesLevelFilter("warn", "warn"), true);
  });

  it("returns true when log level is above the minimum", () => {
    assert.equal(passesLevelFilter("error", "warn"), true);
    assert.equal(passesLevelFilter("fatal", "info"), true);
  });

  it("returns false when log level is below the minimum", () => {
    assert.equal(passesLevelFilter("debug", "warn"), false);
    assert.equal(passesLevelFilter("trace", "info"), false);
  });

  it("returns true for unknown log levels", () => {
    assert.equal(passesLevelFilter("custom", "warn"), true);
  });

  it("returns true when log level is undefined", () => {
    assert.equal(passesLevelFilter(undefined, "warn"), true);
  });

  it("returns true when min level is unknown", () => {
    assert.equal(passesLevelFilter("debug", "unknown"), true);
  });

  it("is case-insensitive", () => {
    assert.equal(passesLevelFilter("WARN", "warn"), true);
    assert.equal(passesLevelFilter("warn", "WARN"), true);
    assert.equal(passesLevelFilter("DEBUG", "WARN"), false);
  });
});
