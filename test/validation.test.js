"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { postRaw, postRun, startServer } = require("../support/helpers.js");

test("V1 invalid JSON and empty bodies are rejected before any throw", async t => {
  let calls = 0;
  const origin = await startServer(t, { nextThrow: () => { calls += 1; return 10; } });
  for (const body of ["{", ""]) {
    const response = await postRaw(origin, body);
    assert.equal(response.status, 400, `body ${JSON.stringify(body)}`);
    assert.deepEqual(await response.json(), { error: "Send the run settings as valid JSON." });
  }
  assert.equal(calls, 0);
});

test("V2 non-object JSON bodies are rejected", async t => {
  const origin = await startServer(t);
  for (const body of ["[]", "null", '"text"', "42"]) {
    const response = await postRaw(origin, body);
    assert.equal(response.status, 400, body);
    assert.deepEqual(await response.json(), { error: "Run settings must be a JSON object." });
  }
});

test("V3 invalid round counts are rejected before any throw", async t => {
  let calls = 0;
  const origin = await startServer(t, { nextThrow: () => { calls += 1; return 10; } });
  for (const roundCount of [undefined, 0, -1, 1.5, "3", null, true]) {
    const response = await postRun(origin, { roundCount, manipulate: false });
    assert.equal(response.status, 400, String(roundCount));
    assert.match((await response.json()).error, /1 to 100/, String(roundCount));
  }
  assert.equal(calls, 0);
});

test("V4 roundCount 100 succeeds and 101 is rejected", async t => {
  const origin = await startServer(t);
  const accepted = await postRun(origin, { roundCount: 100, manipulate: true });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).rounds.length, 100);
  const rejected = await postRun(origin, { roundCount: 101, manipulate: false });
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error, /100/);
});

test("V5 manipulate must be a boolean", async t => {
  const origin = await startServer(t);
  for (const manipulate of [undefined, "true", 1, null]) {
    const response = await postRun(origin, { roundCount: 1, manipulate });
    assert.equal(response.status, 400, String(manipulate));
    assert.deepEqual(await response.json(), { error: "Manipulate must be true or false." });
  }
  for (const manipulate of [false, true]) {
    const response = await postRun(origin, { roundCount: 1, manipulate });
    assert.equal(response.status, 200, String(manipulate));
  }
});

test("V6 every error response has a single non-empty error string", async t => {
  const origin = await startServer(t);
  const bodies = [
    "{",
    "[]",
    "{}",
    JSON.stringify({ roundCount: 0, manipulate: false }),
    JSON.stringify({ roundCount: 1, manipulate: "yes" }),
  ];
  for (const body of bodies) {
    const response = await postRaw(origin, body);
    assert.equal(response.status, 400, body);
    const payload = await response.json();
    assert.deepEqual(Object.keys(payload), ["error"], body);
    assert.equal(typeof payload.error, "string", body);
    assert.ok(payload.error.length > 0, body);
  }
});

test("V7 unknown extra fields are ignored", async t => {
  const origin = await startServer(t);
  const response = await postRun(origin, { roundCount: 2, manipulate: false, seed: 1 });
  assert.equal(response.status, 200);
  const game = await response.json();
  assert.ok(Array.isArray(game.rounds));
  assert.ok(Array.isArray(game.finalBalances));
});

test("V8 the server still serves a valid request after a 400", async t => {
  const origin = await startServer(t);
  assert.equal((await postRaw(origin, "{")).status, 400);
  assert.equal((await postRun(origin, { roundCount: 1, manipulate: true })).status, 200);
});
