import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createTimestampFormatter } from "../src/timestamp.js";

describe("createTimestampFormatter", () => {
  const iso = "2026-03-19T10:22:01.003Z";
  const iso2 = "2026-03-19T10:22:03.300Z";

  describe("time format", () => {
    const fmt = createTimestampFormatter("time");

    it("extracts HH:mm:ss.SSS from an ISO string", () => {
      assert.equal(fmt(iso), "10:22:01.003");
    });

    it("handles a different timestamp", () => {
      assert.equal(fmt("2026-01-01T00:00:00.000Z"), "00:00:00.000");
    });

    it("returns empty string for empty input", () => {
      assert.equal(fmt(""), "");
    });

    it("returns empty string for invalid input", () => {
      assert.equal(fmt("not-a-date"), "");
    });

    it("returns empty string for undefined-like input", () => {
      assert.equal(fmt(undefined as unknown as string), "");
    });

    it("returns empty string for null-like input", () => {
      assert.equal(fmt(null as unknown as string), "");
    });
  });

  describe("short format", () => {
    const fmt = createTimestampFormatter("short");

    it("extracts HH:mm:ss from an ISO string", () => {
      assert.equal(fmt(iso), "10:22:01");
    });

    it("handles midnight", () => {
      assert.equal(fmt("2026-12-31T23:59:59.999Z"), "23:59:59");
    });

    it("returns empty string for invalid input", () => {
      assert.equal(fmt("bad"), "");
    });
  });

  describe("iso format", () => {
    const fmt = createTimestampFormatter("iso");

    it("returns the ISO string unchanged", () => {
      assert.equal(fmt(iso), "2026-03-19T10:22:01.003Z");
    });

    it("returns empty string for empty input", () => {
      assert.equal(fmt(""), "");
    });

    it("returns empty string for null-like input", () => {
      assert.equal(fmt(null as unknown as string), "");
    });

    it("returns empty string for undefined-like input", () => {
      assert.equal(fmt(undefined as unknown as string), "");
    });
  });

  describe("relative format", () => {
    const fmt = createTimestampFormatter("relative");

    it("computes delta between two timestamps", () => {
      // iso2 - iso = 2.297s → "+2.3s"
      assert.equal(fmt(iso2, iso), "+2.3s");
    });

    it("shows millisecond delta for small differences", () => {
      const a = "2026-03-19T10:22:01.000Z";
      const b = "2026-03-19T10:22:01.150Z";
      assert.equal(fmt(b, a), "+150ms");
    });

    it("shows zero delta", () => {
      assert.equal(fmt(iso, iso), "+0ms");
    });

    it("shows minute delta", () => {
      const a = "2026-03-19T10:00:00.000Z";
      const b = "2026-03-19T10:01:30.000Z";
      assert.equal(fmt(b, a), "+1m30s");
    });

    it("shows hour delta", () => {
      const a = "2026-03-19T10:00:00.000Z";
      const b = "2026-03-19T12:05:00.000Z";
      assert.equal(fmt(b, a), "+2h5m");
    });

    it("shows exact minute without seconds", () => {
      const a = "2026-03-19T10:00:00.000Z";
      const b = "2026-03-19T10:02:00.000Z";
      assert.equal(fmt(b, a), "+2m");
    });

    it("shows exact hour without minutes", () => {
      const a = "2026-03-19T10:00:00.000Z";
      const b = "2026-03-19T11:00:00.000Z";
      assert.equal(fmt(b, a), "+1h");
    });

    it("shows exact seconds without decimal", () => {
      const a = "2026-03-19T10:00:00.000Z";
      const b = "2026-03-19T10:00:05.000Z";
      assert.equal(fmt(b, a), "+5s");
    });

    it("falls back to time format when no previous timestamp", () => {
      assert.equal(fmt(iso), "10:22:01.003");
      assert.equal(fmt(iso, undefined), "10:22:01.003");
    });

    it("falls back to time format when previous timestamp is empty", () => {
      assert.equal(fmt(iso, ""), "10:22:01.003");
    });

    it("returns empty string for invalid current timestamp", () => {
      assert.equal(fmt("bad"), "");
      assert.equal(fmt(""), "");
    });

    it("falls back to time format when previous is invalid", () => {
      assert.equal(fmt(iso, "not-a-date"), "10:22:01.003");
    });
  });
});
