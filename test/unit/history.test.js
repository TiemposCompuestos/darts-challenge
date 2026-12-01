"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { assembleHistory } = require("../../dist/history.js");

test("assembleHistory mirrors the last round's balances in seed order", () => {
  const rounds = [
    {
      roundNumber: 1,
      houseScore: 10,
      players: [
        { playerId: "p1", score: 20, stake: 50, outcome: "win", balance: 150 },
        { playerId: "p2", score: 9, stake: 50, outcome: "loss", balance: 50 },
      ],
    },
    {
      roundNumber: 2,
      houseScore: 15,
      players: [
        { playerId: "p1", score: 15, stake: 50, outcome: "loss", balance: 100 },
        { playerId: "p2", score: 16, stake: 50, outcome: "win", balance: 100 },
      ],
    },
  ];
  const history = assembleHistory(rounds);
  assert.deepEqual(history.rounds, rounds);
  assert.deepEqual(history.finalBalances, [
    { playerId: "p1", balance: 100 },
    { playerId: "p2", balance: 100 },
  ]);
});
