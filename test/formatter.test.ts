import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFormatter } from "../src/formatter.js";
import { createColors } from "../src/colors.js";
import { createSeparator } from "../src/separator.js";
import { createTimestampFormatter } from "../src/timestamp.js";

// Use no-color mode for assertion simplicity
const noColors = createColors({ forceColor: false, noColor: true });
const withColors = createColors({ forceColor: true, noColor: false });

function makeFormatter(overrides: {
  colors?: ReturnType<typeof createColors>;
  separatorStyle?: "heavy" | "line" | "double" | "blank" | "none";
  timestampFormat?: "time" | "short" | "iso" | "relative";
  exclude?: Set<string>;
  include?: Set<string>;
} = {}) {
  const colors = overrides.colors ?? noColors;
  return createFormatter({
    colors,
    separator: createSeparator({
      style: overrides.separatorStyle ?? "heavy",
      width: 60,
      colors,
    }),
    formatTimestamp: createTimestampFormatter(overrides.timestampFormat ?? "time"),
    exclude: overrides.exclude ?? new Set<string>(),
    include: overrides.include ?? new Set<string>(),
  });
}

describe("createFormatter", () => {
  describe("full output with all fields present", () => {
    it("produces correct output for a complete ECS log entry", () => {
      const format = makeFormatter();
      const raw = {
        "@timestamp": "2026-03-19T10:22:01.003Z",
        "log.level": "info",
        message: "Request completed",
        "log.logger": "http.server",
        "process.pid": 4821,
        "http.request.method": "GET",
        "url.path": "/api/health",
        "http.response.status_code": 200,
        "event.duration": 12340000,
        "ecs.version": "8.11.0",
      };

      const result = format(raw);
      const lines = result.split("\n");

      // Line 0: blank line
      assert.equal(lines[0], "");

      // Line 1: separator with INFO and timestamp
      assert.ok(lines[1]!.includes("INFO"));
      assert.ok(lines[1]!.includes("10:22:01.003"));

      // Line 2: bold message, indented 2 spaces
      assert.equal(lines[2], "  Request completed");

      // Line 3: metadata line with logger and pid
      assert.equal(lines[3], "  logger: http.server  pid: 4821");

      // Lines 4+: extra fields (sorted alphabetically, ecs.version excluded)
      assert.equal(lines[4], "  event.duration: 12340000");
      assert.equal(lines[5], "  http.request.method: GET");
      assert.equal(lines[6], "  http.response.status_code: 200");
      assert.equal(lines[7], "  url.path: /api/health");
    });
  });

  describe("missing optional fields", () => {
    it("skips message line when no message", () => {
      const format = makeFormatter();
      const raw = {
        "log.level": "info",
        "@timestamp": "2026-03-19T10:22:01.003Z",
      };

      const result = format(raw);
      const lines = result.split("\n");

      // blank line, separator — no message line, no metadata, no extras
      assert.equal(lines[0], "");
      assert.ok(lines[1]!.includes("INFO"));
      assert.equal(lines.length, 2);
    });

    it("skips metadata line when no logger and no pid", () => {
      const format = makeFormatter();
      const raw = {
        message: "hello",
        "log.level": "info",
        "@timestamp": "2026-03-19T10:22:01.003Z",
      };

      const result = format(raw);
      // Should not contain "logger:" or "pid:"
      assert.ok(!result.includes("logger:"));
      assert.ok(!result.includes("pid:"));
    });

    it("shows logger without pid when only logger is present", () => {
      const format = makeFormatter();
      const raw = {
        message: "hello",
        "log.level": "info",
        "@timestamp": "2026-03-19T10:22:01.003Z",
        "log.logger": "app",
      };

      const result = format(raw);
      assert.ok(result.includes("  logger: app"));
      assert.ok(!result.includes("pid:"));
    });

    it("shows pid without logger when only pid is present", () => {
      const format = makeFormatter();
      const raw = {
        message: "hello",
        "log.level": "info",
        "@timestamp": "2026-03-19T10:22:01.003Z",
        "process.pid": 1234,
      };

      const result = format(raw);
      assert.ok(result.includes("  pid: 1234"));
      assert.ok(!result.includes("logger:"));
    });

    it("skips extra fields section when no extras", () => {
      const format = makeFormatter();
      const raw = {
        message: "hello",
        "log.level": "info",
        "@timestamp": "2026-03-19T10:22:01.003Z",
        "ecs.version": "8.11.0",
      };

      const result = format(raw);
      const lines = result.split("\n");
      // blank, separator, message — no more
      assert.equal(lines.length, 3);
    });

    it("handles completely empty input object", () => {
      const format = makeFormatter();
      const raw = {};

      const result = format(raw);
      const lines = result.split("\n");
      // blank line + separator (with empty level/timestamp)
      assert.equal(lines[0], "");
      // Should not crash
      assert.ok(lines.length >= 1);
    });

    it("handles missing timestamp gracefully", () => {
      const format = makeFormatter();
      const raw = {
        "log.level": "warn",
        message: "no timestamp",
      };

      const result = format(raw);
      assert.ok(result.includes("WARN"));
      assert.ok(result.includes("no timestamp"));
    });

    it("handles missing level gracefully", () => {
      const format = makeFormatter();
      const raw = {
        "@timestamp": "2026-03-19T10:22:01.003Z",
        message: "no level",
      };

      const result = format(raw);
      assert.ok(result.includes("no level"));
      assert.ok(result.includes("10:22:01.003"));
    });
  });

  describe("error entry with stack trace", () => {
    it("prints stack trace preserving newlines", () => {
      const format = makeFormatter();
      const raw = {
        "@timestamp": "2026-03-19T10:22:03.017Z",
        "log.level": "error",
        message: "Failed to connect to database",
        "log.logger": "db.pool",
        "process.pid": 4821,
        "error.type": "ConnectionError",
        "error.stack_trace":
          "ConnectionError: ECONNREFUSED 127.0.0.1:5432\n    at Pool.connect (src/db/pool.js:42:11)\n    at async Handler.getUser (src/handlers/user.js:18:5)",
      };

      const result = format(raw);

      // Stack trace lines should be present
      assert.ok(result.includes("ConnectionError: ECONNREFUSED 127.0.0.1:5432"));
      assert.ok(result.includes("at Pool.connect (src/db/pool.js:42:11)"));
      assert.ok(result.includes("at async Handler.getUser (src/handlers/user.js:18:5)"));

      // error.type should appear as an extra field
      assert.ok(result.includes("error.type:"));
      assert.ok(result.includes("ConnectionError"));
    });

    it("applies level color to stack trace lines when colors enabled", () => {
      const format = makeFormatter({ colors: withColors });
      const raw = {
        "log.level": "error",
        message: "boom",
        "error.stack_trace": "Error: boom\n    at foo.js:1",
      };

      const result = format(raw);
      // Red ANSI code for error level
      assert.ok(result.includes("\x1b[31m"));
      assert.ok(result.includes("Error: boom"));
      assert.ok(result.includes("at foo.js:1"));
    });

    it("skips stack section when no error.stack_trace", () => {
      const format = makeFormatter();
      const raw = {
        "log.level": "error",
        message: "an error without stack",
        "error.type": "SomeError",
      };

      const result = format(raw);
      assert.ok(result.includes("an error without stack"));
      assert.ok(result.includes("error.type:"));
      // No stack lines beyond the extra fields
      const lines = result.split("\n");
      const stackRelatedLines = lines.filter((l) => l.includes("    at "));
      assert.equal(stackRelatedLines.length, 0);
    });
  });

  describe("extra fields are sorted and formatted", () => {
    it("sorts extra fields alphabetically", () => {
      const format = makeFormatter();
      const raw = {
        message: "test",
        "log.level": "info",
        zebra: "last",
        alpha: "first",
        middle: "mid",
      };

      const result = format(raw);
      const lines = result.split("\n");

      // Find the extra field lines (after blank, separator, message)
      const extraLines = lines.filter((l) => l.match(/^\s{2}\S.*:\s/));
      // Filter out metadata
      const fieldLines = extraLines.filter(
        (l) => !l.includes("logger:") && !l.includes("pid:"),
      );

      assert.ok(fieldLines.length === 3);
      assert.ok(fieldLines[0]!.includes("alpha:"));
      assert.ok(fieldLines[1]!.includes("middle:"));
      assert.ok(fieldLines[2]!.includes("zebra:"));
    });

    it("formats nested objects with dot notation", () => {
      const format = makeFormatter();
      const raw = {
        message: "test",
        http: { request: { method: "POST" }, response: { status_code: 201 } },
      };

      const result = format(raw);
      assert.ok(result.includes("http.request.method: POST"));
      assert.ok(result.includes("http.response.status_code: 201"));
    });
  });

  describe("array formatting", () => {
    it("formats short arrays inline", () => {
      const format = makeFormatter();
      const raw = {
        message: "test",
        tags: ["web", "api"],
      };

      const result = format(raw);
      assert.ok(result.includes("tags: [web, api]"));
    });

    it("formats long arrays one-per-line", () => {
      const format = makeFormatter();
      const longItems = Array.from({ length: 20 }, (_, i) => `item-with-long-name-${i}`);
      const raw = {
        message: "test",
        tags: longItems,
      };

      const result = format(raw);
      // The inline version would be way over 60 chars, so it should be multiline
      assert.ok(result.includes("tags:"));
      assert.ok(result.includes("item-with-long-name-0"));
      assert.ok(result.includes("item-with-long-name-19"));
    });
  });

  describe("previous timestamp support", () => {
    it("passes prevTimestamp through for relative formatting", () => {
      const format = makeFormatter({ timestampFormat: "relative" });
      const raw = {
        "@timestamp": "2026-03-19T10:22:03.000Z",
        "log.level": "info",
        message: "second entry",
      };

      const result = format(raw, "2026-03-19T10:22:01.000Z");
      // Should show a relative delta: +2s
      assert.ok(result.includes("+2s"));
    });
  });

  describe("separator styles", () => {
    it("uses none separator to produce no separator line", () => {
      const format = makeFormatter({ separatorStyle: "none" });
      const raw = {
        "log.level": "info",
        message: "no separator",
      };

      const result = format(raw);
      // Should not contain separator chars
      assert.ok(!result.includes("\u2501"));
      assert.ok(result.includes("no separator"));
    });
  });

  describe("exclude and include options", () => {
    it("excludes specified fields", () => {
      const format = makeFormatter({ exclude: new Set(["custom.field"]) });
      const raw = {
        message: "test",
        "custom.field": "hidden",
        "other.field": "shown",
      };

      const result = format(raw);
      assert.ok(!result.includes("custom.field:"));
      assert.ok(result.includes("other.field:"));
    });

    it("include overrides default ecs.version exclusion", () => {
      const format = makeFormatter({ include: new Set(["ecs.version"]) });
      const raw = {
        message: "test",
        "ecs.version": "8.11.0",
      };

      const result = format(raw);
      assert.ok(result.includes("ecs.version:"));
      assert.ok(result.includes("8.11.0"));
    });
  });
});
