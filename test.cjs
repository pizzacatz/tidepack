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
