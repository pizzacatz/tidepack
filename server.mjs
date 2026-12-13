import { DurableObject } from "cloudflare:workers";
import engine from "./game.js";
const day = 86400000,
  token = () => crypto.randomUUID(),
  fail = (status = 403) => new Response("Unavailable", { status });
export default {
  async fetch(r, e) {
    if (r.headers.get("Origin") !== e.ORIGIN) return fail();
    const path = new URL(r.url).pathname,
      ws = path === "/live" && r.headers.get("Upgrade") === "websocket";
    if (!ws && (path !== "/seat" || r.method !== "POST")) return fail(404);
    const ip = r.headers.get("CF-Connecting-IP") || "local";
    if (!(await e.EDGE.limit({ key: ip })).success) return fail(429);
    const db = e.TABLES.getByName("family");
    if (ws) return db.fetch(r);
    const headers = {
      "Access-Control-Allow-Origin": e.ORIGIN,
      "Cache-Control": "no-store",
    };
    const error = (message, status = 403) =>
      Response.json({ error: message }, { headers, status });
    if (!(
      Number(r.headers.get("Content-Length")) > 0 &&
      Number(r.headers.get("Content-Length")) <= 4096
    ))
      return error("Invalid request", 413);
    const data = await r.json().catch(() => null);
    if (!data || typeof data.name !== "string" || typeof data.room !== "string")
      return error("Invalid request");
    const { room, password, challenge } = data,
      name =
        data.name
          .replace(/[^\p{L}\p{N} _-]/gu, "")
          .trim()
          .slice(0, 16) || "Guest";
    if (!e.HOST_PASSWORD || !e.TURNSTILE_SECRET)
      return error("Server not configured");
    if (typeof challenge !== "string") return error("Verification required");
    const verify = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: e.TURNSTILE_SECRET,
          response: challenge,
          remoteip: ip,
        }),
      },
    ).then((r) => r.json());
    if (
      !verify.success ||
      verify.hostname !== new URL(e.ORIGIN).hostname ||
      verify.action !== (room ? "join" : "create")
    )
      return error("Verification failed");
    if (!room && password !== e.HOST_PASSWORD)
      return error("Check the host password");
    const result = await db.seat(ip, room, name);
    return Response.json(result, { headers });
  },
};
export class Tables extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,data TEXT,expires INTEGER); CREATE TABLE IF NOT EXISTS limits(k TEXT,t INTEGER);",
    );
  }
  read(id) {
    const row = this.sql
      .exec("SELECT data FROM rooms WHERE id=? AND expires>?", id, Date.now())
      .toArray()[0];
    return row && JSON.parse(row.data);
  }
  save(id, v) {
    this.sql.exec(
      "INSERT OR REPLACE INTO rooms VALUES(?,?,?)",
      id,
      JSON.stringify(v),
      Date.now() + 30 * day,
    );
  }
  clean() {
    this.sql.exec("DELETE FROM limits WHERE t<=?", Date.now() - 3600000);
    this.sql.exec("DELETE FROM rooms WHERE expires<=?", Date.now());
  }
  async alarm() {
    this.clean();
    for (const ws of this.ctx.getWebSockets())
      if (!this.read(ws.deserializeAttachment().id)) ws.close(4001, "Expired");
    if (this.sql.exec("SELECT count(*) n FROM rooms").one().n)
      await this.ctx.storage.setAlarm(Date.now() + day);
  }
  seat(ip, id, name) {
    this.clean();
    if (
      !this.sql.exec("SELECT count(*) n FROM rooms").one().n &&
      !this.sql.exec("SELECT count(*) n FROM limits").one().n
    )
      this.ctx.storage.setAlarm(Date.now() + day);
    const k = (id ? "join" : "create") + ip,
      now = Date.now();
    if (
      this.sql
        .exec(
          "SELECT count(*) n FROM limits WHERE k=? AND t>?",
          k,
          now - (id ? 60000 : 3600000),
        )
        .one().n >= (id ? 20 : 5)
    )
      return { error: "Rate limit reached. Try later." };
    this.sql.exec("INSERT INTO limits VALUES(?,?)", k, now);
    let v;
    if (!id) {
      if (this.sql.exec("SELECT count(*) n FROM rooms").one().n >= 50)
        return { error: "Room limit reached" };
      id = token();
      v = { names: [], keys: [], state: null, revision: 0 };
    } else v = this.read(id);
    if (!v || v.state || v.names.length >= 8)
      return { error: "Table full, started or expired" };
    const key = token();
    v.picks ??= v.names.map((_, i) => i);
    v.picks.push(null);
    v.names.push(name);
    v.keys.push(key);
    v.revision++;
    this.save(id, v);

    this.broadcast(id, v);
    return { id, key };
  }
  fetch(r) {
    const [id, key] = (r.headers.get("Sec-WebSocket-Protocol") || "").split(
      ".",
    );
    const v = this.read(id),
      me = v?.keys.indexOf(key);
    if (!(me >= 0)) return fail();
    const [client, ws] = Object.values(new WebSocketPair());
    for (const old of this.ctx.getWebSockets(id))
      if (old.deserializeAttachment().me === me)
        old.close(4001, "Opened elsewhere");
    this.ctx.acceptWebSocket(ws, [id]);
    ws.serializeAttachment({ id, me, times: [] });
    this.broadcast(id, v);
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": id + "." + key },
    });
  }
  broadcast(id, v) {
    const sockets = this.ctx
      .getWebSockets(id)
      .filter((w) => w.readyState === 1);
    const online = sockets.map((w) => w.deserializeAttachment().me);
    for (const ws of sockets) {
      const { me } = ws.deserializeAttachment(),
        { names, state, revision } = v;
      const view =
        state && !state.over
          ? {
              ...state,
              bets: state.bets.map((deck) =>
                deck.map(([j, c]) => [j, j === me ? c : null]),
              ),
            }
          : state;
      ws.send(
        JSON.stringify({
          names,
          state: view,
          revision,
          me,
          online,
          picks: v.picks ?? names.map((_, i) => i),
        }),
      );
    }
  }
  webSocketClose(ws) {
    const { id } = ws.deserializeAttachment(),
      v = this.read(id);
    if (v) this.broadcast(id, v);
  }
  webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment(),
      { id, me } = a,
      now = Date.now();
    a.times = a.times.filter((t) => now - t < 1000);
    if (
      typeof msg !== "string" ||
      new TextEncoder().encode(msg).length > 4096 ||
      a.times.length >= 10
    )
      return ws.close(4008, "Limit");
    a.times.push(now);
    ws.serializeAttachment(a);
    let m;
    try {
      m = JSON.parse(msg);
    } catch {
      return;
    }
    const v = this.read(id);
    if (!v) return ws.close(4001, "Expired");
    if (!Array.isArray(m?.args)) return;
    if (
      m.args[0] === "signal" &&
      Number.isInteger(m.args[1]) &&
      m.args[1] >= 0 &&
      m.args[1] <= 19
    ) {
      if (now - (a.signal || 0) < 2500) return;
      a.signal = now;
      ws.serializeAttachment(a);
      for (const peer of this.ctx.getWebSockets(id))
        if (peer.readyState === 1)
          peer.send(JSON.stringify({ signal: m.args[1], actor: me }));
      return;
    }
    if (m.revision !== v.revision) {
      ws.send(JSON.stringify({ error: "Table changed. Choose again." }));
      this.broadcast(id, v);
      return;
    }
    const [type, c, d] = m.args;
    v.picks ??= v.names.map((_, i) => i);
    if (type === "character") {
      if (
        v.state ||
        !Number.isInteger(c) ||
        c < 0 ||
        c >= 8 ||
        v.picks.some((k, i) => i !== me && k === c)
      ) {
        ws.send(
          JSON.stringify({ error: "Character unavailable. Choose another." }),
        );
        return;
      }
      v.picks[me] = c;
    } else if (type === "end" || type === "restart") {
      if (me !== 0 || !v.state) {
        ws.send(JSON.stringify({ error: "Only the host can manage a race." }));
        return;
      }
      v.state = type === "end" ? null : engine.start(v.names);
      if (type === "end") v.picks = v.names.map(() => null);
    } else if (
      !v.state &&
      me === 0 &&
      type === "vacate" &&
      Number.isInteger(c) &&
      c > 0 &&
      c < v.names.length
    ) {
      const peers = this.ctx
        .getWebSockets(id)
        .filter((w) => w.readyState === 1);
      if (peers.some((w) => w.deserializeAttachment().me === c)) {
        ws.send(JSON.stringify({ error: "That player is back online." }));
        return;
      }
      v.picks.splice(c, 1);
      v.names.splice(c, 1);
      v.keys.splice(c, 1);
      for (const client of peers) {
        const info = client.deserializeAttachment();
        if (info.me > c)
          client.serializeAttachment({ ...info, me: info.me - 1 });
      }
    } else if (!v.state) {
      if (me !== 0 || type !== "start" || v.names.length < 2) return;
      v.state = engine.start(v.names);
    } else if (type === "rematch" && v.state.over) {
      const votes = (v.state.votes ??= []);
      if (!votes.includes(me)) votes.push(me);
      if (votes.length === v.names.length) v.state = engine.start(v.names);
    } else if (!engine.play(v.state, me, type, c, d)) {
      ws.send(JSON.stringify({ error: "Move unavailable. Choose again." }));
      return;
    }
    if (v.state) v.picks = engine.assignCharacters(v.picks);
    v.revision++;
    this.save(id, v);
    this.broadcast(id, v);
  }
}
