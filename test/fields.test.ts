import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractFields, flatten } from "../src/fields.js";

describe("flatten", () => {
  it("flattens nested objects to dot-notation pairs", () => {
    const obj = { http: { request: { method: "GET" } } };
    const result = flatten(obj);
    assert.deepEqual(result, [["http.request.method", "GET"]]);
  });

  it("keeps arrays as values, not flattened further", () => {
    const obj = { tags: ["web", "api"] };
    const result = flatten(obj);
    assert.deepEqual(result, [["tags", ["web", "api"]]]);
  });

  it("handles mixed types (string, number, boolean, null, array, nested)", () => {
    const obj = {
      name: "test",
      count: 42,
      active: true,
      empty: null,
      tags: [1, 2],
      nested: { deep: "value" },
    };
    const result = flatten(obj);
    assert.deepEqual(result, [
      ["active", true],
      ["count", 42],
      ["empty", null],
      ["name", "test"],
      ["nested.deep", "value"],
      ["tags", [1, 2]],
    ]);
  });

  it("sorts output alphabetically by key", () => {
    const obj = { z: 1, a: 2, m: 3 };
    const result = flatten(obj);
    assert.deepEqual(result, [
      ["a", 2],
      ["m", 3],
      ["z", 1],
    ]);
  });

  it("uses prefix when provided", () => {
    const obj = { method: "GET" };
    const result = flatten(obj, "http.request");
    assert.deepEqual(result, [["http.request.method", "GET"]]);
  });

  it("returns empty array for empty object", () => {
    const result = flatten({});
    assert.deepEqual(result, []);
  });

  it("handles deeply nested objects", () => {
    const obj = { a: { b: { c: { d: "deep" } } } };
    const result = flatten(obj);
    assert.deepEqual(result, [["a.b.c.d", "deep"]]);
  });
});

describe("extractFields", () => {
  const emptyOptions = { exclude: new Set<string>(), include: new Set<string>() };

  describe("extraction of known ECS fields (dot-notation form)", () => {
    it("extracts message", () => {
      const raw = { message: "Hello world" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.message, "Hello world");
    });

    it("extracts log.level from dot-notation key", () => {
      const raw = { "log.level": "info" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.level, "info");
    });

    it("extracts @timestamp", () => {
      const raw = { "@timestamp": "2026-03-19T10:22:01.003Z" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.timestamp, "2026-03-19T10:22:01.003Z");
    });

    it("extracts log.logger from dot-notation key", () => {
      const raw = { "log.logger": "http.server" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.logger, "http.server");
    });

    it("extracts process.pid from dot-notation key", () => {
      const raw = { "process.pid": 4821 };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.pid, 4821);
    });

    it("extracts error.type from dot-notation key", () => {
      const raw = { "error.type": "ConnectionError" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.errorType, "ConnectionError");
    });

    it("extracts error.message from dot-notation key", () => {
      const raw = { "error.message": "connection refused" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.errorMessage, "connection refused");
    });

    it("extracts error.stack_trace from dot-notation key", () => {
      const raw = { "error.stack_trace": "Error: boom\n  at foo.js:1" };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.errorStack, "Error: boom\n  at foo.js:1");
    });
  });

  describe("extraction of known ECS fields (nested form)", () => {
    it("extracts log.level from nested object", () => {
      const raw = { log: { level: "warn" } };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.level, "warn");
    });

    it("extracts log.logger from nested object", () => {
      const raw = { log: { logger: "db.pool" } };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.logger, "db.pool");
    });

    it("extracts process.pid from nested object", () => {
      const raw = { process: { pid: 1234 } };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.pid, 1234);
    });

    it("extracts error.type from nested object", () => {
      const raw = { error: { type: "TypeError" } };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.errorType, "TypeError");
    });

    it("extracts error.message from nested object", () => {
      const raw = { error: { message: "oops" } };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.errorMessage, "oops");
    });

    it("extracts error.stack_trace from nested object", () => {
      const raw = { error: { stack_trace: "Error: oops\n  at bar.js:2" } };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.errorStack, "Error: oops\n  at bar.js:2");
    });
  });

  describe("extracted fields are removed from extras", () => {
    it("does not include extracted dot-notation fields in extra", () => {
      const raw = {
        message: "hello",
        "log.level": "info",
        "@timestamp": "2026-03-19T10:00:00Z",
        "log.logger": "app",
        "process.pid": 99,
        custom: "value",
      };
      const result = extractFields(raw, emptyOptions);
      const extraKeys = result.extra.map(([k]) => k);
      assert.ok(!extraKeys.includes("message"));
      assert.ok(!extraKeys.includes("log.level"));
      assert.ok(!extraKeys.includes("@timestamp"));
      assert.ok(!extraKeys.includes("log.logger"));
      assert.ok(!extraKeys.includes("process.pid"));
      assert.ok(extraKeys.includes("custom"));
    });

    it("does not include extracted nested fields in extra", () => {
      const raw = {
        log: { level: "error", logger: "svc" },
        process: { pid: 42 },
        error: { type: "Err", message: "msg", stack_trace: "stack" },
        other: "data",
      };
      const result = extractFields(raw, emptyOptions);
      const extraKeys = result.extra.map(([k]) => k);
      assert.ok(!extraKeys.includes("log.level"));
      assert.ok(!extraKeys.includes("log.logger"));
      assert.ok(!extraKeys.includes("process.pid"));
      assert.ok(!extraKeys.includes("error.type"));
      assert.ok(!extraKeys.includes("error.message"));
      assert.ok(!extraKeys.includes("error.stack_trace"));
      assert.ok(extraKeys.includes("other"));
    });

    it("cleans up empty parent objects after extraction", () => {
      const raw = { log: { level: "info" } };
      const result = extractFields(raw, emptyOptions);
      const extraKeys = result.extra.map(([k]) => k);
      // The empty "log" object should not appear in extras
      assert.equal(extraKeys.length, 0);
    });
  });

  describe("exclude filtering", () => {
    it("omits ecs.version by default", () => {
      const raw = { "ecs.version": "8.11.0", message: "hello" };
      const result = extractFields(raw, emptyOptions);
      const extraKeys = result.extra.map(([k]) => k);
      assert.ok(!extraKeys.includes("ecs.version"));
    });

    it("omits user-specified excluded fields", () => {
      const raw = { custom: "val", other: "data" };
      const opts = { exclude: new Set(["custom"]), include: new Set<string>() };
      const result = extractFields(raw, opts);
      const extraKeys = result.extra.map(([k]) => k);
      assert.ok(!extraKeys.includes("custom"));
      assert.ok(extraKeys.includes("other"));
    });
  });

  describe("include overrides exclude", () => {
    it("include overrides default exclude of ecs.version", () => {
      const raw = { "ecs.version": "8.11.0" };
      const opts = { exclude: new Set<string>(), include: new Set(["ecs.version"]) };
      const result = extractFields(raw, opts);
      const extraKeys = result.extra.map(([k]) => k);
      assert.ok(extraKeys.includes("ecs.version"));
    });

    it("include overrides user-specified exclude", () => {
      const raw = { custom: "val" };
      const opts = { exclude: new Set(["custom"]), include: new Set(["custom"]) };
      const result = extractFields(raw, opts);
      const extraKeys = result.extra.map(([k]) => k);
      assert.ok(extraKeys.includes("custom"));
    });
  });

  describe("missing fields handled gracefully", () => {
    it("returns undefined for all known fields when input is empty", () => {
      const raw = {};
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.message, undefined);
      assert.equal(result.level, undefined);
      assert.equal(result.timestamp, undefined);
      assert.equal(result.logger, undefined);
      assert.equal(result.pid, undefined);
      assert.equal(result.errorType, undefined);
      assert.equal(result.errorMessage, undefined);
      assert.equal(result.errorStack, undefined);
      assert.deepEqual(result.extra, []);
    });

    it("does not crash with only unknown fields", () => {
      const raw = { foo: "bar", baz: 123 };
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.message, undefined);
      assert.equal(result.level, undefined);
      assert.deepEqual(result.extra, [
        ["baz", 123],
        ["foo", "bar"],
      ]);
    });
  });

  describe("extras are flattened and sorted", () => {
    it("flattens nested extra fields to dot-notation, sorted alphabetically", () => {
      const raw = {
        message: "test",
        http: { response: { status_code: 200 }, request: { method: "GET" } },
        url: { path: "/api" },
      };
      const result = extractFields(raw, emptyOptions);
      assert.deepEqual(result.extra, [
        ["http.request.method", "GET"],
        ["http.response.status_code", 200],
        ["url.path", "/api"],
      ]);
    });
  });

  describe("does not mutate the original input", () => {
    it("leaves the original raw object unchanged", () => {
      const raw = {
        message: "hello",
        "log.level": "info",
        custom: "value",
      };
      const rawCopy = JSON.parse(JSON.stringify(raw));
      extractFields(raw, emptyOptions);
      assert.deepEqual(raw, rawCopy);
    });
  });

  describe("full ECS log entry", () => {
    it("correctly extracts all fields from a realistic ECS log", () => {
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
      const result = extractFields(raw, emptyOptions);
      assert.equal(result.message, "Request completed");
      assert.equal(result.level, "info");
      assert.equal(result.timestamp, "2026-03-19T10:22:01.003Z");
      assert.equal(result.logger, "http.server");
      assert.equal(result.pid, 4821);
      assert.equal(result.errorType, undefined);
      assert.equal(result.errorMessage, undefined);
      assert.equal(result.errorStack, undefined);
      // ecs.version should be excluded by default
      assert.deepEqual(result.extra, [
        ["event.duration", 12340000],
        ["http.request.method", "GET"],
        ["http.response.status_code", 200],
        ["url.path", "/api/health"],
      ]);
    });
  });
});
