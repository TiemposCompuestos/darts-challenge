"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { postRun, scriptedThrows, startServer } = require("../support/helpers.js");

test("A1 GET /health returns a small JSON health response", async t => {
  const origin = await startServer(t);
  const response = await fetch(origin + "/health");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json\b/);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("A2 unknown routes still return 404", async t => {
  const origin = await startServer(t);
  assert.equal((await fetch(origin + "/missing")).status, 404);
  assert.equal((await fetch(origin + "/health", { method: "POST" })).status, 404);
});

test("A3 the request logger receives one structured entry per response", async t => {
  const entries = [];
  const origin = await startServer(t, {
    logger: entry => entries.push(entry),
    nextThrow: scriptedThrows([10, 20, 9]),
  });

  await fetch(origin + "/");
  await postRun(origin, { roundCount: 1, manipulate: false });
  await fetch(origin + "/health");
  await fetch(origin + "/missing");
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(entries.length, 4);
  assert.deepEqual(entries.map(entry => [entry.method, entry.path, entry.status]), [
    ["GET", "/", 200],
    ["POST", "/runs", 200],
    ["GET", "/health", 200],
    ["GET", "/missing", 404],
  ]);
  for (const entry of entries) {
    assert.match(entry.ts, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(Number.isFinite(entry.durationMs));
    assert.ok(entry.durationMs >= 0);
  }
});

test("A4 logging does not change the response body", async t => {
  const entries = [];
  const origin = await startServer(t, { logger: entry => entries.push(entry) });
  const response = await fetch(origin + "/health");
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal(entries.length, 1);
});
