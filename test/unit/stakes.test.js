"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { planStakes } = require("../../dist/stakes.js");

test("planStakes splits the opening balance into quotient and remainder", () => {
  const cases = [
    [1, [100]],
    [3, [33, 33, 34]],
    [7, [14, 14, 14, 14, 14, 14, 16]],
    [10, Array(10).fill(10)],
    [100, Array(100).fill(1)],
  ];
  for (const [roundCount, expected] of cases) {
    const plan = planStakes(100, roundCount);
    assert.deepEqual(plan, expected, `roundCount ${roundCount}`);
    assert.equal(plan.reduce((sum, stake) => sum + stake, 0), 100,
      `sum for roundCount ${roundCount}`);
  }
});

test("planStakes returns a fresh plan for every call", () => {
  const first = planStakes(100, 3);
  const second = planStakes(100, 3);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
});
