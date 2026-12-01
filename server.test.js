"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const { createGameServer } = require("./dist/server.js");

async function startServer(t, options) {
  const server = createGameServer(options);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  return "http://127.0.0.1:" + server.address().port;
}

async function runGame(origin, roundCount, manipulate) {
  const response = await fetch(origin + "/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roundCount, manipulate }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json\b/);
  return response.json();
}

test("the home page offers a round count, Manipulate and Run", async t => {
  const response = await fetch(await startServer(t));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/html\b/);
  const page = await response.text();
  assert.match(page, /Round count/i);
  assert.match(page, /Manipulate/);
  assert.match(page, />Run<\/button>/);
});

test("ten manipulated rounds spend both players' opening credits", async t => {
  const game = await runGame(await startServer(t), 10, true);
  assert.equal(game.rounds.length, 10);
  for (const [index, round] of game.rounds.entries()) {
    assert.equal(round.roundNumber, index + 1);
    assert.ok(Number.isInteger(round.houseScore) && round.houseScore >= 1 && round.houseScore <= 20);
    assert.deepEqual(round.players.map(player => player.playerId), ["p1", "p2"]);
    for (const player of round.players) {
      assert.ok(Number.isInteger(player.score) && player.score >= 1 && player.score <= round.houseScore);
      assert.equal(player.outcome, "loss");
      assert.equal(player.stake, 10);
      assert.equal(player.balance, 100 - 10 * (index + 1));
    }
  }
  assert.deepEqual(game.finalBalances, [
    { playerId: "p1", balance: 0 }, { playerId: "p2", balance: 0 },
  ]);
});

test("ordinary rounds settle higher, lower and tied throws against one house score", async t => {
  const throws = [10, 20, 9, 15, 15, 16];
  const origin = await startServer(t, { nextThrow: () => throws.shift() });
  const game = await runGame(origin, 2, false);
  assert.deepEqual(game.rounds, [
    {
      roundNumber: 1, houseScore: 10,
      players: [
        { playerId: "p1", score: 20, stake: 50, outcome: "win", balance: 150 },
        { playerId: "p2", score: 9, stake: 50, outcome: "loss", balance: 50 },
      ],
    },
    {
      roundNumber: 2, houseScore: 15,
      players: [
        { playerId: "p1", score: 15, stake: 50, outcome: "loss", balance: 100 },
        { playerId: "p2", score: 16, stake: 50, outcome: "win", balance: 100 },
      ],
    },
  ]);
  assert.deepEqual(game.finalBalances, [
    { playerId: "p1", balance: 100 }, { playerId: "p2", balance: 100 },
  ]);
  assert.equal(throws.length, 0);
});

test("each player settles the scheduled remainder on final wins and losses", async t => {
  const throws = [10, 1, 20, 10, 10, 1, 10, 20, 1];
  const origin = await startServer(t, { nextThrow: () => throws.shift() });
  const stakes = [33, 33, 34];
  for (const manipulate of [true, false]) {
    const game = await runGame(origin, 3, manipulate);
    const balances = manipulate
      ? [[67, 67], [34, 34], [0, 0]]
      : [[67, 133], [34, 100], [68, 66]];
    assert.equal(game.rounds.length, 3);
    for (const [i, round] of game.rounds.entries()) {
      assert.deepEqual(round.players.map(player => player.playerId), ["p1", "p2"]);
      for (const [j, player] of round.players.entries()) {
        const expected = stakes[i];
        assert.equal(player.stake, expected,
          `${player.playerId}, round ${i + 1}: expected stake ${expected}, actual ${player.stake}`);
        assert.equal(player.balance, balances[i][j]);
      }
    }
    assert.deepEqual(game.finalBalances, [
      { playerId: "p1", balance: balances[2][0] }, { playerId: "p2", balance: balances[2][1] },
    ]);
  }
});
