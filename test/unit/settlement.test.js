"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { settleWager } = require("../../dist/settlement.js");

test("settleWager adds a win stake and subtracts a loss stake", () => {
  const cases = [
    [100, 100, "win", 200],
    [100, 33, "loss", 67],
    [0, 50, "win", 50],
    [67, 34, "loss", 33],
  ];
  for (const [balance, stake, outcome, expected] of cases) {
    const settled = settleWager(balance, stake, outcome);
    assert.equal(settled.balance, expected,
      `${balance} ${outcome} ${stake}`);
    assert.deepEqual(settled.record, { stake, outcome, balance: expected });
    assert.equal(settled.record.balance, settled.balance);
    assert.deepEqual(Object.keys(settled.record), ["stake", "outcome", "balance"]);
  }
});
