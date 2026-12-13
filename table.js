const panel = document.querySelector("#panel"),
  board = document.querySelector("#board"),
  notice = (t) => (document.querySelector("#status").textContent = t);
const room = location.hash.slice(1),
  safe = (n) =>
    String(n)
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .trim()
      .slice(0, 16) || "Guest";
let names = [],
  state,
  me = 0,
  local = false,
  revision = 0,
  url = "",
  online = [],
  socket,
  attempts = 0;
let id = room,
  key = id && localStorage.getItem("seat:" + id);
if (key) resume();
else {
  panel.innerHTML =
    "<section><h2>" +
    (room ? "Join the race" : "Welcome to the races") +
    '</h2><p>2–8 players · Online seats saved in this browser</p><input id=namebox placeholder="Your name" maxlength=16>' +
    (room
      ? ""
      : '<input type=password id=pass placeholder="Host password" autocomplete=off>') +
    '<div id=challenge></div><button class=primary id=enter onclick="connect()">' +
    (room ? "Join table" : "Host online") +
    "</button>" +
    (room
      ? ""
      : '<button onclick="local=true;names=[safe(namebox.value)];render()">Pass & play</button>') +
    "</section>";
  if (SERVICE) {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => {
      if (!local)
        turnstile.render("#challenge", {
          sitekey: SITEKEY,
          action: room ? "join" : "create",
        });
    };
    document.head.append(script);
  }
}
async function connect() {
  if (!SERVICE) return notice("Online play is awaiting server configuration.");
  const challenge = window.turnstile?.getResponse();
  if (!challenge) return notice("Complete the verification first.");
  enter.disabled = true;
  try {
    const data = await fetch(SERVICE + "/seat", {
      method: "POST",
      body: JSON.stringify({
        name: safe(namebox.value),
        room,
        password: room ? undefined : pass.value,
        challenge,
      }),
    }).then((r) => r.json());
    if (data.error) throw Error(data.error);
    id = data.id;
    key = data.key;
    localStorage.setItem("seat:" + id, key);
    history.replaceState(null, "", "#" + id);
    resume();
  } catch (e) {
    notice(e.message);
    enter.disabled = false;
    turnstile.reset();
  }
}
function resume() {
  notice("Connecting…");
  panel.innerHTML = "<section>Restoring your seat…</section>";
  socket = new WebSocket(
    SERVICE.replace(/^http/, "ws") + "/live",
    id + "." + key,
  );
  socket.onmessage = (e) => {
    ({ names, state, me, revision, online } = JSON.parse(e.data));
    url = me === 0 ? location.href : "";
    attempts = 0;
    notice("");
    render();
  };
  socket.onclose = (e) => {
    if (e.code === 4001 || attempts++ >= 8) {
      notice(
        "Session closed. Reload to retry or open the game without the invitation to start over.",
      );
      return;
    }
    notice("Disconnected · Reconnecting…");
    setTimeout(resume, Math.min(15000, 500 * 2 ** attempts));
  };
}
function act(...args) {
  if (local) {
    if (args[0] === "start") state = start(names, args[1]);
    else if (!play(state, me, ...args)) return;
    me = state.turn;
    render();
  } else if (socket.readyState === 1)
    socket.send(JSON.stringify({ revision, args }));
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
  if (!local)
    notice(
      names
        .filter((n, i) => !online.includes(i))
        .map((n) => n + " offline")
        .join(" · "),
    );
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
      ((local || me === 0) && names.length >= 2
        ? "<p>Youngest player starts</p><select id=first>" +
          names.map((n) => "<option>" + n + "</option>").join("") +
          "</select><button class=primary onclick=\"act('start',first.selectedIndex)\">Start race</button>"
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
