"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { postRun, scriptedThrows, startServer } = require("../support/helpers.js");

test("S1 stakes follow the quotient-and-remainder plan", async t => {
  const cases = [
    [1, [100]],
    [3, [33, 33, 34]],
    [10, Array(10).fill(10)],
    [100, Array(100).fill(1)],
  ];
  for (const [roundCount, expected] of cases) {
    const origin = await startServer(t);
    const game = await (await postRun(origin, { roundCount, manipulate: true })).json();
    assert.deepEqual(game.rounds.map(round => round.players[0].stake), expected,
      `roundCount ${roundCount}`);
  }
});

test("S2 a seven-round run puts the remainder on the last stake", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 7, manipulate: true })).json();
  assert.deepEqual(game.rounds.map(round => round.players[0].stake),
    [14, 14, 14, 14, 14, 14, 16]);
});

test("S3 each player's stakes sum to the opening balance", async t => {
  for (const roundCount of [1, 2, 3, 7, 10, 50, 100]) {
    const origin = await startServer(t);
    const game = await (await postRun(origin, { roundCount, manipulate: true })).json();
    for (const index of [0, 1]) {
      const total = game.rounds.reduce((sum, round) => sum + round.players[index].stake, 0);
      assert.equal(total, 100, `roundCount ${roundCount}, player ${index + 1}`);
    }
  }
});

test("S4 an early win leaves later stakes unchanged", async t => {
  const origin = await startServer(t, {
    nextThrow: scriptedThrows([10, 20, 1, 20, 1, 1, 20, 1, 1]),
  });
  const game = await (await postRun(origin, { roundCount: 3, manipulate: false })).json();
  assert.equal(game.rounds[0].players[0].outcome, "win");
  assert.deepEqual(game.rounds.map(round => round.players.map(player => player.stake)),
    [[33, 33], [33, 33], [34, 34]]);
});

test("S5 stakes are whole, non-negative and independent of outcomes", async t => {
  const earlyWin = await startServer(t, {
    nextThrow: scriptedThrows([10, 20, 1, 20, 1, 1, 20, 1, 1]),
  });
  const allLoss = await startServer(t, {
    nextThrow: scriptedThrows([20, 1, 1, 20, 1, 1, 20, 1, 1]),
  });
  const won = await (await postRun(earlyWin, { roundCount: 3, manipulate: false })).json();
  const lost = await (await postRun(allLoss, { roundCount: 3, manipulate: false })).json();
  const stakes = game => game.rounds.map(round => round.players.map(player => player.stake));
  assert.deepEqual(stakes(won), stakes(lost));
  for (const round of won.rounds) {
    for (const player of round.players) {
      assert.ok(Number.isInteger(player.stake));
      assert.ok(player.stake >= 0);
    }
  }
});

test("T1 a scripted two-round history matches the documented throws", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([10, 20, 9, 15, 15, 16]) });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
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
});

test("T2 higher, lower and tied throws resolve against the house", async t => {
  const origin = await startServer(t, {
    nextThrow: scriptedThrows([10, 20, 1, 10, 9, 1, 15, 15, 1, 15, 16, 1]),
  });
  const game = await (await postRun(origin, { roundCount: 4, manipulate: false })).json();
  assert.deepEqual(game.rounds.map(round => round.players[0].outcome),
    ["win", "loss", "loss", "win"]);
});

test("T3 ties and the 1/2 boundary resolve correctly", async t => {
  const origin = await startServer(t, {
    nextThrow: scriptedThrows([20, 20, 1, 1, 1, 1, 1, 2, 1]),
  });
  const game = await (await postRun(origin, { roundCount: 3, manipulate: false })).json();
  assert.deepEqual(game.rounds.map(round => round.players[0].outcome),
    ["loss", "loss", "win"]);
});

test("T4 ordinary play consumes roundCount times players plus one throws", async t => {
  let calls = 0;
  const origin = await startServer(t, { nextThrow: () => { calls += 1; return 10; } });
  await postRun(origin, { roundCount: 3, manipulate: false });
  assert.equal(calls, 9);
});

test("T5 scores are recorded verbatim, including out-of-range values", async t => {
  const origin = await startServer(t, {
    nextThrow: scriptedThrows([10, 0, 21, 10, 1.5, 10]),
  });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
  assert.deepEqual(game.rounds.map(round => round.players.map(player => player.score)),
    [[0, 21], [1.5, 10]]);
});

test("M1 manipulate makes the house win every comparison", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 3, manipulate: true })).json();
  for (const round of game.rounds) {
    assert.equal(round.houseScore, 20);
    for (const player of round.players) assert.equal(player.outcome, "loss");
  }
});

test("M2 manipulated player scores stay whole numbers in range", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 3, manipulate: true })).json();
  for (const round of game.rounds) {
    for (const player of round.players) {
      assert.ok(Number.isInteger(player.score));
      assert.ok(player.score >= 1 && player.score <= 20);
    }
  }
});

test("M3 ordinary play takes every score from nextThrow", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([10, 20, 9, 15, 15, 16]) });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
  assert.deepEqual(game.rounds.map(round => round.houseScore), [10, 15]);
  assert.deepEqual(game.rounds.map(round => round.players.map(player => player.score)),
    [[20, 9], [15, 16]]);
});

test("P1 a sole winner gains the stake and a sole loser loses it", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([5, 10, 3]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  assert.deepEqual(game.rounds[0].players.map(player => player.outcome), ["win", "loss"]);
  assert.deepEqual(game.rounds[0].players.map(player => player.balance), [200, 0]);
});

test("P2 two losers each drop by their own stake", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([10, 5, 5]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  assert.deepEqual(game.rounds[0].players.map(player => player.outcome), ["loss", "loss"]);
  assert.deepEqual(game.rounds[0].players.map(player => player.balance), [0, 0]);
});

test("P4 a winner and a loser settle independently", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([10, 20, 9, 20, 1, 1]) });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
  assert.deepEqual(game.rounds[0].players.map(player => player.outcome), ["win", "loss"]);
  assert.deepEqual(game.rounds[0].players.map(player => player.balance), [150, 50]);
});

test("P5 the second round starts from the first round's balance", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([10, 20, 9, 20, 1, 1]) });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
  assert.equal(game.rounds[1].players[0].balance, 100);
});

test("P7 a mixed round moves the total by the difference of stakes", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([5, 10, 3]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  const total = game.finalBalances.reduce((sum, player) => sum + player.balance, 0);
  assert.equal(total, 200);
});

test("P8 ties deduct the stake and never credit it", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([15, 15, 15]) });
  const game = await (await postRun(origin, { roundCount: 1, manipulate: false })).json();
  assert.deepEqual(game.rounds[0].players.map(player => player.outcome), ["loss", "loss"]);
  assert.deepEqual(game.rounds[0].players.map(player => player.balance), [0, 0]);
});

test("P9 finalBalances mirrors the last round in seed order", async t => {
  const origin = await startServer(t, { nextThrow: scriptedThrows([10, 20, 9, 15, 15, 16]) });
  const game = await (await postRun(origin, { roundCount: 2, manipulate: false })).json();
  const last = game.rounds.at(-1).players.map(({ playerId, balance }) => ({ playerId, balance }));
  assert.deepEqual(game.finalBalances, last);
});

test("P10 manipulated runs spend the schedule exactly", async t => {
  const origin = await startServer(t);
  const game = await (await postRun(origin, { roundCount: 3, manipulate: true })).json();
  assert.deepEqual(game.rounds.map(round => round.players.map(player => player.balance)),
    [[67, 67], [34, 34], [0, 0]]);
  assert.deepEqual(game.finalBalances, [
    { playerId: "p1", balance: 0 }, { playerId: "p2", balance: 0 },
  ]);
});
