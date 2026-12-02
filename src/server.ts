import * as http from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { assembleHistory } from "./history";
import { structuredLogger } from "./logging";
import { outcomeAgainst } from "./outcome";
import { renderPage } from "./page";
import { createSeededThrow, randomThrow, type ThrowSource } from "./random";
import { openRunStore } from "./run-store";
import { settleWager } from "./settlement";
import { planStakes } from "./stakes";
import type { GameServerOptions, Player, Round, RoundPlayer } from "./types";
import { INVALID_JSON, readRunConfig } from "./validation";

const defaultPlayers: Player[] = [
  { playerId: "p1", openingBalance: 100 },
  { playerId: "p2", openingBalance: 100 },
];

function sendJson(response: http.ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(data));
}

function createGameServer({ players = defaultPlayers, nextThrow, seed, databasePath, logger }: GameServerOptions = {}): http.Server {
  const store = databasePath === undefined ? undefined : openRunStore(databasePath);
  const server = http.createServer(async (request, response) => {
    const startedAt = performance.now();
    if (logger) {
      response.once("finish", () => {
        logger({
          ts: new Date().toISOString(),
          method: request.method ?? "",
          path: (request.url ?? "").split("?")[0],
          status: response.statusCode,
          durationMs: Math.round(performance.now() - startedAt),
        });
      });
    }

    if (request.method === "GET" && request.url === "/health") {
      return sendJson(response, 200, { status: "ok" });
    }
    if (request.method === "GET" && request.url === "/") {
      const openingBalances = players.map(player => player.openingBalance);
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(renderPage(openingBalances));
      return;
    }
    if (request.method !== "POST" || request.url !== "/runs") {
      response.writeHead(404).end();
      return;
    }

    let raw: string;
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      raw = Buffer.concat(chunks).toString("utf8");
    } catch {
      return sendJson(response, 400, { error: INVALID_JSON });
    }
    const limit = Math.min(...players.map(player => player.openingBalance));
    const parsed = readRunConfig(raw, limit);
    if (!parsed.ok) {
      return sendJson(response, 400, { error: parsed.error });
    }

    const { roundCount, manipulate } = parsed.config;
    const seededThrow = seed === undefined ? undefined : createSeededThrow(seed);
    const ordinaryThrow: ThrowSource = nextThrow ?? seededThrow ?? randomThrow;
    // Preserve the starter's rule that manipulate does not consume nextThrow.
    const manipulatedThrow: ThrowSource = seededThrow ?? randomThrow;
    const plan = planStakes(players[0].openingBalance, roundCount);
    const balances = players.map(player => player.openingBalance);
    const rounds: Round[] = [];
    for (let roundNumber = 1; roundNumber <= roundCount; roundNumber++) {
      const houseScore = manipulate ? 20 : ordinaryThrow();
      const roundPlayers: RoundPlayer[] = players.map((player, index) => {
        const score = manipulate ? manipulatedThrow() : ordinaryThrow();
        const outcome = outcomeAgainst(houseScore, score);
        const stake = plan[roundNumber - 1];
        const settled = settleWager(balances[index], stake, outcome);
        balances[index] = settled.balance;
        return { playerId: player.playerId, score, ...settled.record };
      });
      rounds.push({ roundNumber, houseScore, players: roundPlayers });
    }

    const game = assembleHistory(rounds);
    if (store) {
      try {
        store.saveRun(parsed.config, game);
      } catch (error) {
        console.error("Could not persist the completed run:", error);
      }
    }
    sendJson(response, 200, game);
  });
  server.once("close", () => store?.close());
  return server;
}

export = { createGameServer };

if (require.main === module) {
  const databasePath = process.env.DARTS_DB || join(process.cwd(), "data", "casino-darts.sqlite");
  const host = process.env.HOST || "127.0.0.1";
  const server = createGameServer({ databasePath, logger: structuredLogger });
  server.listen(Number(process.env.PORT ?? 3000), host, () => {
    console.log(`Casino Darts is running at http://${host}:${(server.address() as AddressInfo).port}/`);
  });
}
