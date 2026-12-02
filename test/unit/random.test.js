"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createSeededThrow } = require("../../dist/random.js");

test("a seeded throw source replays exactly", () => {
  const first = createSeededThrow(42);
  const second = createSeededThrow(42);
  const left = Array.from({ length: 25 }, () => first());
  const right = Array.from({ length: 25 }, () => second());
  assert.deepEqual(left, right);
});

test("seeded throws are whole numbers from 1 to 20", () => {
  for (const seed of [0, 1, 42, 99, 4294967295]) {
    const throwOnce = createSeededThrow(seed);
    for (let index = 0; index < 100; index++) {
      const score = throwOnce();
      assert.ok(Number.isInteger(score), `${seed}: ${score}`);
      assert.ok(score >= 1 && score <= 20, `${seed}: ${score}`);
    }
  }
});

test("different seeds produce different sequences", () => {
  const first = createSeededThrow(42);
  const second = createSeededThrow(43);
  const left = Array.from({ length: 10 }, () => first());
  const right = Array.from({ length: 10 }, () => second());
  assert.notDeepEqual(left, right);
});
