const assert = require("node:assert/strict");
const { start, play, rank, move, settle } = Function(
  require("fs").readFileSync("game.js", "utf8") +
    ";return {start,play,rank,move,settle}",
)();
for (let n = 2; n <= 8; n++)
  for (let k = 0; k < 50; k++) {
    let s = start(Array(n).fill("player"), 0);
    assert(!play(s, 1, "roll"));
    if (n >= 6) assert(play(s, 0, "pair", 1));
    let count = 0;
    while (!s.over) {
      assert(play(s, s.turn, "roll"));
      assert(++count < 200);
      assert.equal(rank(s).length, 5);
      assert.equal(Object.values(s.board).flat().length, 7);
    }
  }
let s = start(["a", "b"], 0);
s.board = { 1: [0, 1], 2: [2, 3, 4], 15: [5, 6] };
assert(play(s, 0, "tile", 3, -1));
move(s, 0, 2);
assert.deepEqual(s.board[2], [0, 1, 2, 3, 4]);
assert.equal(s.players[0].cash, 4);
assert(play(s, 1, "bet", 4, 0));
assert(play(s, 0, "ticket", 4));
assert(!play(s, 1, "bet", 4, 1));
settle(s, true);
assert.deepEqual(
  s.players.map((p) => p.cash),
  [9, 11],
);
assert.equal(s.receipts[0].rows[0].tile, 1);
assert.equal(s.receipts[0].rows[0].tickets, 5);
assert.equal(s.receipts[0].reveals[0].v, 8);
assert.equal(s.receipts[0].rows[1].total, 3);
const closeRace = start(["A", "B"], 0);
closeRace.board = { 16: [0, 1, 2, 3, 4], 1: [5, 6] };
assert(play(closeRace, 0, "roll"));
assert(closeRace.over);
assert(closeRace.last.flight.group.length > 0);
assert.equal(closeRace.receipts[0].rows[0].rolls, 1);
// The pyramid always retains one die at settlement.
const leg = start(["A", "B"], 0);
leg.board = { 1: [0, 1, 2, 3, 4], 16: [5, 6] };
for (let i = 0; i < 4; i++) {
  assert(play(leg, leg.turn, "roll"));
  assert.equal(leg.leg, 1);
}
assert(play(leg, leg.turn, "roll"));
assert.equal(leg.leg, 2);
assert.equal(leg.dice.length, 6);
assert.deepEqual(
  leg.receipts[0].rows.map((r) => r.rolls),
  [3, 2],
);
// Neither a high leg number nor an empty ticket supply ends a race.
const longRace = start(["A", "B"], 0);
longRace.leg = 99;
longRace.board = { 1: [0, 1, 2, 3, 4], 16: [5, 6] };
for (let j = 0; j < 5; j++) assert(play(longRace, longRace.turn, "roll"));
assert.equal(longRace.leg, 100);
assert(!longRace.over);
for (const k of [0, 5]) {
  const race = start(["A", "B"], 0);
  race.board = { 1: [5, 6], 16: [0, 1, 2, 3, 4] };
  race.dice = [k];
  assert(play(race, 0, "roll"));
  assert(race.over);
  assert(k === 5 ? race.last.flight.to < 1 : race.last.flight.to > 16);
  assert(!play(race, 1, "roll"));
}

// Row-major order from the 5 by 3 ticket sheet.
const faces = ["Blue", "Green", "Purple", "Red", "Yellow"].flatMap((color) =>
  [5, 3, 2].map((value) => [color, value]),
);
const client = require("fs").readFileSync("table.js", "utf8");
const ticketFace = Function(
  client.slice(
    client.indexOf("function ticketFace("),
    client.indexOf("function ticket(c)"),
  ) + ";return ticketFace",
)();
for (const [c, color] of [
  "Blue",
  "Green",
  "Red",
  "Yellow",
  "Purple",
].entries()) {
  const table = start(["A", "B"], 0);
  for (const value of [5, 3, 2, 2]) {
    assert.deepEqual(faces[ticketFace(color, table.stock[c][0])], [
      color,
      value,
    ]);
    const i = table.turn;
    assert(play(table, i, "ticket", c));
    assert.deepEqual(table.players[i].tickets.at(-1), [c, value]);
  }
  assert.equal(ticketFace(color, table.stock[c][0]), null);
  assert(!play(table, table.turn, "ticket", c));
}

const { facesRight, hopRoute } = Function(
  client.slice(
    client.indexOf("function facesRight("),
    client.indexOf("async function hopGroup("),
  ) + ";return {facesRight,hopRoute}",
)();
for (let x = 1; x <= 16; x++) {
  for (let c = 0; c < 7; c++) {
    const clockwise = x <= 6 || x >= 14;
    assert.equal(facesRight(c, x), c < 5 ? clockwise : !clockwise);
  }
}
assert.deepEqual(
  hopRoute({ from: 5, via: 8, to: 7, n: 3, delta: -1 }),
  [6, 7, 8, 7],
);
assert.deepEqual(
  hopRoute({ from: 14, via: 12, to: 11, n: 2, delta: 1 }),
  [13, 12, 11],
);

const { assignCharacters } = require("./game.js");
assert.deepEqual(assignCharacters([null, 0, 4, null]), [1, 0, 4, 2]);
for (let count = 2; count <= 8; count++) {
  const race = start(Array(count).fill("Seat"));
  assert.deepEqual(
    [...race.order].sort(),
    Array.from({ length: count }, (_, i) => i),
  );
  assert.equal(race.first, race.turn);
  race.board = { 1: [0, 1, 2, 3, 4], 16: [5, 6] };
  for (let i = 0; i < 5; i++) {
    const expected = race.order[(race.order.indexOf(race.turn) + 1) % count];
    assert(play(race, race.turn, "roll"));
    assert.equal(race.turn, expected);
  }
  assert.equal(race.first, race.turn);
}

const finale = start(["A", "B"], 0);
finale.board = { 1: [0, 1, 2, 3, 4], 15: [5, 6] };
finale.players[0].cash = 0;
finale.bets = [
  [
    [0, 4],
    [1, 4],
  ],
  [
    [0, 2],
    [1, 0],
    [0, 0],
  ],
];
settle(finale, true);
assert.deepEqual(
  finale.receipts[0].reveals.map(({ k, i, v }) => [k, i, v]),
  [
    [1, 0, -1],
    [1, 1, 8],
    [1, 0, 5],
    [0, 0, 8],
    [0, 1, 5],
  ],
);
assert.equal(finale.players[0].cash, 13);

for (let trial = 0; trial < 100; trial++) {
  const initial = start(["A", "B"]);
  const replay = {};
  for (const [c, n] of initial.opening) {
    assert(n >= 1 && n <= 3);
    (replay[c < 5 ? n : 17 - n] ??= []).push(c);
  }
  assert.deepEqual(initial.board, replay);
  assert.equal(new Set(initial.opening.map(([c]) => c)).size, 7);
  assert.equal(initial.dice.length, 6);
}

const payouts = start(["A", "B", "C", "D", "E", "F"], 2);
payouts.board = { 1: [4, 3, 2, 1, 0], 15: [5, 6] };
payouts.players[0].tickets = [
  [0, 2],
  [1, 5],
  [3, 3],
];
payouts.players[1].tickets = [
  [0, 5],
  [1, 3],
];
payouts.players[2].tickets = [
  [0, 2],
  [1, 2],
  [1, 2],
  [3, 5],
];
payouts.players[3].tickets = [
  [0, 3],
  [3, 2],
  [3, 2],
];
payouts.players[4].tickets = [
  [5, 1],
  [2, 5],
  [4, 5],
];
payouts.players[4].cash = 0;
payouts.players[5].partner = 1;
payouts.players[1].partner = 5;
settle(payouts, false);
const paid = payouts.receipts[0];
assert.deepEqual(
  paid.stages.map((s) => s.kind),
  [0, 1, "rolls", "bonus", 2, 3, 4],
);
assert.deepEqual(paid.stages[0].payments, [
  [1, 5],
  [3, 3],
  [2, 2],
  [0, 2],
]);
assert.deepEqual(paid.stages[1].payments, [
  [2, 2],
  [0, 1],
  [1, 1],
]);
assert.deepEqual(paid.stages[5].payments, [
  [2, -1],
  [3, -2],
  [0, -1],
]);
const money = paid.rows.map((r) => r.open + r.tile);
for (const stage of paid.stages)
  for (const [i, v] of stage.payments) {
    money[i] += v;
    assert(money[i] >= 0);
  }
assert.deepEqual(
  money,
  paid.rows.map((r) => r.total),
);
