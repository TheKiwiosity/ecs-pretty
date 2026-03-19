import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// When compiled, __dirname is dist/test/, so go up one level to dist/, then into bin/
const CLI_PATH = join(__dirname, "..", "bin", "ecs-pretty.js");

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
      { timeout: 5000 },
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

describe("CLI: ecs-pretty", () => {
  describe("--help", () => {
    it("prints usage text and exits 0", async () => {
      const result = await runCli(["--help"]);
      assert.equal(result.code, 0);
      assert.ok(result.stdout.includes("Usage: ecs-pretty"));
      assert.ok(result.stdout.includes("--no-color"));
      assert.ok(result.stdout.includes("--separator"));
      assert.ok(result.stdout.includes("--timestamp-format"));
    });

    it("prints usage text with -h shorthand", async () => {
      const result = await runCli(["-h"]);
      assert.equal(result.code, 0);
      assert.ok(result.stdout.includes("Usage: ecs-pretty"));
    });
  });

  describe("--version", () => {
    it("prints version and exits 0", async () => {
      const result = await runCli(["--version"]);
      assert.equal(result.code, 0);
      // Version should be a semver-like string
      assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+/);
    });

    it("prints version with -v shorthand", async () => {
      const result = await runCli(["-v"]);
      assert.equal(result.code, 0);
      assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+/);
    });
  });

  describe("basic NDJSON formatting", () => {
    it("produces formatted output from piped NDJSON", async () => {
      const input =
        '{"message":"hello world","log.level":"info","@timestamp":"2026-03-19T10:22:01.003Z"}\n';
      const result = await runCli(["--no-color"], input);
      assert.equal(result.code, 0);
      // Should contain the message
      assert.ok(
        result.stdout.includes("hello world"),
        `Expected stdout to contain "hello world", got: ${result.stdout}`,
      );
      // Should contain the level in the separator
      assert.ok(
        result.stdout.includes("INFO"),
        `Expected stdout to contain "INFO", got: ${result.stdout}`,
      );
    });

    it("passes through non-JSON lines unchanged", async () => {
      const input = "this is plain text\n";
      const result = await runCli(["--no-color"], input);
      assert.equal(result.code, 0);
      assert.ok(result.stdout.includes("this is plain text"));
    });

    it("handles multiple lines of mixed content", async () => {
      const lines = [
        '{"message":"first","log.level":"info"}',
        "plain text line",
        '{"message":"second","log.level":"error"}',
        "",
      ].join("\n");
      const result = await runCli(["--no-color"], lines);
      assert.equal(result.code, 0);
      assert.ok(result.stdout.includes("first"));
      assert.ok(result.stdout.includes("plain text line"));
      assert.ok(result.stdout.includes("second"));
    });
  });

  describe("--no-color", () => {
    it("produces output without ANSI escape codes", async () => {
      const input =
        '{"message":"no colors please","log.level":"error","@timestamp":"2026-03-19T10:22:01.003Z"}\n';
      const result = await runCli(["--no-color"], input);
      assert.equal(result.code, 0);
      // ANSI escape codes start with \x1b[
      const hasAnsi = /\x1b\[/.test(result.stdout);
      assert.equal(
        hasAnsi,
        false,
        `Expected no ANSI codes in output, got: ${JSON.stringify(result.stdout)}`,
      );
      assert.ok(result.stdout.includes("no colors please"));
    });
  });

  describe("flag acceptance", () => {
    it("accepts --separator flag", async () => {
      const input = '{"message":"test","log.level":"info"}\n';
      const result = await runCli(["--no-color", "--separator", "line"], input);
      assert.equal(result.code, 0);
      assert.ok(result.stdout.includes("test"));
    });

    it("accepts --timestamp-format flag", async () => {
      const input =
        '{"message":"test","log.level":"info","@timestamp":"2026-03-19T10:22:01.003Z"}\n';
      const result = await runCli(
        ["--no-color", "--timestamp-format", "iso"],
        input,
      );
      assert.equal(result.code, 0);
      assert.ok(result.stdout.includes("2026-03-19T10:22:01.003Z"));
    });

    it("accepts --include-fields flag", async () => {
      const input =
        '{"message":"test","log.level":"info","ecs.version":"8.11.0"}\n';
      const result = await runCli(
        ["--no-color", "--include-fields", "ecs.version"],
        input,
      );
      assert.equal(result.code, 0);
      // ecs.version is excluded by default, but --include-fields should override
      assert.ok(
        result.stdout.includes("ecs.version"),
        `Expected ecs.version to be included, got: ${result.stdout}`,
      );
    });

    it("accepts --exclude-fields flag", async () => {
      const input =
        '{"message":"test","log.level":"info","custom.field":"val"}\n';
      const result = await runCli(
        ["--no-color", "--exclude-fields", "custom.field"],
        input,
      );
      assert.equal(result.code, 0);
      assert.ok(
        !result.stdout.includes("custom.field"),
        `Expected custom.field to be excluded, got: ${result.stdout}`,
      );
    });

    it("accepts --level-filter flag", async () => {
      const lines = [
        '{"message":"debug msg","log.level":"debug"}',
        '{"message":"error msg","log.level":"error"}',
        "",
      ].join("\n");
      const result = await runCli(
        ["--no-color", "--level-filter", "warn"],
        lines,
      );
      assert.equal(result.code, 0);
      assert.ok(!result.stdout.includes("debug msg"));
      assert.ok(result.stdout.includes("error msg"));
    });
  });
});
