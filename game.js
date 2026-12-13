const colors = ["Blue", "Green", "Red", "Yellow", "Purple", "Black", "White"],
  racers = [0, 1, 2, 3, 4];
const pick = (a) => a[Math.floor(Math.random() * a.length)],
  die = () => pick([1, 2, 3]);
// Unclaimed characters are previews. Only explicit choices reserve a portrait.
function assignCharacters(picks) {
  const available = Array.from({ length: 8 }, (_, i) => i).filter(
    (i) => !picks.includes(i),
  );
  return picks.map((c) => c ?? available.shift());
}
function reset(s) {
  s.first = s.turn;
  s.rolled = [];
  s.dice = [...racers, 5];
  s.stock = racers.map(() => [5, 3, 2, 2]);
  for (let p of s.players)
    Object.assign(p, { tickets: [], tile: null, partner: null });
}
function start(names, turn) {
  // Keep seat IDs stable for private cards, partners and reconnections.
  const order = names.map((_, i) => i);
  if (turn === undefined) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    turn = pick(order);
  }
  let s = {
    order,
    players: names.map((name) => ({ name, cash: 3 })),
    first: turn,
    turn,
    leg: 1,
    board: {},
    opening: [],
    bets: [[], []],
    log: [],
  };
  reset(s);
  for (let group of [[...racers], [5, 6]])
    while (group.length) {
      let c = group.splice(group.indexOf(pick(group)), 1)[0];
      const n = die();
      s.opening.push([c, n]);
      (s.board[c < 5 ? n : 17 - n] ??= []).push(c);
    }
  return s;
}
function rank(s) {
  return Object.keys(s.board)
    .sort((a, b) => b - a)
    .flatMap((k) => s.board[k].slice().reverse())
    .filter((c) => c < 5);
}
function legal(s, i, x) {
  return (
    Number.isInteger(x) &&
    x >= 2 &&
    x <= 16 &&
    !s.board[x]?.length &&
    s.players.every(
      (p, j) => !p.tile || Math.abs(p.tile.x - x) > (i === j ? 0 : 1),
    )
  );
}
function move(s, c, n) {
  let b = s.board,
    pos = (c) => +Object.keys(b).find((x) => b[x].includes(c));
  if (c === 5) {
    let a = b[pos(5)],
      d = b[pos(6)],
      u = a.indexOf(5),
      v = d.indexOf(6);
    let loaded = (arr, k) => arr.slice(k + 1).some((x) => x < 5);
    c =
      a === d && Math.abs(u - v) === 1
        ? a[Math.max(u, v)]
        : loaded(a, u) !== loaded(d, v)
          ? loaded(a, u)
            ? 5
            : 6
          : pick([5, 6]);
  }
  let x = pos(c),
    group = b[x].splice(b[x].indexOf(c)),
    dir = c < 5 ? 1 : -1;
  const from = x;
  x += dir * n;
  let owner = s.players.find((p) => p.tile?.x === x),
    delta = owner?.tile.d || 0;
  if (owner) {
    owner.cash++;
    x += dir * delta;
  }
  s.flight = {
    from,
    via: from + dir * n,
    to: x,
    group,
    n,
    delta,
    owner: s.players.indexOf(owner),
  };
  let pile = (b[x] ??= []);
  if (delta < 0) pile.unshift(...group);
  else pile.push(...group);
  s.log.unshift(
    s.players[s.turn].name +
      " rolled " +
      colors[c] +
      " " +
      n +
      (group.length > 1
        ? " carrying " +
          group
            .slice(1)
            .map((k) => colors[k])
            .join(", ")
        : "") +
      " · " +
      from +
      (owner ? " → " + (x - dir * delta) : "") +
      " → " +
      x +
      (owner ? " · " + owner.name + " +E£1" : ""),
  );
  return x < 1 || x > 16;
}
// Keep the public ticket breakdown before reset clears the table. Begin at
// the camel marker for this leg, not the new starter after settlement.
function payoutStages(s, receipt) {
  const order = s.order ?? s.players.map((_, i) => i);
  const first = order.indexOf(s.first);
  const seats = order.slice(first).concat(order.slice(0, first));
  const stages = [];
  function add(kind, amount, sort = false) {
    const payments = seats.map((i) => [i, amount(i)]).filter(([, v]) => v);
    if (sort) payments.sort((a, b) => b[1] - a[1]);
    if (payments.length || typeof kind === "number")
      stages.push({ kind, payments });
  }
  receipt.order.forEach((c, pos) => {
    // Credit all earned coins before collecting losses so the floor at zero
    // gives the same result as settling the leg in one transaction.
    if (pos === 2) {
      add("rolls", (i) => receipt.rows[i].rolls);
      add("bonus", (i) => receipt.rows[i].bonus);
    }
    add(
      c,
      (i) =>
        s.players[i].tickets.reduce(
          (sum, [color, v]) =>
            color !== c ? sum : sum + (pos === 0 ? v : pos === 1 ? 1 : -1),
          0,
        ),
      pos < 2,
    );
  });
  const balances = receipt.rows.map((r) => r.open + r.tile);
  for (const stage of stages)
    for (const payment of stage.payments) {
      const i = payment[0];
      payment[1] = Math.max(-balances[i], payment[1]);
      balances[i] += payment[1];
    }
  return stages;
}
function settle(s, end) {
  let r = rank(s),
    ps = s.players;
  let values = ps.map((p) =>
    p.tickets.map(([c, v]) =>
      c === 5 ? 1 : c === r[0] ? v : c === r[1] ? 1 : -1,
    ),
  );
  const receipt = { leg: s.leg, order: r, rows: [], reveals: [] };
  (s.receipts ??= []).unshift(receipt);
  ps.forEach((p, i) => {
    let gain =
      values[i].reduce((a, b) => a + b, 0) +
      Math.max(0, ...(values[p.partner] || []));
    const rolls = p.tickets.filter(([c]) => c === 5).length,
      bonus = Math.max(0, ...(values[p.partner] || [])),
      before = p.cash;
    p.cash = Math.max(0, p.cash + gain);
    receipt.rows.push({
      open: p.open ?? 3,
      tile: before - (p.open ?? 3),
      tickets: gain - rolls - bonus,
      rolls,
      bonus,
      total: p.cash,
    });
    p.open = p.cash;
  });
  receipt.stages = payoutStages(s, receipt);
  s.log.unshift(
    "Leg " +
      s.leg +
      " · " +
      colors[r[0]] +
      " first, " +
      colors[r[1]] +
      " second",
  );
  if (end) {
    [1, 0].forEach((k) => {
      const deck = s.bets[k];
      let hits = 0;
      for (let [i, c] of deck) {
        let v = c === r[k ? 4 : 0] ? ([8, 5, 3, 2][hits++] ?? 1) : -1;
        receipt.reveals.push({ i, c, k, v });
        ps[i].cash = Math.max(0, ps[i].cash + v);
        s.log.unshift(
          ps[i].name +
            " · " +
            colors[c] +
            (k ? " last " : " first ") +
            (v > 0 ? "+E£" : "−E£") +
            Math.abs(v),
        );
      }
    });
    s.over = true;
  } else {
    s.leg++;
    reset(s);
  }
}
function play(s, i, type, c, d) {
  if (s.over || s.turn !== i) return false;
  let ps = s.players,
    p = ps[i],
    msg = "",
    end = false;
  if (type === "roll") {
    let k = pick(s.dice);
    s.dice.splice(s.dice.indexOf(k), 1);
    p.tickets.push([5, 1]);
    end = move(s, k, die());
    (s.rolled ??= []).push({
      color: k,
      face: s.flight.group[0],
      n: s.flight.n,
    });
  } else if (type === "ticket" && racers.includes(c) && s.stock[c].length) {
    p.tickets.push([c, s.stock[c].shift()]);
    msg = " backed " + colors[c];
  } else if (type === "tile" && legal(s, i, c) && [1, -1].includes(d)) {
    p.tile = { x: c, d };
    msg = (d === 1 ? " cheers on " : " boos on ") + c;
  } else if (
    type === "bet" &&
    racers.includes(c) &&
    [0, 1].includes(d) &&
    !s.bets.flat().some(([j, k]) => i === j && k === c)
  ) {
    s.bets[d].push([i, c]);
    msg = " bet on the overall " + (d ? "loser" : "winner");
  } else if (
    type === "pair" &&
    ps.length >= 6 &&
    Number.isInteger(c) &&
    ps[c] &&
    c !== i &&
    p.partner === null &&
    ps[c].partner === null
  ) {
    p.partner = c;
    ps[c].partner = i;
    msg = " paired with " + ps[c].name;
  } else return false;
  s.last = {
    i,
    type,
    c: type === "bet" ? null : c,
    d,
    flight: type === "roll" ? s.flight : null,
  };
  delete s.flight;
  if (msg) s.log.unshift(p.name + msg);
  s.turn = s.order
    ? s.order[(s.order.indexOf(i) + 1) % ps.length]
    : (i + 1) % ps.length;
  if (end || s.dice.length <= 1) settle(s, end);
  s.log.length = Math.min(50, s.log.length);
  return true;
}
if (typeof module !== "undefined")
  module.exports = { start, play, assignCharacters };
