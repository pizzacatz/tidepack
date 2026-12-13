// Run in Node against the real Worker code with a stubbed Siteverify response.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import engine from "./game.js";
const code = readFileSync("server.mjs", "utf8")
  .replace(/^import .*$/gm, "")
  .replace("export default", "const worker=")
  .replace("export class", "class");
const { worker, Tables } = Function(
  "DurableObject",
  "engine",
  "fetch",
  code + ";return {worker,Tables}",
)(
  class {
    constructor(ctx) {
      this.ctx = ctx;
    }
  },
  engine,
  async (_, o) =>
    Response.json({
      hostname: "example.org",
      success: o.body.get("response") === "valid",
      action: "create",
    }),
);
const db = new DatabaseSync(":memory:");
const sql = {
  exec(q, ...params) {
    if (q.startsWith("CREATE")) return db.exec(q);
    const rows = db.prepare(q).all(...params);
    return { one: () => rows[0], toArray: () => rows };
  },
};
const sockets = [];
const tables = new Tables({
  storage: { sql, setAlarm() {} },
  getWebSockets: () => sockets,
});
const env = {
  EDGE: { limit: () => ({ success: true }) },
  TABLES: { getByName: () => tables },
  HOST_PASSWORD: "demo",
  TURNSTILE_SECRET: "stub",
  ORIGIN: "https://example.org",
};
async function request(password, challenge) {
  const body = JSON.stringify({ password, challenge, name: "Guest", room: "" });
  return worker.fetch(
    new Request("https://example.org/seat", {
      method: "POST",
      body,
      headers: { origin: env.ORIGIN, "content-length": String(body.length) },
    }),
    env,
  );
}
assert.equal((await request("wrong", "valid")).status, 403);
assert.equal((await request("demo", "invalid")).status, 403);
const { id } = await (await request("demo", "valid")).json();
assert(id);
tables.seat("guest", id, "B");
function socket(me) {
  const a = { id, me, times: [] };
  return {
    readyState: 1,
    deserializeAttachment: () => a,
    serializeAttachment(info) {
      Object.assign(a, info);
    },
    send(data) {
      this.view = JSON.parse(data);
    },
    close(code) {
      this.code = code;
    },
  };
}
sockets.push(socket(0), socket(1));
const send = (i, revision, ...args) =>
  tables.webSocketMessage(sockets[i], JSON.stringify({ revision, args }));
send(1, 2, "start", 0);
assert.equal(tables.read(id).state, null);
send(0, 2, "start", 0);
const starter = tables.read(id).state.turn;
assert.equal(sockets[0].view.state.opening.length, 7);
assert.deepEqual(sockets[0].view.state.opening, sockets[1].view.state.opening);
send(1 - starter, 3, "roll");
send(0, 2, "roll");
assert.equal(tables.read(id).revision, 3);
send(starter, 3, "bet", 2, 0);
assert.equal(sockets[1 - starter].view.state.bets[0][0][1], null);
assert.equal(sockets[starter].view.state.bets[0][0][1], 2);
tables.webSocketMessage(sockets[0], "x".repeat(4097));
assert.equal(sockets[0].code, 4008);
sockets.length = 0;
for (let i = 0; i < 5; i++) assert(tables.seat("host", "", "a").id);
assert(tables.seat("host", "", "a").error);
for (let i = 0; i < 44; i++) assert(tables.seat("h" + i, "", "a").id);
assert(tables.seat("blocked", "", "a").error);
db.exec("UPDATE rooms SET expires=0");
await tables.alarm();
assert.equal(db.prepare("SELECT count(*) n FROM rooms").get().n, 0);
const second = tables.seat("alpha", "", "Alex");
tables.seat("beta", second.id, "B");
tables.seat("gamma", second.id, "C");
sockets.push(socket(0), socket(2));
for (const s of sockets) s.deserializeAttachment().id = second.id;
send(0, 3, "vacate", 1);
assert.deepEqual(tables.read(second.id).names, ["Alex", "C"]);
assert.equal(sockets[1].view.me, 1);
send(0, 4, "start", 0);
send(tables.read(second.id).state.turn, 5, "bet", 4, 0);
assert.equal(sockets[1].view.state.last.c, null);
const game = tables.read(second.id);
game.state.over = true;
tables.save(second.id, game);
send(0, 6, "rematch");
assert.deepEqual(tables.read(second.id).state.votes, [0]);
send(1, 7, "rematch");
assert(!tables.read(second.id).state.over);
send(1, 8, "end");
assert(tables.read(second.id).state);
send(1, 8, "restart");
assert.equal(tables.read(second.id).revision, 8);
send(0, 8, "restart");
assert.equal(tables.read(second.id).state.leg, 1);
send(0, 9, "end");
assert.equal(tables.read(second.id).state, null);
assert.deepEqual(tables.read(second.id).names, ["Alex", "C"]);

sockets.forEach((s) => (s.deserializeAttachment().times = []));
send(1, 10, "character", 6);
assert.deepEqual(tables.read(second.id).picks, [null, 6]);
send(0, 11, "character", 6);
assert.equal(tables.read(second.id).revision, 11);
send(0, 11, "character", 5);
send(0, 12, "start");
assert.deepEqual(tables.read(second.id).picks, [5, 6]);
send(1, 13, "character", 4);
assert.deepEqual(tables.read(second.id).picks, [5, 6]);
