"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { outcomeAgainst } = require("../../dist/outcome.js");

test("outcomeAgainst gives the win only to the strictly higher score", () => {
  // outcomeAgainst(houseScore, score): ties and lower scores lose.
  const cases = [
    [20, 20, "loss"],
    [1, 1, "loss"],
    [1, 2, "win"],
    [1, 20, "win"],
    [20, 1, "loss"],
    [15, 15, "loss"],
    [15, 16, "win"],
    [16, 15, "loss"],
  ];
  for (const [houseScore, score, expected] of cases) {
    assert.equal(outcomeAgainst(houseScore, score), expected,
      `house ${houseScore} vs ${score}`);
  }
});
