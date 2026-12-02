"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { postRun, scriptedThrows, startServer } = require("../support/helpers.js");

async function seededRun(t, seed, settings) {
  const origin = await startServer(t, { seed });
  const response = await postRun(origin, settings);
  assert.equal(response.status, 200);
  return response.json();
}

test("R1 the same seed replays an ordinary run exactly", async t => {
  const settings = { roundCount: 10, manipulate: false };
  const first = await seededRun(t, 42, settings);
  const second = await seededRun(t, 42, settings);
  assert.deepEqual(first, second);
});

test("R2 the same seed replays a manipulated run exactly", async t => {
  const settings = { roundCount: 10, manipulate: true };
  const first = await seededRun(t, 42, settings);
  const second = await seededRun(t, 42, settings);
  assert.deepEqual(first, second);
  for (const round of first.rounds) {
    assert.equal(round.houseScore, 20);
    for (const player of round.players) {
      assert.ok(Number.isInteger(player.score));
      assert.ok(player.score >= 1 && player.score <= 20);
    }
  }
});

test("R3 different seeds produce different runs", async t => {
  const settings = { roundCount: 10, manipulate: false };
  const first = await seededRun(t, 42, settings);
  const second = await seededRun(t, 43, settings);
  assert.notDeepEqual(first, second);
});

test("R4 nextThrow takes precedence over seed", async t => {
  const origin = await startServer(t, {
    seed: 1,
    nextThrow: scriptedThrows([5, 10, 15]),
  });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  assert.deepEqual(game.rounds[0].players.map(player => player.score), [10, 15]);
  assert.deepEqual(game.finalBalances, [
    { playerId: "p1", balance: 200 }, { playerId: "p2", balance: 200 },
  ]);
});
