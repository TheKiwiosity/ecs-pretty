import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createColors } from "../src/colors.js";

const RESET = "\x1b[0m";

describe("createColors", () => {
  describe("with forceColor: true, noColor: false", () => {
    const colors = createColors({ forceColor: true, noColor: false });

    it("wraps strings with red ANSI codes", () => {
      assert.equal(colors.red("hello"), "\x1b[31mhello" + RESET);
    });

    it("wraps strings with cyan ANSI codes", () => {
      assert.equal(colors.cyan("hello"), "\x1b[36mhello" + RESET);
    });

    it("wraps strings with yellow ANSI codes", () => {
      assert.equal(colors.yellow("hello"), "\x1b[33mhello" + RESET);
    });

    it("wraps strings with dim ANSI codes", () => {
      assert.equal(colors.dim("hello"), "\x1b[2mhello" + RESET);
    });

    it("wraps strings with bold ANSI codes", () => {
      assert.equal(colors.bold("hello"), "\x1b[1mhello" + RESET);
    });

    it("wraps strings with bgRed ANSI codes", () => {
      assert.equal(colors.bgRed("hello"), "\x1b[97;41mhello" + RESET);
    });

    it("has a non-empty reset string", () => {
      assert.equal(colors.reset, RESET);
    });
  });

  describe("with forceColor: false, noColor: true", () => {
    const colors = createColors({ forceColor: false, noColor: true });

    it("red returns input unchanged", () => {
      assert.equal(colors.red("hello"), "hello");
    });

    it("cyan returns input unchanged", () => {
      assert.equal(colors.cyan("hello"), "hello");
    });

    it("yellow returns input unchanged", () => {
      assert.equal(colors.yellow("hello"), "hello");
    });

    it("dim returns input unchanged", () => {
      assert.equal(colors.dim("hello"), "hello");
    });

    it("bold returns input unchanged", () => {
      assert.equal(colors.bold("hello"), "hello");
    });

    it("bgRed returns input unchanged", () => {
      assert.equal(colors.bgRed("hello"), "hello");
    });

    it("has an empty reset string", () => {
      assert.equal(colors.reset, "");
    });

    it("levelColor returns identity for any level", () => {
      const fn = colors.levelColor("info");
      assert.equal(fn("hello"), "hello");
    });
  });

  describe("levelColor", () => {
    const colors = createColors({ forceColor: true, noColor: false });

    it("returns white-on-red wrapper for fatal", () => {
      const fn = colors.levelColor("fatal");
      assert.equal(fn("text"), "\x1b[97;41mtext" + RESET);
    });

    it("returns red wrapper for error", () => {
      const fn = colors.levelColor("error");
      assert.equal(fn("text"), "\x1b[31mtext" + RESET);
    });

    it("returns yellow wrapper for warn", () => {
      const fn = colors.levelColor("warn");
      assert.equal(fn("text"), "\x1b[33mtext" + RESET);
    });

    it("returns cyan wrapper for info", () => {
      const fn = colors.levelColor("info");
      assert.equal(fn("text"), "\x1b[36mtext" + RESET);
    });

    it("returns dim wrapper for debug", () => {
      const fn = colors.levelColor("debug");
      assert.equal(fn("text"), "\x1b[2mtext" + RESET);
    });

    it("returns dim+darkgray wrapper for trace", () => {
      const fn = colors.levelColor("trace");
      assert.equal(fn("text"), "\x1b[2;90mtext" + RESET);
    });

    it("returns identity for unknown level", () => {
      const fn = colors.levelColor("verbose");
      assert.equal(fn("text"), "text");
    });

    it("is case-insensitive", () => {
      const fn = colors.levelColor("INFO");
      assert.equal(fn("text"), "\x1b[36mtext" + RESET);
    });
  });
});
