# Casino Darts

Game designers use Casino Darts to play through proposed wagering rules with fictional credits. Two players compete independently against the same casino throw. Designers use the round history to check whether each player received or spent the credits their result called for.

## User report

> “I left Manipulate unchecked and ran ten rounds. In one round both players beat the casino. Both rows said ‘Won’ and both stakes were 10 credits, but Player 1’s balance went up by 20 and Player 2’s stayed the same. I expected each player to gain 10.”

To see what the designer saw, run ten rounds with **Manipulate** unchecked. In **Round history**, find a round where both players won and compare each balance with that player's balance one round earlier. For round one, compare against the 100 opening credits. Throws are random, so you may need another run. Use **← Previous** and **Next →** to revisit the throws on the board.

## Run locally

Use Node.js 24 and a browser. From this directory:

```sh
npm install        # once
npm run build      # compile src/ and copy the client assets to dist/
npm start          # serve on http://127.0.0.1:3000/
npm run typecheck  # strict type check, no output files
npm run lint:client # syntax-check the browser script
npm test           # build, lint the client, then run the full suite
```

`npm start` requires a prior build. Open `http://127.0.0.1:3000/`; if that port is busy, set the `PORT` environment variable to a free port and open the address printed at startup.

`npm start` persists completed runs in SQLite at `data/casino-darts.sqlite`. Set `DARTS_DB` to another path, or to `:memory:`, to change or disable on-disk persistence.

## Design

### Project layout

| Path | Responsibility |
| --- | --- |
| `src/server.ts` | HTTP factory: `GET /`, `POST /runs`, the round loop and JSON responses |
| `src/validation.ts` | Parses the request body; returns a `RunConfig` or the single 400 error string |
| `src/stakes.ts` | `planStakes(openingBalance, roundCount)`: quotient per round, remainder on the last |
| `src/outcome.ts` | `outcomeAgainst(houseScore, score)`: win only when the score beats the house |
| `src/settlement.ts` | `settleWager(balance, stake, outcome)`: the only balance arithmetic |
| `src/history.ts` | `assembleHistory(rounds)`: `{ rounds, finalBalances }` derived from the last round |
| `src/run-store.ts` | `openRunStore(databasePath)`: optional SQLite audit log for completed runs |
| `src/logging.ts` | `RequestLogEntry`, `RequestLogger` and the JSON-line console logger |
| `src/page.ts` | `renderPage(openingBalances)`: reads and inlines the client template for `GET /` |
| `src/client/` | `index.html`, `styles.css` and `app.js`: the browser client, kept as separate lintable files |
| `scripts/copy-client.js` | Copies `src/client/` into `dist/client/` during the build |
| `src/random.ts` | Throw sources: `Math.random` by default, a seeded mulberry32 sequence for replay |
| `src/types.ts` | Shared types such as `Round`, `RoundPlayer`, `Outcome` and `RunConfig` |

The original HTTP smoke tests remain in `server.test.js` at the repository root. The HTTP characterization tests, the payout regression and the per-module unit tests live in `test/` and `test/unit/`, with shared helpers in `support/helpers.js`. `test/fixtures/home.html` freezes the exact `GET /` response.

### Where settlement lives

`settleWager(balance, stake, outcome)` in `src/settlement.ts` is the only place a balance changes: a win adds the stake, a loss subtracts it, and the returned record carries the same balance. `src/server.ts` validates the request, calls `settleWager` once per player per round and serialises the result; `src/history.ts` derives `finalBalances` from the last round.

Both players start at 100 credits, and a run uses a single stake plan computed once from the first player's opening balance and shared by both players. Non-default rosters are out of scope.

### Run persistence

`src/run-store.ts` uses Node's built-in `node:sqlite` module. When `createGameServer({ databasePath })` receives a path, every valid `POST /runs` attempts one insert and rejected requests insert none. If the insert fails, the error is logged to stderr and no row is written:

```sql
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  round_count INTEGER NOT NULL,
  manipulate INTEGER NOT NULL CHECK (manipulate IN (0, 1)),
  request_json TEXT NOT NULL,
  response_json TEXT NOT NULL
);
```

The HTTP response is unchanged. `npm start` defaults `databasePath` to `data/casino-darts.sqlite`; the factory itself defaults to no persistence, and `:memory:` keeps runs only for the life of the process. Inspect audit rows with:

```sh
sqlite3 data/casino-darts.sqlite \
  'select id, created_at, round_count, manipulate from runs order by id desc limit 5'
```

### Health and logging

`GET /health` returns `200 application/json` with `{"status":"ok"}`. Unknown routes keep returning 404.

When `npm start` runs, every response writes one JSON line to stdout with `ts`, `method`, `path`, `status` and `durationMs`. The factory emits no response log unless you pass `logger`; failed audit inserts go to stderr. Tests use their own collector. Request bodies are never logged. The listener defaults to `127.0.0.1`; set `HOST=0.0.0.0` to accept connections from outside the host.

### Docker

The included `Dockerfile` builds on Node 24, runs as the unprivileged `node` user, stores SQLite under `/app/data`, and uses `/health` for its container health check.

```sh
docker build -t casino-darts .
docker run --rm -p 3000:3000 -v casino-darts-data:/app/data casino-darts
curl http://127.0.0.1:3000/health
```

### Worked round

The worked round is the one asserted in `test/payout-regression.test.js`: one round, opening balances of 100 each, and thrown scores of 5 (house), 10 (p1) and 15 (p2).

| Step | Calculation | Balance |
| --- | --- | --- |
| Stake plan | `planStakes(100, 1)` → `[100]`; quotient 100, remainder 0 | — |
| p1 | 10 beats 5 → win → 100 + 100 | 200 |
| p2 | 15 beats 5 → win → 100 + 100 | 200 |

`finalBalances` is therefore `[{ "playerId": "p1", "balance": 200 }, { "playerId": "p2", "balance": 200 }]`. The starter produced `p1 300, p2 100` because it pooled both winners' stakes onto the first winner.

## Game rules

- Each run starts with two players, `p1` and `p2`, at 100 fictional whole credits apiece. The round count must be a whole number from 1 through the smallest opening balance. An invalid request ends before the first throw.
- At the start of a run, compute one stake plan from the first player's opening balance (100 by default) and share it with both players. Use the whole-number quotient as the stake for the first rounds and add the remainder to the last stake. For 100 credits across three rounds the stakes are 33, 33 and 34. An early win leaves later stakes unchanged.
- In each round the house throws once, then each player throws once. Default throws are whole numbers from 1 to 20. Beating the house earns the stake. Tying or scoring lower costs the stake.
- In ordinary play the throws are random. **Manipulate** makes the house win every comparison. Settling all the scheduled losses should spend each player's opening credits by the final round. The round history must account for every final balance.

## Assignment

Reproduce the designer’s report and fix the backend so each winning player receives their own payout. Add a repeatable regression test with known throws. Run it against the starter and your repair: it should identify the first incorrect player balance in the starter and pass with your fix.

Refactor the backend so another engineer can follow one player's wager from the run settings through the throw, settlement and balance recorded in history. Preserve the web client and its HTTP contract. Briefly explain where your design puts responsibility for settling a wager and use one round from your test to show how both balances are calculated.

## Submission and design choices

Write the Node.js backend in TypeScript and submit your solution as a pull request (PR). You’re welcome to use any backend framework and add a database if the design calls for one.

Organize the refactor so another engineer can follow it. A monorepo is an option. You’re encouraged to improve the unit tests, add integration or end-to-end tests, document the app, or extend it with features that fit the existing contract. Choose what helps your solution.

## Interfaces to preserve

`GET /` serves the complete client. `POST /runs` accepts JSON such as `{"roundCount":10,"manipulate":true}`. Both fields are required. On success the server returns HTTP 200 with these JSON fields, in round order and player seed order.

| Field | Contents |
| --- | --- |
| `rounds[]` | One-based `roundNumber`, shared `houseScore`, and `players[]` |
| `rounds[].players[]` | `playerId`, `score`, actual `stake`, `outcome` (`win` or `loss`), and `balance` after the round |
| `finalBalances[]` | `playerId` and final `balance` |

Invalid input returns HTTP 400 with a JSON object containing a single `error` string, which the client displays.

For repeatable tests, import `createGameServer({ players, nextThrow, seed, databasePath, logger })` from `./dist/server.js`. All options are optional. Supply players as an ordered array of `{ playerId, openingBalance }` and ordinary scores with a zero-argument `nextThrow()` function in house-then-player order; injected `nextThrow()` values are recorded verbatim and are not range-checked. The factory returns an HTTP server you can start on a free port and close after the test. Pass `seed` to replay an exact run: the same seed produces the same throws, including under **Manipulate**. For ordinary runs `nextThrow` takes precedence over `seed`, and `seed` over `Math.random`; under **Manipulate**, a supplied seed replays the player throws while an unseeded run stays random and does not consume `nextThrow`. The seed is a factory option only; a `seed` field in the request body is ignored like any other unknown field. Pass `databasePath` to persist completed runs; omit it for no persistence, or use `:memory:` for an in-memory audit log. Pass `logger(entry)` to receive one structured log object per response; omit it to suppress response logs (failed audit inserts still go to stderr).
