const panel = document.querySelector("#panel"),
  board = document.querySelector("#board"),
  notice = (t) => (document.querySelector("#status").textContent = t);
const room = location.hash.slice(1),
  safe = (n) =>
    String(n)
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .trim()
      .slice(0, 16) || "Guest";
let peer,
  link,
  clients = new Map(),
  names = [],
  state,
  me = 0,
  local = false,
  revision = 0,
  url = "";
panel.innerHTML =
  "<section><h2>" +
  (room ? "Join the race" : "Welcome to the races") +
  '</h2><p>2–8 players · One device per player online</p><input id=namebox placeholder="Your name" maxlength=16><br><button class=primary onclick="connect()">' +
  (room ? "Join table" : "Host online") +
  "</button>" +
  (room
    ? ""
    : '<button onclick="local=true;names=[safe(namebox.value)];render()">Pass & play</button>') +
  "<p>Online rooms run in the host’s browser. Keep all tabs open throughout the race.</p></section>";
function connect() {
  if (peer) return;
  let name = safe(namebox.value);
  notice("Connecting…");
  peer = new Peer();
  peer.on("error", (e) => notice(e.message + " · Reload to retry"));
  peer.on("open", (id) => {
    if (!room) {
      names = [name];
      url = location.href.split("#")[0] + "#" + id;
      notice("");
      render();
    } else {
      link = peer.connect(room, { reliable: true, metadata: { name } });
      link.on("data", (data) => {
        if (data.error) return notice(data.error);
        ({ names, state, me, revision } = data);
        notice("");
        render();
      });
      link.on("close", () =>
        notice("Room closed or connection lost. Reload to join a new table."),
      );
    }
  });
  peer.on("connection", (conn) => {
    conn.on("open", () => {
      if (room || state || names.length >= 8) {
        conn.send({ error: "Table unavailable" });
        return;
      }
      let name = safe(conn.metadata?.name);
      clients.set(conn, name);
      names.push(name);
      sync();
    });
    conn.on("data", (m) => {
      let i = [...clients.keys()].indexOf(conn) + 1;
      if (
        i &&
        state &&
        m?.revision === revision &&
        Array.isArray(m.args) &&
        play(state, i, ...m.args.slice(0, 3))
      )
        sync();
    });
    conn.on("close", () => {
      if (!clients.has(conn)) return;
      if (state) {
        notice("A player disconnected. Restart the room to play again.");
        return;
      }
      clients.delete(conn);
      names = [names[0], ...clients.values()];
      sync();
    });
  });
}
function sync() {
  revision++;
  if (local && state) me = state.turn;
  let i = 0;
  for (let c of clients.keys()) {
    i++;
    let view =
      state && !state.over
        ? {
            ...state,
            bets: state.bets.map((a) =>
              a.map(([j, k]) => [j, j === i ? k : null]),
            ),
          }
        : state;
    c.send({ names, me: i, state: view, revision });
  }
  render();
}
function act(...args) {
  if (link) link.send({ revision, args });
  else if (play(state, me, ...args)) sync();
}
const xy = [
  [210, 299],
  [274, 278],
  [327, 263],
  [389, 261],
  [444, 300],
  [455, 362],
  [447, 429],
  [422, 490],
  [367, 537],
  [285, 565],
  [206, 564],
  [135, 542],
  [74, 497],
  [65, 428],
  [91, 363],
  [148, 332],
];
const paint = [
  "#188ceb",
  "#58b934",
  "#ef4247",
  "#ffcf19",
  "#9951d2",
  "#25202c",
  "#fff",
];
function piece(x, y, html) {
  return (
    '<div class=piece style="left:' +
    x / 5.14 +
    "%;top:" +
    y / 6 +
    '%">' +
    html +
    "</div>"
  );
}
function camel(c) {
  return `<svg viewBox="0 0 100 60" aria-label="${colors[c]}" style="transform:scaleX(${c < 5 ? 1 : -1})"><path fill="${paint[c]}" stroke="#412133" stroke-width="3" d="M5 39Q6 24 15 23Q26 -8 41 20Q55 -6 65 22L70 24L74 5L85 2L97 11L95 19L84 18L79 38L72 42L74 56H61L55 43H28L21 56H9L14 37Z"/><circle cx="83" cy="10" r="2"/></svg>`;
}
const dot = (c) =>
  '<span style="color:' +
  paint[c] +
  ';text-shadow:0 0 2px #222">●</span> ' +
  colors[c];
function render() {
  if (!state) {
    panel.innerHTML =
      "<section><h2>Race lobby</h2>" +
      names
        .map(
          (n, i) =>
            "<article>" +
            (i + 1) +
            ". " +
            n +
            (i === me ? " · You" : "") +
            "</article>",
        )
        .join("") +
      (url
        ? '<p>Share this private invitation</p><input readonly onclick="this.select()" id=invite><button onclick="navigator.clipboard.writeText(url).then(()=>notice(\'Link copied\'))">Copy link</button>'
        : "") +
      (local && names.length < 8
        ? '<br><input id=extra placeholder="Next player"><button onclick="names.push(safe(extra.value));render()">Add</button>'
        : "") +
      (!link && names.length >= 2
        ? "<p>Youngest player starts</p><select id=first>" +
          names.map((n) => "<option>" + n + "</option>").join("") +
          '</select><button class=primary onclick="state=start(names,first.selectedIndex);sync()">Start race</button>'
        : "<p>Waiting for the table…</p>") +
      "</section>";
    if (url) invite.value = url;
    return;
  }
  let s = state,
    ps = s.players,
    p = ps[me],
    turn = s.turn === me,
    html = "",
    actions = "";
  xy.forEach(([x, y], j) => {
    let a = s.board[j + 1] || [],
      t = ps.findIndex((q) => q.tile?.x === j + 1);
    html += piece(
      x,
      y,
      a.slice().reverse().map(camel).join("") +
        "<span class=badge>" +
        (t < 0 ? j + 1 : "#" + (t + 1) + (ps[t].tile.d > 0 ? " +1" : " −1")) +
        "</span>",
    );
  });
  if (s.over)
    for (let [x, a] of Object.entries(s.board))
      if (+x < 1 || +x > 16)
        html += piece(
          242,
          194,
          a.slice().reverse().map(camel).join("") +
            "<span class=badge>Finish</span>",
        );
  board.innerHTML =
    html +
    piece(
      255,
      80,
      "<div class=badge>LEG " +
        s.leg +
        " · " +
        (6 - s.dice.length) +
        "/5</div>",
    ) +
    piece(
      222,
      427,
      "<div class=badge>" +
        rank(s)
          .map((c) => dot(c).split("</span>")[0] + "</span>")
          .join("") +
        "</div>",
    );
  let title = s.over
    ? "Winner · " +
      ps
        .filter((q) => q.cash === Math.max(...ps.map((v) => v.cash)))
        .map((q) => q.name)
        .join(" & ")
    : names[s.turn] + (turn ? " · Your turn" : " is playing");
  if (turn && !s.over) {
    let spaces = xy.map((_, j) => j + 1).filter((x) => legal(s, me, x));
    actions = `<button class=primary onclick="act('roll')">Roll pyramid · +1 EP</button><small>Remaining dice · ${s.dice.map((c) => (c === 5 ? "Grey" : colors[c])).join(", ")}</small><h3>Leg tickets</h3>${racers.map((c) => (s.stock[c].length ? `<button onclick="act('ticket',${c})">${dot(c)} · ${s.stock[c][0]}</button>` : "")).join("")}
 <details><summary>Spectator tile</summary><select id=space>${spaces.map((x) => "<option>" + x + "</option>").join("")}</select><button onclick="act('tile',+space.value,1)">Cheer +1</button><button onclick="act('tile',+space.value,-1)">Boo −1</button></details>
 <details><summary>Secret finish cards · ${s.bets[0].length} winner / ${s.bets[1].length} loser</summary>${racers
   .filter((c) => !s.bets.flat().some(([j, k]) => j === me && k === c))
   .map(
     (c) =>
       `<div>${dot(c)} <button onclick="act('bet',${c},0)">Winner</button><button onclick="act('bet',${c},1)">Loser</button></div>`,
   )
   .join("")}</details>`;
    if (ps.length >= 6 && p.partner === null)
      actions += ps
        .map((q, j) =>
          j !== me && q.partner === null
            ? `<button onclick="act('pair',${j})">Partner · ${q.name}</button>`
            : "",
        )
        .join("");
  }
  panel.innerHTML =
    "<section><h2>" +
    title +
    "</h2><p>" +
    (s.log[0] || "Race clockwise from space 1. Highest camel leads a stack.") +
    "</p>" +
    actions +
    "</section><section><h3>Standings · " +
    rank(s)
      .map((c) => dot(c))
      .join(" ") +
    "</h3>" +
    ps
      .map(
        (q, j) =>
          `<article class="${s.turn === j && !s.over ? "active" : ""}"><b>#${j + 1} ${q.name}${j === me && !local ? " (you)" : ""}</b> · ${q.cash} EP ${q.partner === null ? "" : " ↔ #" + (q.partner + 1)}<small>${q.tickets.map(([c, v]) => (c === 5 ? "Roll" : dot(c)) + " " + v).join(" · ")}</small></article>`,
      )
      .join("") +
    "</section><section id=history><h3>Race log</h3>" +
    s.log.map((l) => "<small>" + l + "</small>").join("") +
    "</section>";
}
