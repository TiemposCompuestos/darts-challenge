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
    const previousBalances = /*__OPENING_BALANCES__*/[];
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