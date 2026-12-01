"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const { createGameServer } = require("../server.js");

async function startServer(t, options) {
  const server = createGameServer(options);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  return "http://127.0.0.1:" + server.address().port;
}

function scriptedThrows(scores) {
  let index = 0;
  return () => {
    if (index >= scores.length) throw new Error("nextThrow script exhausted");
    return scores[index++];
  };
}

async function postRun(origin, settings) {
  return fetch(origin + "/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

// node:test has no test.failing. This inverts the assertion so the pinned
// defect passes until the payout fix lands, then turns red.
function testFailing(name, fn) {
  test(name, async t => {
    try {
      await fn(t);
    } catch (error) {
      if (error?.code === "ERR_ASSERTION") return;
      throw error;
    }
    assert.fail(`${name}: expected failure before the payout fix`);
  });
}

testFailing("P3 both winners each receive their own stake", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([5, 10, 15]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  // Assert p1 first so the starter failure names the first wrong balance.
  const [p1, p2] = game.rounds[0].players;
  assert.equal(p1.balance, 200, `${p1.playerId}: expected 200, got ${p1.balance}`);
  assert.equal(p2.balance, 200, `${p2.playerId}: expected 200, got ${p2.balance}`);
});

testFailing("P6 a both-win round raises the sum by both stakes and credits each its own stake", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([5, 10, 15]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  const [p1, p2] = game.rounds[0].players;
  assert.equal(p1.balance, 200, `${p1.playerId}: expected 200, got ${p1.balance}`);
  assert.equal(p2.balance, 200, `${p2.playerId}: expected 200, got ${p2.balance}`);
  assert.equal(p1.balance + p2.balance, 400,
    `round sum: expected 400, got ${p1.balance + p2.balance}`);
});

testFailing("P11 every balance moves by exactly that player's own stake", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([5, 10, 15]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  const opening = [100, 100];
  game.rounds[0].players.forEach((player, index) => {
    const delta = player.balance - opening[index];
    const expected = player.outcome === "win" ? player.stake : -player.stake;
    assert.equal(delta, expected, `${player.playerId}: expected ${expected}, got ${delta}`);
  });
});
