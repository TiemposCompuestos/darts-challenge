"use strict";

const { once } = require("node:events");
const { createGameServer } = require("../dist/server.js");

async function startServer(t, options) {
  const server = createGameServer(options);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  return "http://127.0.0.1:" + server.address().port;
}

// Fails loudly if the code under test calls nextThrow more often than scripted.
function scriptedThrows(scores) {
  let index = 0;
  return () => {
    if (index >= scores.length) throw new Error("nextThrow script exhausted");
    return scores[index++];
  };
}

async function postRaw(origin, body, contentType = "application/json") {
  return fetch(origin + "/runs", {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });
}

async function postRun(origin, settings) {
  return postRaw(origin, JSON.stringify(settings));
}

module.exports = { startServer, scriptedThrows, postRaw, postRun };
