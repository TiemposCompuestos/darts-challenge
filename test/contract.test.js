"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const http = require("node:http");
const test = require("node:test");
const { createGameServer } = require("../dist/server.js");
const { postRun, scriptedThrows, startServer } = require("../support/helpers.js");

const twoRoundScript = () => scriptedThrows([10, 20, 9, 15, 15, 16]);

test("H1 a successful run returns only rounds and finalBalances", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 1, manipulate: true })).json();
  assert.deepEqual(Object.keys(game).sort(), ["finalBalances", "rounds"]);
});

test("H2 round and player objects expose the documented keys", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 1, manipulate: true })).json();
  assert.deepEqual(Object.keys(game.rounds[0]).sort(),
    ["houseScore", "players", "roundNumber"]);
  assert.deepEqual(Object.keys(game.rounds[0].players[0]).sort(),
    ["balance", "outcome", "playerId", "score", "stake"]);
});

test("H3 roundNumber is one-based and contiguous", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 4, manipulate: true })).json();
  assert.deepEqual(game.rounds.map(round => round.roundNumber), [1, 2, 3, 4]);
});

test("H4 players keep seed order in every round and in finalBalances", async t => {
  const origin = await startServer(t, { nextThrow: twoRoundScript() });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
  for (const round of game.rounds) {
    assert.deepEqual(round.players.map(player => player.playerId), ["p1", "p2"]);
  }
  assert.deepEqual(game.finalBalances.map(player => player.playerId), ["p1", "p2"]);
});

test("H5 outcomes, scores and credits use the documented types", async t => {
  const origin = await startServer(t, { nextThrow: twoRoundScript() });
  const response = await postRun(origin, { roundCount: 2, manipulate: false });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json\b/);
  const game = await response.json();
  for (const round of game.rounds) {
    assert.ok(Number.isInteger(round.houseScore));
    for (const player of round.players) {
      assert.ok(["win", "loss"].includes(player.outcome));
      assert.ok(Number.isInteger(player.score));
      assert.ok(Number.isInteger(player.stake));
      assert.ok(Number.isInteger(player.balance));
    }
  }
});

test("H6 the same script produces identical JSON", async t => {
  const first = await startServer(t, { nextThrow: twoRoundScript() });
  const second = await startServer(t, { nextThrow: twoRoundScript() });
  const a = await (await postRun(first, { roundCount: 2, manipulate: false })).json();
  const b = await (await postRun(second, { roundCount: 2, manipulate: false })).json();
  assert.deepEqual(a, b);
});

test("C1 the home page offers the controls and result sections", async t => {
  const origin = await startServer(t);
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/html\b/);
  const page = await response.text();
  assert.match(page, /Round count/i);
  assert.match(page, /Manipulate/);
  assert.match(page, />Run<\/button>/);
  assert.match(page, /Round history/);
  assert.match(page, /Final balances/);
});

test("C2 the home page embeds the default opening balances", async t => {
  const origin = await startServer(t);
  const page = await (await fetch(origin)).text();
  assert.ok(page.includes("[100,100]"));
});

test("C3 GET / is side-effect free", async t => {
  let calls = 0;
  const origin = await startServer(t, { nextThrow: () => { calls += 1; return 10; } });
  const first = await (await fetch(origin)).text();
  const second = await (await fetch(origin)).text();
  assert.equal(first, second);
  assert.equal(calls, 0);
});

test("F1 the default factory serves p1 and p2 at 100 credits", async t => {
  const origin = await startServer(t);
  const page = await (await fetch(origin)).text();
  assert.ok(page.includes("[100,100]"));
  const game = await (await postRun(origin, { roundCount: 1, manipulate: true })).json();
  assert.deepEqual(game.finalBalances.map(player => player.playerId), ["p1", "p2"]);
});

test("F2 the factory returns an http server that listens and closes", async () => {
  const server = createGameServer();
  assert.ok(server instanceof http.Server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  assert.ok(server.address().port > 0);
  await new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
});

test("F3 separately created servers do not share state", async t => {
  const first = await startServer(t, { nextThrow: scriptedThrows([5, 10, 3]) });
  const second = await startServer(t, { nextThrow: scriptedThrows([10, 1, 1]) });
  const a = await (await postRun(first, { roundCount: 1, manipulate: false })).json();
  const b = await (await postRun(second, { roundCount: 1, manipulate: false })).json();
  assert.deepEqual(a.finalBalances, [
    { playerId: "p1", balance: 200 }, { playerId: "p2", balance: 0 },
  ]);
  assert.deepEqual(b.finalBalances, [
    { playerId: "p1", balance: 0 }, { playerId: "p2", balance: 0 },
  ]);
});

test("F4 a later run recomputes stakes instead of reusing them", async t => {
  const origin = await startServer(t);
  const three = await (await postRun(origin, { roundCount: 3, manipulate: true })).json();
  const four = await (await postRun(origin, { roundCount: 4, manipulate: true })).json();
  assert.deepEqual(three.rounds.map(round => round.players[0].stake), [33, 33, 34]);
  assert.deepEqual(four.rounds.map(round => round.players[0].stake), [25, 25, 25, 25]);
});
