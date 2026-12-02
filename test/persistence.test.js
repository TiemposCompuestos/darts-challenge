"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { createGameServer } = require("../dist/server.js");
const { postRun, scriptedThrows, startServer } = require("../support/helpers.js");

function tempDatabase(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "casino-darts-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return path.join(directory, "runs.sqlite");
}

function readRuns(databasePath) {
  const database = new DatabaseSync(databasePath);
  try {
    return database.prepare("SELECT * FROM runs ORDER BY id").all();
  } finally {
    database.close();
  }
}

function closeServer(server) {
  if (!server.listening) return Promise.resolve();
  return new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}

test("D1 a successful run is persisted with its request and response", async t => {
  const databasePath = tempDatabase(t);
  const origin = await startServer(t, {
    databasePath,
    nextThrow: scriptedThrows([10, 20, 9, 15, 15, 16]),
  });
  const settings = { roundCount: 2, manipulate: false };
  const response = await postRun(origin, settings);
  assert.equal(response.status, 200);
  const game = await response.json();

  const rows = readRuns(databasePath);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].round_count, 2);
  assert.equal(rows[0].manipulate, 0);
  assert.deepEqual(JSON.parse(rows[0].request_json), settings);
  assert.deepEqual(JSON.parse(rows[0].response_json), game);
  assert.match(rows[0].created_at, /^\d{4}-\d{2}-\d{2}T/);
});

test("D2 a second run appends another row", async t => {
  const databasePath = tempDatabase(t);
  const origin = await startServer(t, { databasePath, seed: 42 });

  assert.equal((await postRun(origin, { roundCount: 1, manipulate: true })).status, 200);
  assert.equal((await postRun(origin, { roundCount: 2, manipulate: false })).status, 200);

  const rows = readRuns(databasePath);
  assert.deepEqual(rows.map(row => row.id), [1, 2]);
  assert.deepEqual(rows.map(row => row.round_count), [1, 2]);
  assert.deepEqual(rows.map(row => row.manipulate), [1, 0]);
});

test("D3 a rejected request writes no row", async t => {
  const databasePath = tempDatabase(t);
  const origin = await startServer(t, { databasePath, seed: 42 });

  const response = await postRun(origin, { roundCount: 0, manipulate: false });
  assert.equal(response.status, 400);
  assert.equal(readRuns(databasePath).length, 0);
});

test("D4 completed runs survive a server restart", async t => {
  const databasePath = tempDatabase(t);
  const first = createGameServer({ databasePath, seed: 1 });
  const second = createGameServer({ databasePath, seed: 2 });
  t.after(() => Promise.all([closeServer(first), closeServer(second)]));

  const firstOrigin = await listen(first);
  assert.equal((await postRun(firstOrigin, { roundCount: 1, manipulate: false })).status, 200);
  await closeServer(first);

  const secondOrigin = await listen(second);
  assert.equal((await postRun(secondOrigin, { roundCount: 1, manipulate: true })).status, 200);

  assert.deepEqual(readRuns(databasePath).map(row => row.round_count), [1, 1]);
});
