# Casino Darts

Game designers use Casino Darts to play through proposed wagering rules with fictional credits. Two players compete independently against the same casino throw. Designers use the round history to check whether each player received or spent the credits their result called for.

## User report

> “I left Manipulate unchecked and ran ten rounds. In one round both players beat the casino. Both rows said ‘Won’ and both stakes were 10 credits, but Player 1’s balance went up by 20 and Player 2’s stayed the same. I expected each player to gain 10.”

To see what the designer saw, run ten rounds with **Manipulate** unchecked. In **Round history**, find a round where both players won and compare each balance with that player's balance one round earlier. For round one, compare against the 100 opening credits. Throws are random, so you may need another run. Use **← Previous** and **Next →** to revisit the throws on the board.

## Run locally

Use Node.js 24 and a browser. From this directory:

```sh
npm install        # once
npm run build      # compile src/ to dist/
npm start          # serve on http://127.0.0.1:3000/
npm run typecheck  # strict type check, no output files
npm test           # build, then run the full suite
```

`npm start` requires a prior build. Open `http://127.0.0.1:3000/`; if that port is busy, set the `PORT` environment variable to a free port and open the address printed at startup.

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
| `src/page.ts` | `renderPage(openingBalances)`: the inline HTML/CSS/JS client |
| `src/types.ts` | Shared types such as `Round`, `RoundPlayer`, `Outcome` and `RunConfig` |

HTTP characterization tests, the payout regression and the per-module unit tests live in `test/` and `test/unit/`.

### Where settlement lives

`settleWager(balance, stake, outcome)` in `src/settlement.ts` is the only place a balance changes: a win adds the stake, a loss subtracts it, and the returned record carries the same balance. `src/server.ts` validates the request, calls `settleWager` once per player per round and serialises the result; `src/history.ts` derives `finalBalances` from the last round.

Both players start at 100 credits, and a run uses a single stake plan computed once from the opening balance and shared by both players. Non-default rosters are out of scope.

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
- At the start of a run, divide each player's own opening credits by the number of rounds. Use the whole-number quotient as the stake for the first rounds and add the remainder to the last stake. For 100 credits across three rounds the stakes are 33, 33 and 34. An early win leaves later stakes unchanged.
- In each round the house throws once, then each player throws once. Scores range from 1 to 20. Beating the house earns the stake. Tying or scoring lower costs the stake.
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

For repeatable tests, import `createGameServer({ players, nextThrow })` from `./dist/server.js`. Both options are optional. Supply players as an ordered array of `{ playerId, openingBalance }` and ordinary scores with a zero-argument `nextThrow()` function in house-then-player order. The factory returns an HTTP server you can start on a free port and close after the test.
