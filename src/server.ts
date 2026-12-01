import * as http from "node:http";
import type { AddressInfo } from "node:net";

interface Player {
  playerId: string;
  openingBalance: number;
}

interface FinalBalance {
  playerId: string;
  balance: number;
}

interface GameServerOptions {
  players?: Player[];
  nextThrow?: () => number;
}

interface RoundPlayer {
  playerId: string;
  score: number;
  stake: number;
  outcome: "win" | "loss";
  balance: number;
}

interface Round {
  roundNumber: number;
  houseScore: number;
  players: RoundPlayer[];
}

interface RosterEntry {
  playerId: string;
  balance: number;
  schedule: number[];
}

interface ThrowEntry {
  player: RosterEntry;
  score: number;
  outcome: "win" | "loss";
  stake: number;
}

const defaultPlayers: Player[] = [
  { playerId: "p1", openingBalance: 100 },
  { playerId: "p2", openingBalance: 100 },
];

function randomThrow(): number {
  return 1 + Math.floor(Math.random() * 20);
}

function formatLeaderboard(finalBalances: FinalBalance[]): string {
  return finalBalances.toSorted((a, b) => b.balance - a.balance)
    .map(({ playerId, balance }, index) => `${index + 1}. ${playerId} (${balance} credits)`)
    .join("\n");
}

function loadMockTournament() {
  return { name: "Friday darts", roundCount: 10, playerIds: ["p1", "p2"] };
}

function winProbabilityAgainst(houseScore: number): number {
  return (20 - houseScore) / 20;
}

function sendJson(response: http.ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(data));
}

const renderPage = (openingBalances: number[]): string => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Casino Darts</title>
  <style>
    :root { font: 100%/1.5 "Inter", system-ui, sans-serif; color: #173c31; background: #f5f4ed; }
    * { box-sizing: border-box; }
    body { margin: 0; }
    main { width: min(52rem, 100%); padding: clamp(1rem, 5vw, 3rem); margin: auto; }
    h1, h2, .total { font-family: "Baskervville", Georgia, serif; }
    h1 { margin: 0 0 1.25rem; font-size: clamp(2.8rem, 8vw, 4.6rem); font-weight: 500; letter-spacing: -.05em; }
    form { display: flex; align-items: center; flex-wrap: wrap; gap: 1rem 1.5rem; background: #123f32;
           color: white; padding: 1rem 1.25rem; border-radius: .5rem; }
    label { display: inline-flex; align-items: center; gap: .5rem; }
    input, button { font: inherit; }
    input[type=number] { width: 5rem; padding: .35rem; }
    input[type=checkbox] { width: 1.15rem; height: 1.15rem; accent-color: #d7ea85; }
    button { margin-left: auto; padding: .45rem 1.6rem; background: #dfec9f; color: #123f32;
             border: 0; border-radius: .3rem; cursor: pointer; font-weight: 700; }
    button:hover { background: #edf6c9; }
    button:disabled { opacity: .65; cursor: wait; }
    h2 { font-weight: 500; margin: 1.75rem 0 .65rem; }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    caption { text-align: left; padding: .55rem .65rem; background: #dfe7dc; font-weight: 650; }
    th, td { font-size: .94rem; padding: .35rem .55rem; text-align: right; border-bottom: 1px solid #cbd4c9; }
    th:first-child, td:first-child { text-align: left; }
    table + table { margin-top: 1.25rem; }
    .balance-step { display: inline-block; white-space: nowrap; }
    dl { display: flex; flex-wrap: wrap; gap: 1rem 3rem; border-top: 2px solid; padding-top: .75rem; }
    dd { margin: 0; font-size: 1.65rem; }
    #message { color: #922d23; }
    .rules { margin: -1rem 0 1.5rem; }
    .replay { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: center;
              gap: clamp(1rem, 4vw, 2rem); padding: 1.2rem; background: #fffdf7; border: 1px solid #cbd4c9; border-radius: .65rem; }
    canvas { display: block; width: 100%; height: auto; }
    .replay h2 { margin: 0 0 .5rem; }
    #round-picker { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; margin: .3rem 0 1rem; }
    #round-picker[hidden] { display: none; }
    #round-picker button { margin: 0; padding: .35rem .55rem; }
    #round-picker button:disabled { opacity: .45; cursor: default; }
    #throws { padding: 0; margin: .5rem 0; list-style: none; }
    #throws li { display: grid; grid-template-columns: 2rem 1fr; gap: 0 .5rem; align-items: center;
                 padding: .55rem 0; border-top: 1px solid #dfe7dc; }
    .dart-key { display: grid; place-items: center; border-radius: 50%; width: 1.65rem; height: 1.65rem;
                color: white; font-size: .85rem; font-weight: bold; }
    #throws small { grid-column: 2; font-size: .9rem; }
    .won { color: #11603d; font-weight: 650; }
    .lost { color: #903621; font-weight: 650; }
    @media (max-width: 38rem) { .replay { grid-template-columns: 1fr; } canvas { max-width: 22rem; margin: auto; } }
    @media (max-width: 30rem) { th, td { padding: .35rem .2rem; } button { margin-left: 0; } }
  </style>
</head>
<body><main>
  <h1>Casino Darts</h1>
  <p class="rules">Each player competes against the casino. Beat the casino’s dart to win your stake. The casino wins ties.</p>
  <form novalidate>
    <label>Round count <input id="count" type="number" value="10" step="1"></label>
    <label><input id="manipulate" type="checkbox"> Manipulate (casino wins)</label>
    <button type="submit">Run</button>
  </form>
  <p id="message" role="alert"></p>
  <section class="replay" aria-labelledby="board-title">
    <canvas id="board" width="720" height="720" role="img" aria-label="Dartboard with no throws yet"></canvas>
    <div>
      <h2 id="board-title">Dartboard</h2>
      <nav id="round-picker" aria-label="Dartboard rounds" hidden>
        <button id="previous-round" type="button">← Previous</button>
        <span id="round-position" aria-live="polite"></span>
        <button id="next-round" type="button">Next →</button>
      </nav>
      <p id="board-hint">Press Run to see the casino’s dart and each player’s reply.</p>
      <ul id="throws" aria-live="polite"></ul>
    </div>
  </section>
  <section id="results" aria-label="Run results"></section>
</main>
<script>
  const form = document.querySelector("form");
  const results = document.querySelector("#results");
  const message = document.querySelector("#message");

  function append(parent, tag, value) {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    parent.append(element);
    return element;
  }

  const sectors = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const dartColors = ["#a53324", "#195897", "#693e93"];
  const canvas = document.querySelector("#board");
  const previousRound = document.querySelector("#previous-round");
  const nextRound = document.querySelector("#next-round");
  let replayRounds = [];
  let roundIndex = 0;

  function playerName(id) {
    if (id === "p1") return "Player 1";
    if (id === "p2") return "Player 2";
    return id;
  }

  function drawBoard(darts) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 360, 360);
    ctx.clearRect(-180, -180, 360, 360);
    const step = Math.PI / 10;
    function disk(x, y, radius, fill) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    disk(0, 0, 178, "#19372e");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [index, score] of sectors.entries()) {
      const angle = index * step - Math.PI / 2;
      const segment = index % 2 === 0 ? "#34443e" : "#ede3c8";
      const ring = index % 2 === 0 ? "#a44938" : "#488064";
      for (const [radius, fill] of [[149, ring], [139, segment], [90, ring], [82, segment]]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, angle - step / 2, angle + step / 2);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = "#a99f88";
        ctx.lineWidth = .55;
        ctx.stroke();
      }
      ctx.font = "bold 15px system-ui";
      ctx.fillStyle = "#fff8e8";
      ctx.fillText(score, 163 * Math.cos(angle), 163 * Math.sin(angle));
    }
    disk(0, 0, 12, "#488064");
    disk(0, 0, 5, "#a44938");

    for (const dart of darts) {
      const angle = sectors.indexOf(dart.score) * step - Math.PI / 2;
      const x = dart.radius * Math.cos(angle);
      const y = dart.radius * Math.sin(angle);
      // The point marks the hit. The flight carries the thrower's key.
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 7, y - 14);
      ctx.lineTo(x + 13, y - 8);
      ctx.closePath();
      ctx.fillStyle = "#162d28";
      ctx.fill();
      disk(x + 11, y - 12, 9, "#fffdf7");
      disk(x + 11, y - 12, 7.5, dart.color);
      ctx.fillStyle = "white";
      ctx.font = "bold 10px system-ui";
      ctx.fillText(dart.key, x + 11, y - 12);
    }
  }

  function displayRound() {
    const round = replayRounds[roundIndex];
    previousRound.disabled = roundIndex === 0;
    nextRound.disabled = roundIndex >= replayRounds.length - 1;
    document.querySelector("#round-position").textContent =
      round ? "Round " + round.roundNumber + " of " + replayRounds.length : "";
    const list = document.querySelector("#throws");
    list.replaceChildren();
    if (!round) {
      drawBoard([]);
      canvas.setAttribute("aria-label", "Dartboard with no throws yet");
      return;
    }
    const darts = [{ name: "Casino", score: round.houseScore, key: "C", color: dartColors[0], radius: 123 }];
    round.players.forEach((player, index) => {
      const won = player.outcome === "win";
      const result = won ? "Won" : "Lost";
      const tie = player.score === round.houseScore ? " · Casino wins the tie" : "";
      // Use distinct positions within single-score segments so equal throws stay visible.
      const radius = index === 0 ? 100 : 73 - 52 * index / round.players.length;
      darts.push({ name: playerName(player.playerId), score: player.score, key: String(index + 1),
        color: dartColors[1 + index % 2], radius,
        result: result + " " + player.stake + " credits" + tie, outcome: won ? "won" : "lost" });
    });
    drawBoard(darts);
    canvas.setAttribute("aria-label", "Round " + round.roundNumber + ". " +
      darts.map(dart => dart.name + " hit " + dart.score).join(". "));
    for (const dart of darts) {
      const item = append(list, "li");
      const key = append(item, "span", dart.key);
      key.className = "dart-key";
      key.style.backgroundColor = dart.color;
      append(item, "strong", dart.name + " hit " + dart.score);
      if (dart.result) append(item, "small", dart.result).className = dart.outcome;
    }
  }

  function setReplay(rounds) {
    replayRounds = rounds;
    roundIndex = 0;
    document.querySelector("#round-picker").hidden = rounds.length === 0;
    document.querySelector("#board-hint").hidden = rounds.length > 0;
    displayRound();
  }

  previousRound.addEventListener("click", () => {
    roundIndex--;
    displayRound();
  });
  nextRound.addEventListener("click", () => {
    roundIndex++;
    displayRound();
  });
  setReplay([]);

  function showRun(game) {
    setReplay(game.rounds);
    append(results, "h2", "Round history");
    const previousBalances = ${JSON.stringify(openingBalances)};
    for (const round of game.rounds) {
      const table = append(results, "table");
      append(table, "caption", "Round " + round.roundNumber);
      const header = table.createTHead().insertRow();
      for (const label of ["Thrower", "Score", "Stake", "Outcome", "Balance"]) {
        append(header, "th", label).scope = "col";
      }
      const body = table.createTBody();
      const casino = body.insertRow();
      append(casino, "th", "Casino").scope = "row";
      append(casino, "td", round.houseScore);
      casino.insertCell().colSpan = 3;
      for (const [index, player] of round.players.entries()) {
        const row = body.insertRow();
        append(row, "th", playerName(player.playerId)).scope = "row";
        append(row, "td", player.score);
        append(row, "td", player.stake);
        const won = player.outcome === "win";
        append(row, "td", won ? "Won" : "Lost").className = won ? "won" : "lost";
        const balanceCell = append(row, "td");
        const sign = won ? " + " : " − ";
        append(balanceCell, "span", previousBalances[index] + sign + player.stake + " expected").className = "balance-step";
        balanceCell.append(" ");
        append(balanceCell, "strong", "→ " + player.balance).className = "balance-step";
        previousBalances[index] = player.balance;
      }
    }
    append(results, "h2", "Final balances");
    const summary = append(results, "dl");
    for (const player of game.finalBalances) {
      const entry = append(summary, "div");
      append(entry, "dt", playerName(player.playerId));
      append(entry, "dd", player.balance + " credits").className = "total";
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = true;
    results.replaceChildren();
    setReplay([]);
    message.textContent = "";
    try {
      const response = await fetch("/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundCount: document.querySelector("#count").valueAsNumber,
          manipulate: document.querySelector("#manipulate").checked,
        }),
      });
      const data = await response.json();
      if (response.ok) showRun(data);
      else message.textContent = data.error;
    } catch {
      message.textContent = "Could not load the run. Try again.";
    } finally {
      button.disabled = false;
    }
  });
</script>
</body></html>`;

function createGameServer({ players = defaultPlayers, nextThrow = randomThrow }: GameServerOptions = {}): http.Server {
  const schedulesByRoundCount = new Map();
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

    let config: unknown;
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      config = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return sendJson(response, 400, { error: "Send the run settings as valid JSON." });
    }
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      return sendJson(response, 400, { error: "Run settings must be a JSON object." });
    }
    const { roundCount, manipulate } = config as {
      roundCount?: unknown;
      manipulate?: unknown;
    };
    const limit = Math.min(...players.map(player => player.openingBalance));
    if (typeof roundCount !== "number" || !Number.isInteger(roundCount) || roundCount < 1 || roundCount > limit) {
      return sendJson(response, 400, { error: `Round count must be a whole number from 1 to ${limit}.` });
    }
    if (typeof manipulate !== "boolean") {
      return sendJson(response, 400, { error: "Manipulate must be true or false." });
    }

    const roster: RosterEntry[] = players.map(({ playerId, openingBalance }) => {
      if (!schedulesByRoundCount.has(roundCount)) {
        const baseStake = Math.floor(openingBalance / roundCount);
        const schedule = Array<number>(roundCount).fill(baseStake);
        schedule[roundCount - 1] += openingBalance % roundCount;
        schedulesByRoundCount.set(roundCount, schedule);
      }
      return { playerId, balance: openingBalance, schedule: schedulesByRoundCount.get(roundCount)! };
    });

    const rounds: Round[] = [];
    for (let roundNumber = 1; roundNumber <= roundCount; roundNumber++) {
      const houseScore = manipulate ? 20 : nextThrow();
      const throws: ThrowEntry[] = roster.map(player => {
        const score = manipulate ? randomThrow() : nextThrow();
        const outcome = score > houseScore ? "win" : "loss";
        const stake = player.schedule[roundNumber - 1];
        return { player, score, outcome, stake };
      });
      const winners = throws.filter(entry => entry.outcome === "win");
      if (winners.length) {
        const payout = winners.reduce((sum, entry) => sum + entry.stake, 0);
        winners[0].player.balance += payout;
      }
      const settlements = throws.map(({ player, score, outcome, stake }) => {
        if (outcome === "loss") player.balance -= stake;
        return { playerId: player.playerId, score, stake, outcome, balance: player.balance };
      });
      rounds.push({ roundNumber, houseScore, players: settlements });
    }
    const finalBalances: FinalBalance[] = rounds.at(-1)!.players.map(({ playerId, balance }) => ({ playerId, balance }));
    sendJson(response, 200, { rounds, finalBalances });
  });
}

export = { createGameServer };

if (require.main === module) {
  const server = createGameServer();
  server.listen(Number(process.env.PORT ?? 3000), "127.0.0.1", () => {
    console.log(`Casino Darts is running at http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  });
}
