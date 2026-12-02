"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { renderPage } = require("../dist/page.js");
const { startServer } = require("../support/helpers.js");

const frozenHome = fs.readFileSync(path.join(__dirname, "fixtures", "home.html"), "utf8");

test("C4 renderPage output stays byte-for-byte identical to the frozen client", () => {
  assert.equal(renderPage([100, 100]), frozenHome);
});

test("C5 GET / serves the frozen client byte-for-byte", async t => {
  const origin = await startServer(t);
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), frozenHome);
});
