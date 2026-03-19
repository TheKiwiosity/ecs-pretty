import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createSeparator } from "../src/separator.js";
import { createColors } from "../src/colors.js";

const noColors = createColors({ forceColor: false, noColor: true });
const withColors = createColors({ forceColor: true, noColor: false });

describe("createSeparator", () => {
  describe("style characters", () => {
    it("heavy style uses U+2501 (━)", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.ok(result.includes("\u2501"));
      assert.ok(!result.includes("\u2500"));
      assert.ok(!result.includes("\u2550"));
    });

    it("line style uses U+2500 (─)", () => {
      const sep = createSeparator({ style: "line", width: 40, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.ok(result.includes("\u2500"));
      assert.ok(!result.includes("\u2501"));
      assert.ok(!result.includes("\u2550"));
    });

    it("double style uses U+2550 (═)", () => {
      const sep = createSeparator({ style: "double", width: 40, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.ok(result.includes("\u2550"));
      assert.ok(!result.includes("\u2501"));
      assert.ok(!result.includes("\u2500"));
    });
  });

  describe("output width", () => {
    it("fills to specified width for heavy style", () => {
      const sep = createSeparator({ style: "heavy", width: 60, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.equal(result.length, 60);
    });

    it("fills to specified width for line style", () => {
      const sep = createSeparator({ style: "line", width: 80, colors: noColors });
      const result = sep("warn", "10:22:01.003");
      assert.equal(result.length, 80);
    });

    it("fills to specified width for double style", () => {
      const sep = createSeparator({ style: "double", width: 50, colors: noColors });
      const result = sep("error", "10:22:01.003");
      assert.equal(result.length, 50);
    });
  });

  describe("level badge and timestamp", () => {
    it("embeds level badge in uppercase", () => {
      const sep = createSeparator({ style: "heavy", width: 60, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.ok(result.includes("INFO"));
    });

    it("embeds timestamp", () => {
      const sep = createSeparator({ style: "heavy", width: 60, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.ok(result.includes("10:22:01.003"));
    });

    it("formats as: char char SPACE LEVEL SPACE char char SPACE timestamp SPACE padding", () => {
      const sep = createSeparator({ style: "heavy", width: 60, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.ok(result.startsWith("\u2501\u2501 INFO \u2501\u2501 10:22:01.003 "));
    });
  });

  describe("blank style", () => {
    it("returns an empty line (newline character)", () => {
      const sep = createSeparator({ style: "blank", width: 80, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.equal(result, "\n");
    });
  });

  describe("none style", () => {
    it("returns an empty string", () => {
      const sep = createSeparator({ style: "none", width: 80, colors: noColors });
      const result = sep("info", "10:22:01.003");
      assert.equal(result, "");
    });
  });

  describe("missing level", () => {
    it("omits badge and fills with separator char", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: noColors });
      const result = sep("", "10:22:01.003");
      // Should not contain badge pattern, just timestamp and fill
      assert.ok(!result.includes(" \u2501\u2501 \u2501\u2501 "));
      assert.ok(result.includes("10:22:01.003"));
      assert.equal(result.length, 40);
    });

    it("fills entirely with separator char when both level and timestamp are missing", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: noColors });
      const result = sep("", "");
      assert.equal(result, "\u2501".repeat(40));
      assert.equal(result.length, 40);
    });
  });

  describe("missing timestamp", () => {
    it("omits timestamp portion but includes level badge", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: noColors });
      const result = sep("info", "");
      assert.ok(result.includes("INFO"));
      assert.equal(result.length, 40);
      assert.ok(result.startsWith("\u2501\u2501 INFO \u2501\u2501 "));
    });
  });

  describe("width smaller than inner text", () => {
    it("returns inner text without padding when width is too small", () => {
      const sep = createSeparator({ style: "heavy", width: 5, colors: noColors });
      const result = sep("info", "10:22:01.003");
      // Inner text: "━━ INFO ━━ 10:22:01.003 " which is longer than 5
      assert.ok(result.includes("INFO"));
      assert.ok(result.includes("10:22:01.003"));
    });
  });

  describe("color application", () => {
    it("applies level color to the entire separator line", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: withColors });
      const result = sep("info", "10:22:01.003");
      // Cyan for info: \x1b[36m ... \x1b[0m
      assert.ok(result.startsWith("\x1b[36m"));
      assert.ok(result.endsWith("\x1b[0m"));
    });

    it("applies red color for error level", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: withColors });
      const result = sep("error", "10:22:01.003");
      assert.ok(result.startsWith("\x1b[31m"));
      assert.ok(result.endsWith("\x1b[0m"));
    });

    it("applies yellow color for warn level", () => {
      const sep = createSeparator({ style: "line", width: 40, colors: withColors });
      const result = sep("warn", "10:22:01.003");
      assert.ok(result.startsWith("\x1b[33m"));
      assert.ok(result.endsWith("\x1b[0m"));
    });

    it("applies no color wrapping for unknown level with colors enabled", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: withColors });
      const result = sep("unknown", "10:22:01.003");
      // Unknown level returns identity, so no ANSI codes
      assert.ok(!result.startsWith("\x1b["));
    });

    it("no ANSI codes when colors are disabled", () => {
      const sep = createSeparator({ style: "heavy", width: 40, colors: noColors });
      const result = sep("error", "10:22:01.003");
      assert.ok(!result.includes("\x1b["));
    });
  });
});
