const room = location.hash.slice(1),
  safe = (n) =>
    String(n)
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .trim()
      .slice(0, 16) || "Guest";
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
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dlg = $("#popup"),
  notice = (t) => ($("#status").textContent = t);
const decks = [
    "girl",
    "pilot",
    "lady",
    "mustache",
    "flapper",
    "sultan",
    "woman",
    "sneak",
  ],
  letters = ["B", "G", "R", "Y", "P", "K", "W"],
  emojis = ["👏", "😮", "😂", "🐪"];
let names = [],
  state,
  me = 0,
  revision = 0,
  online = [],
  id = room,
  key = room && localStorage.getItem("seat:" + room),
  local = false,
  practice = false,
  testing = false,
  bots = false,
  botTimer,
  socket,
  attempts = 0,
  pending = false,
  busy = false,
  queue = [],
  mode = "",
  selected = -1,
  first = 0,
  toastTimer,
  muted = localStorage.quiet === "yes",
  speed = Number(
    localStorage.pace ??
      (matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 1),
  ),
  sound = localStorage.chime === "yes",
  audio,
  cover = false,
  privateMode = localStorage.curtain === "yes",
  inspect = false;
function toast(t) {
  clearTimeout(toastTimer);
  $("#toast").textContent = t;
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 2400);
}
function modal(html) {
  dlg.innerHTML =
    '<button class=close aria-label="Close" onclick="popup.close()">✕</button>' +
    html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function home() {
  if (!state && !names.length && !id) return landing();
  modal(
    "<h2>Leave the table?</h2><p>" +
      (local
        ? "Local progress will be lost."
        : "Bookmark this URL to return to this seat in the same browser.") +
      '</p><button onclick="location.href=location.pathname">Leave table</button>',
  );
}
function toggleLabels(on) {
  localStorage.boardLabels = on ? "yes" : "no";
  document.body.classList.toggle("labels", on);
}
document.body.classList.toggle("labels", localStorage.boardLabels === "yes");
document.body.classList.toggle("original", localStorage.original === "yes");
function options() {
  modal(
    `<h2>Table settings</h2><p><label><input type=checkbox style="width:auto" ${document.body.classList.contains("labels") ? "checked" : ""} onchange="toggleLabels(this.checked)"> Show piece labels</label></p><p><label><input type=checkbox style="width:auto" ${localStorage.original === "yes" ? "checked" : ""} onchange="document.body.classList.toggle('original',this.checked);localStorage.original=this.checked?'yes':'no'"> Original scanned board</label></p><label>Motion <select onchange="localStorage.pace=speed=+this.value">${["Reduced", "Normal", "Fast"].map((v, i) => `<option value="${i}" ${speed === i ? "selected" : ""}>${v}</option>`).join("")}</select></label><p><label><input style="width:auto" type=checkbox ${sound ? "checked" : ""} onchange="sound=this.checked;localStorage.chime=sound?'yes':'no';chime()"> Sound cues</label></p><label><input style="width:auto" type=checkbox ${muted ? "checked" : ""} onchange="muted=this.checked;localStorage.quiet=muted?'yes':'no'"> Mute reactions and pings</label><p><label><input style="width:auto" type=checkbox ${privateMode ? "checked" : ""} onchange="privateMode=this.checked;localStorage.curtain=privateMode?'yes':'no'"> Hide hand between local turns</label></p><a href="art/camelupRules.pdf" target="_blank">Second edition rulebook ↗</a><p><small>Camel adapted from <a href="https://github.com/twitter/twemoji" target="_blank">Twemoji</a> by Twitter and contributors · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank">CC BY 4.0</a></small></p>`,
  );
}
function chime(freq = 640) {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  audio.resume();
  let o = audio.createOscillator(),
    g = audio.createGain();
  o.frequency.value = freq;
  o.connect(g);
  g.connect(audio.destination);
  g.gain.value = 0.08;
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.22);
  o.start();
  o.stop(audio.currentTime + 0.23);
}
function guide() {
  modal(
    `<h2>Earn the most coins</h2><p>The camels belong to everyone. The camel on top leads a tie. Black and White run backwards and carry passengers but never place.</p><h3>Choose one action per turn</h3><p><b>Take a ticket</b> above the track. Earn its value for first place this leg, 1 for second or lose 1 otherwise.</p><p><b>Tap the pyramid.</b> Take a 1 EP ticket and move a camel with its passengers. The fifth die settles this leg. Play as many legs as needed until any camel crosses the finish line in either direction.</p><p><b>Tap a free space.</b> A spectator earns you 1 whenever hit. Cheer pushes the group one more step on top. Boo moves it back one, underneath.</p><p><b>Play a finish card</b> below the track onto First or Last. Earlier correct bets pay 8, 5, 3, 2, then 1. Wrong bets cost 1.</p><p>At six or more players, pair up for the leg to copy each other's best positive ticket. The first crossing in either direction ends the race.</p><a href="art/camelupRules.pdf" target="_blank">Read the full rules ↗</a>`,
  );
}
function savedRooms() {
  const ids = Object.keys(localStorage)
    .filter((k) => /^seat:[a-f0-9-]{36}$/.test(k))
    .map((k) => k.slice(5));
  return ids.length
    ? "<details><summary>Saved seats on this device</summary>" +
        ids
          .map(
            (k) =>
              `<p><a href="#${k}" onclick="event.preventDefault();location.hash='${k}';location.reload()">Table ${k.slice(0, 8)}</a></p>`,
          )
          .join("") +
        "</details>"
    : "";
}
function recovery() {
  modal(
    `<h2>Private seat backup</h2><p>Keep this code private. Anyone with this code and your room link can take your seat. Save it separately before changing browsers.</p><input aria-label="Private seat code" type=password readonly value="${key}"><button onclick="navigator.clipboard.writeText(key).then(()=>this.textContent='Copied')">Copy private code</button><p>Open the invitation on another device, then choose Restore my seat and enter your code.</p>`,
  );
}
function restore() {
  modal(
    "<h2>Restore my seat</h2><label>Private seat code<input id=restoreKey type=password maxlength=36></label><button id=useKey>Restore</button>",
  );
  $("#useKey").onclick = () => {
    const v = $("#restoreKey").value.trim();
    if (!/^[0-9a-f-]{36}$/.test(v))
      return ($("#useKey").textContent = "Check code and retry");
    key = v;
    dlg.close();
    attempts = 0;
    resume();
  };
}
function landing() {
  app.innerHTML = `<div class=hero><img class=cover src="art/cards/bettingBack.jpg" alt="Camel Up"><section><div class=kicker>Second edition · 2–8 players</div><h1>At the races</h1><p>Back a camel. Shake the pyramid. Watch the whole stack ride across the finish line.</p><div id=entry><button class=primary onclick="joinForm()">Host online</button><button class=secondary onclick="lobbyLocal()">Pass & play</button><button class=secondary onclick="practiceGame()">Learn by playing</button><button class=secondary onclick="testSetup()">Playtest</button><p>Joining friends? Open their invitation link.</p>${savedRooms()}</div></section></div>`;
  if (room) joinForm();
}
let widget;
function joinForm() {
  $("#entry").innerHTML =
    `<label>Your name<input id=namebox maxlength=16 autocomplete=off></label>${room ? "" : "<label>Host password<input type=password id=pass autocomplete=off></label>"}<div id=challenge></div><button class=primary id=enter onclick="connect()">${room ? "Join table" : "Create table"}</button>${room ? "<button class=secondary onclick=restore()>Restore my seat</button>" : ""}`;
  const load = () => {
    if ($("#challenge"))
      widget = turnstile.render("#challenge", {
        sitekey: SITEKEY,
        action: room ? "join" : "create",
        size: innerWidth < 360 ? "compact" : "normal",
      });
  };
  if (window.turnstile) load();
  else {
    let script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = load;
    script.onerror = () =>
      notice("Verification failed to load. Reload to retry.");
    document.head.append(script);
  }
}
async function connect() {
  const challenge = window.turnstile?.getResponse(widget);
  if (!challenge) return notice("Complete verification first.");
  $("#enter").disabled = true;
  try {
    const res = await fetch(SERVICE + "/seat", {
      method: "POST",
      body: JSON.stringify({
        name: safe($("#namebox").value),
        room,
        password: $("#pass")?.value,
        challenge,
      }),
    });
    if (res.status === 429)
      throw Error("Too many attempts. Try again in one minute.");
    const data = await res.json();
    if (data.error) throw Error(data.error);
    id = data.id;
    key = data.key;
    localStorage.setItem("seat:" + id, key);
    history.replaceState(null, "", "#" + id);
    resume();
  } catch (e) {
    notice(e.message);
    $("#enter").disabled = false;
    turnstile.reset(widget);
  }
}
function resume() {
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(key))
    return notice("Invalid room or seat code.");
  notice("Restoring seat…");
  socket = new WebSocket(
    SERVICE.replace(/^http/, "ws") + "/live",
    id + "." + key,
  );
  socket.onopen = () => {
    localStorage.setItem("seat:" + id, key);
  };
  socket.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.error) {
      pending = false;
      toast(data.error);
      return;
    }
    if (data.signal !== undefined) {
      signal(data.actor, data.signal);
      return;
    }
    attempts = 0;
    notice("");
    pending = false;
    queue.push(data);
    pump();
  };
  socket.onclose = (e) => {
    pending = false;
    if (!names.length && attempts >= 2 && !localStorage.getItem("seat:" + id)) {
      notice("Could not restore this seat. Check your code.");
      return;
    }
    if (e.code === 4001 || attempts++ >= 8)
      return notice("Seat expired or opened elsewhere. Reload to retry.");
    notice("Connection lost · Reconnecting…");
    setTimeout(resume, Math.min(15000, 500 * 2 ** attempts));
  };
}
function signal(i, n) {
  if (muted) return;
  if (n < 4) return toast(names[i] + "  " + emojis[n]);
  let el = $("#space" + (n - 3));
  if (!el) return;
  el.classList.add("target");
  toast(names[i] + " points to " + (n - 3));
  setTimeout(() => el.classList.remove("target"), 1800);
}
function sendSignal(n) {
  if (socket?.readyState === 1)
    socket.send(JSON.stringify({ revision, args: ["signal", n] }));
  mode = "";
  render();
}
function lobbyLocal() {
  local = true;
  names = [];
  lobby();
}
function testSetup() {
  modal(
    `<h2>Playtest locally</h2><label>Seats <select id=count>${Array.from({ length: 7 }, (_, i) => `<option ${i === 2 ? "selected" : ""}>${i + 2}</option>`).join("")}</select></label><p>Play against computer opponents or take every turn yourself. No account, invitation or host password needed.</p><button class=primary onclick="beginTest(true)">Play against bots</button><button onclick="beginTest(false)">Control every seat</button>`,
  );
}
function beginTest(cpu) {
  const n = Number($("#count").value);
  dlg.close();
  testing = local = true;
  bots = cpu;
  names = Array.from({ length: n }, (_, i) =>
    cpu ? (i ? "Bot " + i : "You") : "Player " + (i + 1),
  );
  act("start", 0);
}
function botMove() {
  const i = state.turn,
    p = state.players[i],
    order = rank(state),
    chance = Math.random();
  const tickets = order.filter((c) => state.stock[c].length);
  if (chance < 0.46) return ["roll"];
  if (chance < 0.7 && tickets.length)
    return ["ticket", pick(tickets.slice(0, 2))];
  if (chance < 0.82) {
    const d = pick([0, 1]),
      c = order[d ? 4 : 0];
    if (!state.bets.flat().some(([j, k]) => j === i && k === c))
      return ["bet", c, d];
  }
  if (chance < 0.93 && !p.tile) {
    const free = xy.map((_, j) => j + 1).filter((x) => legal(state, i, x));
    if (free.length) return ["tile", pick(free), pick([1, -1])];
  }
  if (names.length >= 6 && p.partner === null) {
    const j = state.players.findIndex((q, k) => k !== i && q.partner === null);
    if (j >= 0) return ["pair", j];
  }
  return ["roll"];
}
function manage(action) {
  const restart = action === "restart";
  modal(
    `<h2>${restart ? "Restart" : "End"} this race?</h2><p>${restart ? "All scores and bets will reset. The same players will start a new race." : "Everyone will return to the lobby. This race will be discarded without awarding a win."}</p><button onclick="popup.close()">Cancel</button><button class=primary onclick="popup.close();act('${action}')">${restart ? "Restart race" : "End race"}</button>`,
  );
}
function practiceGame() {
  practice = local = true;
  names = ["You", "Nora"];
  act("start", 0);
}
function portrait(i) {
  return `<span class=portrait style="background-image:url(art/cards/${decks[i]}Deck.jpg)"></span>`;
}
function lobby() {
  first = Math.min(first, Math.max(0, names.length - 1));
  const host = local || me === 0;
  app.innerHTML = `<section class="lobby paper"><h2>${local ? "Pass & play" : "Race lobby"} · ${names.length}/8</h2>
 ${local && names.length < 8 ? '<form class=row onsubmit="event.preventDefault();names.push(safe(extra.value));lobby()"><input id=extra aria-label="Player name" placeholder="Player name" maxlength=16 required><button>Add</button></form>' : ""}
 ${!local && host ? '<label>Private invitation<input id=invite readonly onclick="this.select()"></label><button onclick="navigator.clipboard.writeText(invite.value).then(()=>toast(\'Link copied\')).catch(()=>invite.select())">Copy link</button>' : ""}
 <p>${!local && host && names.some((_, i) => !online.includes(i)) ? "Wait for offline guests or free their seats before starting." : host ? "Tap the youngest player to give them the first turn." : "Waiting for the host to start."}</p>
 ${names.map((n, i) => `<button class="seat ${host && first === i ? "active" : ""}" ${host ? "" : "disabled"} onclick="first=${i};lobby()">${portrait(i)}<span class=grow>${n}${!local && me === i ? " · You" : ""}${!local && !online.includes(i) ? " · Offline" : ""}</span>${host && first === i ? "Starts" : ""}</button>`).join("")}
 ${!local && host ? names.map((n, i) => (i && !online.includes(i) ? `<button onclick="act('vacate',${i})">Free offline seat · ${n}</button>` : "")).join("") : ""}
 ${local && names.length ? '<button onclick="names.pop();lobby()">Remove last</button>' : ""}
 ${host && names.length >= 2 && (local || names.every((_, i) => online.includes(i))) ? `<button class=primary onclick="act('start',first)">Start race</button>` : ""}</section>`;
  if ($("#invite")) $("#invite").value = location.href;
  $("#extra")?.focus();
}
function act(...args) {
  if (busy || pending || cover) return;
  if (!local) {
    if (socket?.readyState !== 1) return toast("Reconnecting…");
    pending = true;
    socket.send(JSON.stringify({ revision, args }));
    return;
  }
  if (args[0] === "end") {
    clearTimeout(botTimer);
    state = null;
    mode = "";
    cover = false;
    practice = testing = bots = false;
    me = 0;
    lobby();
    return;
  }
  let next = structuredClone(state);
  if (args[0] === "start" || args[0] === "rematch" || args[0] === "restart")
    next = start(names, first);
  else if (!play(next, practice || bots ? state.turn : me, ...args))
    return toast("Choose a legal move");
  queue.push({
    state: next,
    names,
    me: practice || bots ? 0 : next.turn,
    revision: revision + 1,
    online: [],
  });
  pump();
}
async function pump() {
  if (busy || !queue.length) return;
  busy = true;
  try {
    const data = queue.shift(),
      old = state,
      changed = revision !== data.revision;
    if (
      changed &&
      old &&
      !old.over &&
      data.state?.last &&
      data.revision === revision + 1
    ) {
      try {
        await animateMove(data.state.last);
      } catch (e) {
        console.warn("Skipped motion", e);
      }
    }
    ({ names, state, me, revision, online } = data);
    if (old && changed && (!state || !state.last)) dlg.close();
    if (changed) {
      mode = "";
      selected = -1;
      inspect = false;
    }
    if (!state) {
      lobby();
      return;
    }
    const scored =
      changed &&
      old &&
      !old.over &&
      state.last &&
      (state.leg !== old.leg || state.over);
    if (
      local &&
      privateMode &&
      !practice &&
      !testing &&
      old &&
      changed &&
      !state.over
    )
      cover = true;
    render();
    if (changed && me === state.turn && !state.over) chime();
    if (changed && old && speed)
      state.players.forEach((p, i) => {
        if (p.cash !== old.players[i].cash)
          $("#seat" + i + " .money").animate(
            [
              { color: "#fff", transform: "scale(1.45)" },
              { transform: "scale(1)" },
            ],
            { duration: 540 / speed },
          );
      });
    if (scored && state.receipts?.length) receipt(0);
    clearTimeout(botTimer);
    if ((bots || practice) && state.turn !== 0 && !state.over) {
      const rev = revision;
      function playBot() {
        if (!state || revision !== rev || state.turn === 0 || state.over)
          return;
        if (dlg.open || busy) {
          botTimer = setTimeout(playBot, 250);
          return;
        }
        act(...(bots ? botMove() : ["roll"]));
      }
      botTimer = setTimeout(playBot, speed === 0 ? 220 : 750);
    }
  } finally {
    busy = false;
    pump();
  }
}

const tint = (c) =>
  `background:${paint[c]};color:${[4, 5].includes(c) ? "white" : "#16101a"}`;
const chip = (c, txt = letters[c]) =>
  `<i class=chip style="${tint(c)}" title="${colors[c]}">${txt}</i>`;
// Twemoji U+1F42A, Twitter and contributors, CC BY 4.0. Recolored and mirrored.
function camel(c, j, n, x) {
  const spread = Math.min(45, 80 / Math.max(1, n - 1));
  return `<svg id="camel${c}" class=animal style="color:${paint[c]};bottom:${7 + j * spread - (n - 1) * spread * 0.42}%" viewBox="-1 -1 38 38" aria-hidden="true"><g transform="${c < 5 ? "translate(36 0) scale(-1 1)" : ""}" stroke="${c === 5 ? "#fff3da" : "#3a211a"}" stroke-width=".85" stroke-linejoin="round"><path fill="currentColor" d="M31.595 15.007c-1.75-3.623-5.934-9.053-9.531-9.053-4.071 0-8.228 7.259-10.071 10.378-.176.299-.321.578-.464.857-3.371-1.182-.536-6.631-.536-10.463 0-.957-.138-1.637-.44-2.119.489-.606.586-1.347.192-1.699-.413-.367-1.195-.163-1.745.456-.08.089-.129.186-.189.28-.424-.067-.903-.102-1.472-.102-.565 0-2.916.266-4.229.791C-.007 5.582.993 9 1.993 9h4c1 0 .756 2.31 0 4.726-.83 2.654-1.439 5.145-1 6.606.808 2.687 3.712 3.589 6.164 3.86 1.059 2.659 1.517 6.455 1.473 7.962-.059 2 1.94 2.059 1.999.059.036-1.211-.102-3.68.143-5.781.658 2.833.935 6.097.899 7.314-.059 1.998 1.94 2.057 1.999.059.047-1.602-.182-6.36.559-8.982.507.017 1.044.03 1.619.035 1.774.09 3.726.085 5.506-.015 1.05 1.592 1.996 2.991 1.982 3.435-.029 1-1.117 3.969-1.146 4.969-.029 1 .94 2.029 1.999.059.648-1.205 1.324-3.419 1.536-5.421.171.364.274.656.269.843-.029 1-.97 3.93-.999 4.93-.029.998.941 2.027 1.999.059 1.059-1.971 1.998-4.898 1.058-6.928-.797-1.72.431-4.165.824-7.914 1.082 1.665 1.117 3.351 1.118 3.459 0 .553.447 1 1 1 .553 0 1-.447 1-1-.001-.215-.067-4.85-4.399-7.327z"/><path fill="${c === 5 ? "white" : "#292F33"}" d="M8.28 5.571c-.016.552-.477.986-1.029.97-.552-.016-.986-.477-.97-1.029.016-.552.477-.986 1.029-.97.552.016.986.477.97 1.029z"/></g><text x="${c < 5 ? 14 : 22}" y="21" text-anchor="middle" fill="white" stroke="#301b19" stroke-width="2" paint-order="stroke" font-size="11" font-weight="bold">${letters[c]}</text></svg>`;
}
const pyramid = `<svg viewBox="0 0 146 116" aria-hidden="true"><defs><linearGradient id="sand"><stop stop-color="#ffdf78"/><stop offset="1" stop-color="#d88a2d"/></linearGradient></defs><path fill="#582c18" d="M72 1L145 86L80 114L1 91Z"/><path fill="url(#sand)" d="M72 6L80 108L6 89Z"/><path fill="#aa5624" d="M72 6L80 108L140 85Z"/><path fill="none" stroke="#733411" stroke-width="2" d="M54 29L75 34L88 27M42 44L76 51L99 42M30 60L77 69L113 56M18 75L78 89L127 72M57 47L46 63M48 78L38 97M87 49L93 64M111 57L122 74"/><path fill="#fff2b1" d="M72 6L74 33L54 29Z"/></svg>`;
const can = () => state && !state.over && state.turn === me && !cover;
function choose(m = "", c = -1) {
  if (busy || pending) return;
  mode = m;
  selected = c;
  render();
  if (m === "space") $(".popupTile button")?.focus();
  else if (m === "card") $("#pile0")?.focus();
  else if (m === "pair") $(".seat.target")?.focus();
}
function slot(i) {
  const [x, y] = xy[i - 1];
  return `left:${x / 5.14}%;top:${y / 6}%`;
}
function pile(k) {
  return `<button title="${k ? "Last" : "First"} · ${state.bets[k].length} bets" style="--depth:${Math.min(5, state.bets[k].length)}px" class="finish ${state.bets[k].length ? "dealt" : ""} ${mode === "card" ? "target" : ""}" id=pile${k} onclick="finish(${k})" aria-label="Overall ${k ? "loser" : "winner"}, ${state.bets[k].length} bets"><span>${k ? "Last" : "First"} · ${state.bets[k].length}</span></button>`;
}
function finish(k) {
  if (mode === "card" && can()) return act("bet", selected, k);
  const mine = state.bets[k]
    .filter(([i]) => i === me)
    .map(([, c]) => colors[c]);
  modal(
    `<h2>Overall ${k ? "loser" : "winner"}</h2><p>Select a card in your hand first, then tap this pile to commit it. Once played, that card is spent.</p><p>Correct cards pay 8, 5, 3, 2, then 1 EP in order. Wrong guesses cost 1 EP.</p>${local ? "" : `Your picks · ${mine.join(", ") || "None yet"}`}`,
  );
}
function ticket(c) {
  let a = state.stock[c],
    idx = c * 4 + 4 - a.length;
  return `<button class="ticket ${a.length ? (can() && !mode ? "playable" : "") : "empty"}" id=ticket${c} style="left:${[12.8, 23.1, 33.5, 44, 54.8][c]}%;top:${[41.7, 38.3, 35.1, 31.9, 28.9][c]}%;background-position:${(idx % 5) * 25}% ${Math.floor(idx / 5) * 50}%" onclick="take(${c})" aria-label="${colors[c]} ticket, ${a[0] ?? "sold out"}, ${a.length} left" title="${a.length} left · First +${a[0] || 0}, second +1, otherwise −1"><strong>${a[0] || "–"}</strong><i class=stock aria-hidden=true>${"•".repeat(a.length)}</i><span>${colors[c]}</span></button>`;
}
function take(c) {
  let a = state.stock[c];
  if (can() && !mode && !inspect && a.length) act("ticket", c);
  else
    modal(
      `<h2>${colors[c]} leg tickets</h2><p>${a.length ? "Remaining values · " + a.join(" / ") : "Sold out this leg"}</p><p>First earns the printed value, second earns 1, lower places cost 1. Tickets reset every leg.</p>`,
    );
}
function card(c) {
  const idx = [4, 2, 0, 3, 1][c],
    used = state.bets.flat().some(([i, k]) => i === me && k === c);
  return `<button id=card${c} style="--angle:${(c - 2) * 4}deg;background-image:url(art/cards/${decks[me]}Deck.jpg);background-position:${(idx % 3) * 50}% ${Math.floor(idx / 3) * 100}%" class="card ${used ? "empty" : selected === c && mode === "card" ? "chosen" : can() ? "playable" : ""}" aria-label="${colors[c]} finish card${used ? " played" : ""}" ${used ? "disabled" : ""} onclick="if(can()&&!inspect)choose(mode==='card'&&selected===${c}?'':'card',${c});else finish(0)"><span>${used ? "Used" : colors[c]}</span></button>`;
}
function tile(i, d) {
  let k = [7, 1, 4, 3, 5, 6, 0, 2][i];
  return `<span class=tile style="display:block;background-image:url(art/cards/${d === -1 ? "boo" : "cheer"}Deck.jpg);background-position:${((k % 4) * 100) / 3}% ${k >= 4 ? 100 : 0}%"><span>${d ? "#" + (i + 1) + (d > 0 ? " +1" : " −1") : "Tile"}</span></span>`;
}
function space(x) {
  const stack = state.board[x] || [],
    owner = state.players.findIndex((p) => p.tile?.x === x),
    available = can() && legal(state, me, x);
  const desc = stack.length
    ? stack
        .slice()
        .reverse()
        .map((c) => colors[c])
        .join(" above ")
    : owner >= 0
      ? names[owner] + " " + (state.players[owner].tile.d > 0 ? "cheer" : "boo")
      : available
        ? "Place spectator"
        : "Empty";
  return `<button id=space${x} class="spot ${(mode === "tile" && available) || (mode === "space" && selected === x) ? "target" : ""}" style="${slot(x)}" aria-label="Space ${x}, ${desc}" title="${desc}" onclick="tapSpace(${x})">${stack.map((c, j) => camel(c, j, stack.length, x)).join("")}${owner >= 0 ? tile(owner, state.players[owner].tile.d) : ""}${
    stack.length >= 3
      ? "<span class=tall>" +
        stack
          .slice()
          .reverse()
          .map((k) => `<i style="${tint(k)}"></i>`)
          .join("") +
        "</span>"
      : ""
  }<span class=num>${x}</span></button>`;
}
function tapSpace(x) {
  if (mode === "ping") return sendSignal(x + 3);
  if (can() && !inspect && (!mode || mode === "tile") && legal(state, me, x))
    return choose("space", x);
  const a = state.board[x] || [],
    q = state.players.find((p) => p.tile?.x === x);
  modal(
    `<h2>Space ${x}</h2>${
      a.length
        ? "Top to bottom" +
          a
            .slice()
            .reverse()
            .map(
              (c) =>
                `<p>${chip(c)} ${colors[c]} · ${c < 5 ? "clockwise" : "backwards"}</p>`,
            )
            .join("") +
          "When a camel moves it takes everyone above it."
        : q
          ? q.name + (q.tile.d === 1 ? " cheers · +1" : " boos · −1")
          : "A tile needs an empty space other than 1, away from other spectators."
    }`,
  );
}
function roll() {
  if (can() && !mode && !inspect) return act("roll");
  modal(
    "<h2>The pyramid</h2>Take a pyramid ticket worth 1 EP at leg end. A random remaining die moves a camel 1–3 spaces. The grey die moves Black or White in reverse.<p>Remaining · " +
      state.dice.map((c) => (c === 5 ? "Grey" : colors[c])).join(", ") +
      "</p>",
  );
}
function seat(p, i) {
  const eligible = mode === "pair" && i !== me && p.partner === null;
  return `<button id=seat${i} class="seat ${state.turn === i && !state.over ? "active" : ""} ${eligible ? "target" : ""}" onclick="${eligible ? `act('pair',${i})` : `player(${i})`}">${portrait(i)}<span class=grow>#${i + 1} ${p.name}${i === me && !local ? " · You" : ""}<small>${!local && !online.includes(i) ? "Offline · " : ""}${p.partner !== null ? "↔ #" + (p.partner + 1) + " " : ""}${p.tickets.map(([c, v]) => (c === 5 ? "△1" : chip(c, letters[c] + v))).join(" ") || "No tickets"}</small></span><span class=money><img alt="Coins" src="art/tokens/1pound.jpg">${p.cash}</span></button>`;
}
function player(i) {
  const p = state.players[i];
  modal(
    `<h2>${p.name} · ${p.cash} EP</h2>${p.tickets.map(([c, v]) => `<p>${c === 5 ? "Pyramid" : colors[c]} ticket · ${v}</p>`).join("") || "No tickets yet."}<p>${p.tile ? "Spectator at " + p.tile.x : "Spectator in hand"}</p>Finish cards played · ${state.bets.flat().filter(([j]) => j === i).length}`,
  );
}
function render() {
  const focus = document.activeElement?.id,
    s = state,
    p = s.players[me],
    r = rank(s);
  const prompt = s.over
    ? "Race complete"
    : inspect
      ? "Inspect a piece"
      : mode === "space"
        ? "Choose a side"
        : mode === "tile"
          ? "Choose a lit space"
          : mode === "card"
            ? colors[selected] + " → First ↖ or Last ↗?"
            : mode === "pair"
              ? "Choose a partner"
              : mode === "ping"
                ? "Point to a space"
                : can()
                  ? "Your turn"
                  : "Thinking…";
  document.title = (can() ? "Your turn · " : "") + "Camel Up";
  app.innerHTML = `<div class=layout><section class=surface>
 <div class="bar ${can() ? "ready" : ""}" aria-live=polite><b>${s.over ? "Finish" : names[s.turn]}</b><span>${prompt}</span>${mode || inspect ? '<button class=secondary onclick="inspect=false;choose()">Cancel</button>' : `<span>Leg ${s.leg} · ${6 - s.dice.length}/5</span>`}</div>
 <div class=track>${pile(0)}${racers.map(ticket).join("")}${pile(1)}<span class=arrow style="left:35%;top:52%">⚑ →</span>${
   s.over
     ? Object.entries(s.board)
         .filter(([x, a]) => (x < 1 || x > 16) && a.length)
         .map(
           ([, a]) =>
             `<button class=spot style="left:36%;top:52%" onclick="positions()">${a.map((c, j) => camel(c, j, a.length, 3)).join("")}<span class=num>Finish</span></button>`,
         )
         .join("")
     : ""
 }${xy.map((_, j) => space(j + 1)).join("")}
 <button id=pyramid class="pyramid ${can() && !mode ? "playable" : ""}" aria-label="Roll pyramid for a 1 EP ticket" onclick="roll()">${pyramid}<span class=mini>${can() && !mode ? "Roll · +1" : "Pyramid"}</span></button>
 <button class=rolls aria-label="Pyramid tickets" onclick="roll()" title="Roll the pyramid · ${Math.max(0, state.dice.length - 1)} tickets left"></button>
 ${(s.rolled || []).map(({ color, face, n }, j) => `<span class="die shown" aria-label="${colors[face]} rolled ${n}" style="left:${[74, 74, 73.5, 70.8, 65][j]}%;top:${[56.1, 62.5, 67.6, 73.2, 76.5][j]}%;${color === 5 ? "background:#968d86;color:" + paint[face] : tint(color)}">${["", "⚀", "⚁", "⚂"][n]}</span>`).join("")}
 <button class=order onclick="positions()" aria-label="Race order ${r.map((c) => colors[c]).join(", ")}">⚑ ${r.map((c) => chip(c)).join("")}</button>
 ${mode === "space" ? `<div class=popupTile><b>Space ${selected} · Earn 1 EP when hit</b><br><button class=primary onclick="act('tile',selected,1)">Cheer +1<br><small>On top</small></button><button class=secondary onclick="act('tile',selected,-1)">Boo −1<br><small>Underneath</small></button><button onclick="choose()">Cancel</button></div>` : ""}</div>
 <div class=hand>${racers.map(card).join("")}<button class="tileButton ${p.tile ? "muted" : ""}" onclick="if(can()&&!inspect)choose('tile');else guide()" aria-label="Place spectator tile">${tile(me, 0)}</button>${names.length >= 6 && p.partner === null && can() ? `<button class=secondary aria-label="Choose partner" onclick="choose('pair')">🤝</button>` : ""}</div>
 <div class="caption ${practice || mode ? "guide" : ""}">${practice ? lesson() : mode === "card" ? "Tap the upper left pile for first or the upper right pile for last." : s.log[0] || "Take a ticket above, roll the pyramid, tap a space or play a card below."}</div>
 ${cover ? `<div class=private><h2>Pass to ${names[me]}</h2><button class=primary onclick="cover=false;render()">Show my hand</button></div>` : ""}
 </section><aside class=rack><div class=row><b class=grow>${s.over ? "Final scores" : "At the table"}</b><button onclick="positions()">Race order</button></div>
 ${s.players.map(seat).join("")}
 <div class=toolbar>${local || me === 0 ? `<button onclick="manage('restart')">Restart</button><button onclick="manage('end')">End game</button>` : ""}<button onclick="choose();inspect=true;render()">Inspect</button>${s.receipts?.length ? '<button onclick="receipt(0)">Scores</button>' : ""}${s.over ? rematch() : ""}${!local ? `<button onclick="choose('ping')">Ping</button><button onclick="recovery()">Seat backup</button><button onclick="navigator.clipboard.writeText(location.href).then(()=>toast('Room link copied'))">Link</button>` : ""}</div>
 ${!local && !muted ? `<div class=toolbar>${emojis.map((v, i) => `<button onclick="sendSignal(${i})">${v}</button>`).join("")}</div>` : ""}
 <div class=history aria-label="Race history">${s.log.map((l) => `<div>${l}</div>`).join("") || "The top camel leads a tie."}</div></aside></div>`;
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
function lesson() {
  if (state.over)
    return "Practice complete. Start a fresh table from the title.";
  if (state.turn === 1) return "Nora will roll. Watch who rides along.";
  const p = state.players[0];
  return !p.tickets.length
    ? "Try a ticket above the board. The number pays if that camel leads this leg."
    : !p.tile
      ? "Tap a vacant track space, then choose Cheer or Boo."
      : !state.bets.flat().some(([i]) => !i)
        ? "Choose a finish card below. Then choose First or Last above."
        : "Roll the pyramid. Five dice end the leg. Tap Inspect for help.";
}
function positions() {
  modal(
    "<h2>Running order</h2>" +
      rank(state)
        .map(
          (c, i) =>
            `<p>${i + 1}. ${chip(c)} ${colors[c]} · Space ${Object.keys(state.board).find((x) => state.board[x].includes(c))}</p>`,
        )
        .join("") +
      "<p>Top camels win ties. Black and White are excluded.</p>" +
      Object.entries(state.board)
        .filter(([, a]) => a.length)
        .map(
          ([x, a]) =>
            `<div>Space ${x} · ${a
              .slice()
              .reverse()
              .map((c) => colors[c])
              .join(" over ")}</div>`,
        )
        .join(""),
  );
}

function rematch() {
  const votes = state.votes || [];
  return `<button class=primary ${votes.includes(me) ? "disabled" : ""} onclick="popup.close();act('rematch')">${local ? "Race again" : "Rematch " + votes.length + "/" + names.length}</button>`;
}
function receipt(j) {
  const a = state.receipts[j],
    end = state.over && !j,
    sorted = state.players.slice().sort((p, q) => q.cash - p.cash);
  modal(`<h2>${
    end
      ? "Winner · " +
        sorted
          .filter((q) => q.cash === sorted[0].cash)
          .map((q) => q.name)
          .join(" & ")
      : "Leg " + a.leg + " settled"
  }</h2>
 ${end && state.last?.flight ? `<p>${colors[state.last.flight.group[0]]} crossed the finish line${state.last.flight.to < 1 ? " in reverse" : ""}.</p>` : !state.over && !j ? `<p>Leg ${state.leg} is next. The race continues until a camel crosses the line.</p>` : ""}
 <p>1st ${chip(a.order[0], colors[a.order[0]])} · 2nd ${chip(a.order[1], colors[a.order[1]])}</p>
 <table><tr><th>Seat</th><th>Start</th><th>Tile</th><th>Bets</th><th>Roll</th><th>Pair</th><th>EP</th></tr>
 ${a.rows.map((r, i) => `<tr><td>${names[i]}</td>${[r.open, r.tile, r.tickets, r.rolls, r.bonus, r.total].map((n) => `<td>${n}</td>`).join("")}</tr>`).join("")}</table><small>Leg totals stop at zero. Finish cards settle separately.</small>
 ${end ? `<h3>First · ${colors[a.order[0]]} / Last · ${colors[a.order[4]]}</h3>${a.reveals.map((b) => `<div class=reveal>${names[b.i]} · ${colors[b.c]} ${b.k ? "last" : "first"} · ${b.v > 0 ? "+" : ""}${b.v} EP</div>`).join("")}<h3>Final standings</h3>${sorted.map((q) => `<div>${q.name} · <b>${q.cash} EP</b></div>`).join("")}<p>${rematch()}<button onclick="location.href=location.pathname">Exit</button></p>` : '<button onclick="popup.close()">Back to table</button>'}
 ${state.receipts.length > j + 1 ? `<button onclick="receipt(${j + 1})">Previous leg</button>` : ""}${j ? `<button onclick="receipt(${j - 1})">Next leg</button>` : ""}`);
  if (speed)
    dlg.querySelectorAll(".reveal").forEach((el, i) =>
      el.animate(
        [{ opacity: 0, transform: "translateX(-12px)" }, { opacity: 1 }],
        {
          duration: 230 / speed,
          delay: Math.min(i * 110, 1500) / speed,
          fill: "backwards",
        },
      ),
    );
}
function rect(el) {
  const r = el.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
}
async function fly(el, to, hide = false, steps = []) {
  if (!el || !to || !speed) return;
  let [x, y] = rect(el),
    box = el.getBoundingClientRect(),
    copy = el.cloneNode(true);
  copy.removeAttribute("id");
  copy.style.opacity = 1;
  copy.setAttribute("aria-hidden", "true");
  copy.classList.add("flying");
  Object.assign(copy.style, {
    position: "fixed",
    left: box.x + "px",
    top: box.y + "px",
    width: box.width + "px",
    height: box.height + "px",
    translate: "none",
    margin: 0,
    rotate: "0deg",
  });
  if (hide) el.style.opacity = 0;
  document.body.append(copy);
  const path = [[x, y], ...steps, rect(to)];
  const frames = path.map(([u, v], i) => ({
    transform: `translate(${u - x}px,${v - y}px) scale(${hide ? 1 : i === path.length - 1 ? 0.4 : 1})`,
  }));
  try {
    await copy.animate(frames, {
      duration: (steps.length ? 570 : 370) / speed,
      easing: "ease-in-out",
    }).finished;
  } finally {
    copy.remove();
  }
}
async function animateMove(m) {
  if (!speed || document.hidden || dlg.open) return;
  let seatEl = $("#seat" + m.i);
  if (m.type === "roll" && m.flight) {
    const f = m.flight,
      k = f.group[0],
      pyr = $("#pyramid");
    chime(245);
    pyr.animate(
      [
        { rotate: "0deg" },
        { rotate: "-9deg" },
        { rotate: "8deg" },
        { rotate: "0deg" },
      ],
      { duration: 260 / speed },
    );
    const dieEl = document.createElement("div");
    dieEl.className = "die marker";
    dieEl.style.cssText =
      tint(k) + ";left:43%;top:71%;width:10cqw;height:10cqw;font-size:6cqw";
    dieEl.textContent = f.n;
    $(".track").append(dieEl);
    await dieEl.animate(
      [
        { transform: "scale(.25) rotate(-220deg)" },
        { transform: "scale(1.3)" },
        { transform: "scale(1)" },
      ],
      { duration: 350 / speed },
    ).finished;
    const dest = f.to > 16 || f.to < 1 ? $(".arrow") : $("#space" + f.to);
    let [u, v] = rect($("#space" + f.from)),
      steps = [];
    for (
      let z = f.from + Math.sign(f.via - f.from);
      ;
      z += Math.sign(f.via - f.from)
    ) {
      const spot = $("#space" + z);
      if (spot) steps.push(rect(spot));
      if (z === f.via) break;
    }
    const group = f.group.map((c) => $("#camel" + c));
    await Promise.all(
      group.map((el) => {
        const [x, y] = rect(el),
          [dx, dy] = rect(dest);
        const target = {
          getBoundingClientRect: () => ({
            x: dx + x - u,
            y: dy + y - v,
            width: 0,
            height: 0,
          }),
        };
        return fly(
          el,
          target,
          true,
          steps.map(([sx, sy]) => [sx + x - u, sy + y - v - 9]),
        );
      }),
    );
    if (f.owner >= 0) {
      let coin = $("#seat" + f.owner + " img").cloneNode();
      coin.style =
        "position:fixed;width:28px;clip-path:circle(48%);left:" +
        steps.at(-1)[0] +
        "px;top:" +
        steps.at(-1)[1] +
        "px";
      document.body.append(coin);
      await fly(coin, $("#seat" + f.owner), true);
      coin.remove();
    }
    dieEl.remove();
  } else if (m.type === "ticket") await fly($("#ticket" + m.c), seatEl);
  else if (m.type === "bet") {
    const back = $("#pile" + m.d).cloneNode(false),
      [x, y] = rect(seatEl);
    back.style.cssText =
      "position:fixed;left:" +
      x +
      "px;top:" +
      y +
      "px;width:42px;height:62px;opacity:0";
    document.body.append(back);
    await fly(back, $("#pile" + m.d));
    back.remove();
  } else if (m.type === "tile")
    await fly(
      m.i === me ? $(".hand .tile") : seatEl.querySelector(".portrait"),
      $("#space" + m.c),
    );
  else if (m.type === "pair")
    await fly(seatEl.querySelector(".portrait"), $("#seat" + m.c));
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dlg.open && state) choose();
});
if (key) resume();
else landing();
