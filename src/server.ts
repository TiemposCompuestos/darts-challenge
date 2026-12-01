import * as http from "node:http";
import type { AddressInfo } from "node:net";
import { assembleHistory } from "./history";
import { outcomeAgainst } from "./outcome";
import { renderPage } from "./page";
import { settleWager } from "./settlement";
import { planStakes } from "./stakes";
import type { GameServerOptions, Player, Round, RoundPlayer } from "./types";
import { INVALID_JSON, readRunConfig } from "./validation";

const defaultPlayers: Player[] = [
  { playerId: "p1", openingBalance: 100 },
  { playerId: "p2", openingBalance: 100 },
];

function randomThrow(): number {
  return 1 + Math.floor(Math.random() * 20);
}

function sendJson(response: http.ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(data));
}

function createGameServer({ players = defaultPlayers, nextThrow = randomThrow }: GameServerOptions = {}): http.Server {
  return http.createServer(async (request, response) => {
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
    const plan = planStakes(players[0].openingBalance, roundCount);
    const balances = players.map(player => player.openingBalance);
    const rounds: Round[] = [];
    for (let roundNumber = 1; roundNumber <= roundCount; roundNumber++) {
      const houseScore = manipulate ? 20 : nextThrow();
      const roundPlayers: RoundPlayer[] = players.map((player, index) => {
        const score = manipulate ? randomThrow() : nextThrow();
        const outcome = outcomeAgainst(houseScore, score);
        const stake = plan[roundNumber - 1];
        const settled = settleWager(balances[index], stake, outcome);
        balances[index] = settled.balance;
        return { playerId: player.playerId, score, ...settled.record };
      });
      rounds.push({ roundNumber, houseScore, players: roundPlayers });
    }

    sendJson(response, 200, assembleHistory(rounds));
  });
}

export = { createGameServer };

if (require.main === module) {
  const server = createGameServer();
  server.listen(Number(process.env.PORT ?? 3000), "127.0.0.1", () => {
    console.log(`Casino Darts is running at http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  });
}
