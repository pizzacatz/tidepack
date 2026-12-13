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
let picks = [],
  names = [],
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
  hidePreview();
  dlg.innerHTML =
    '<button class=close aria-label="Close" onclick="popup.close()">✕</button>' +
    html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function home() {
  if (!state && !names.length && !id) {
    local = false;
    notice("");
    return landing();
  }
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
    `<div class=preferences><h2>Settings</h2><h3>Board</h3><p><label><input type=checkbox style="width:auto" ${document.body.classList.contains("labels") ? "checked" : ""} onchange="toggleLabels(this.checked)"> Show piece labels</label></p><p><label><input type=checkbox style="width:auto" ${localStorage.original === "yes" ? "checked" : ""} onchange="document.body.classList.toggle('original',this.checked);localStorage.original=this.checked?'yes':'no'"> Original scanned board</label></p><label>Motion <select onchange="localStorage.pace=speed=+this.value">${["Reduced", "Normal", "Fast"].map((v, i) => `<option value="${i}" ${speed === i ? "selected" : ""}>${v}</option>`).join("")}</select></label><h3>Sound</h3><p><label><input style="width:auto" type=checkbox ${sound ? "checked" : ""} onchange="sound=this.checked;localStorage.chime=sound?'yes':'no';chime()"> Sound cues</label></p><label><input style="width:auto" type=checkbox ${muted ? "checked" : ""} onchange="muted=this.checked;localStorage.quiet=muted?'yes':'no'"> Mute reactions and pings</label><h3>Table</h3><p><label><input style="width:auto" type=checkbox ${privateMode ? "checked" : ""} onchange="privateMode=this.checked;localStorage.curtain=privateMode?'yes':'no'"> Hide hand between local turns</label></p><a href="art/camelupRules.pdf" target="_blank">Second edition rulebook ↗</a><details><summary>Credits</summary><p><small>Camel adapted from <a href="https://github.com/googlefonts/noto-emoji/tree/v2026-09-24-unicode18_0/2D" target="_blank">Google Noto Emoji (2026)</a> · <a href="art/Apache-2.0.txt" target="_blank">Apache 2.0</a></small></p></details></div>`,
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
    `<h2>Earn the most Egyptian pounds (E£)</h2><p>The camels belong to everyone. The camel on top leads a tie. Black and White run backwards and carry passengers but never place.</p><h3>Choose one action per turn</h3><p><b>Take a ticket</b> above the track. Earn its value for first place this leg, 1 for second or lose 1 otherwise.</p><p><b>Tap the pyramid.</b> Take an E£1 ticket and move a camel with its passengers. The fifth die settles this leg. Play as many legs as needed until any camel crosses the finish line in either direction.</p><p><b>Tap a free space.</b> A spectator earns you 1 whenever hit. Cheer pushes the group one more step on top. Boo moves it back one, underneath.</p><p><b>Play a finish card.</b> Choose a card in your hand, then tap First or Last. Earlier correct bets pay 8, 5, 3, 2, then 1. Wrong bets cost 1.</p><p>At six or more players, tap the handshake in your hand to pair up for the leg to copy each other's best positive ticket. The first crossing in either direction ends the race.</p><a href="art/camelupRules.pdf" target="_blank">Read the full rules ↗</a>`,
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
  app.innerHTML = `<div class=hero><img class=cover src="art/cards/bettingBack.jpg" alt=""><section>
  <h1>Camel Up</h1><p class=edition>Second edition · 2–8 players</p>
  <div id=entry>
    <div class=playModes>
      <button class=primary onclick="joinForm()">Host online <small>Host password required</small></button>
      <button class=secondary onclick="lobbyLocal()">Play on this device <small>Pass &amp; play</small></button>
      <button class=secondary onclick="testSetup(true)">Play against bots</button>
    </div>
    <button class=learn onclick="practiceGame()">Learn to play</button>
    <p class=invitation>Joining a table? Open your invitation link.</p>${savedRooms()}
  </div></section></div>`;
  if (room) joinForm();
  warmBoard();
}
// Retain decoded critical images for subsequent hands and rematches.
const artCache = new Map();
function preloadArt(path) {
  if (!artCache.has(path)) {
    const img = new Image();
    img.src = "art/" + path;
    artCache.set(
      path,
      img
        .decode()
        .then(() => img)
        .catch((error) => {
          artCache.delete(path);
          throw error;
        }),
    );
  }
  return artCache.get(path);
}
function boardArt() {
  return [
    document.body.classList.contains("original")
      ? "camelboard.jpg"
      : "restored.png",
    "cards/bettingDeck.jpg",
    "cards/cheerDeck.jpg",
    "cards/booDeck.jpg",
    "tokens/pyramidticket.jpg",
    "tokens/1pound.jpg",
    "tokens/firstplayer.png",
  ];
}
function warmBoard() {
  Promise.allSettled(
    [...boardArt(), ...decks.map((d) => "cards/" + d + "Deck.jpg")].map(
      preloadArt,
    ),
  );
}
async function prepareTable() {
  window.scrollTo(0, 0);
  const files = [
    ...boardArt(),
    ...names.map((_, i) => "cards/" + decks[character(i)] + "Deck.jpg"),
  ];
  if (names.length >= 6)
    files.push("cards/partnerFront.jpg", "cards/partnerBack.jpg");
  app.innerHTML =
    "<div class=preparing role=status><h2>Preparing the board…</h2></div>";
  while (true) {
    try {
      await Promise.all(files.map(preloadArt));
      return;
    } catch {
      app.innerHTML =
        "<div class=preparing role=alert><h2>Board artwork could not load</h2><p>Check your connection and try again.</p><button class=primary>Retry</button></div>";
      await new Promise((done) => ($(".preparing button").onclick = done));
      $(".preparing").textContent = "Preparing the board…";
    }
  }
}
let widget;
function joinForm() {
  $("#entry").innerHTML =
    `<h2>${room ? "Join a table" : "Host online"}</h2><label>Your name<input id=namebox maxlength=16 autocomplete=off></label>${room ? "" : "<label>Host password<input type=password id=pass autocomplete=off></label>"}<div id=challenge></div><button class=primary id=enter onclick="connect()">${room ? "Join table" : "Create table"}</button>${room ? "<button class=secondary onclick=restore()>Restore my seat</button>" : '<button class=secondary onclick="landing()">Back</button>'}`;
  const target = $("#challenge");
  const load = () => {
    if (target.isConnected)
      widget = turnstile.render("#challenge", {
        sitekey: SITEKEY,
        action: room ? "join" : "create",
        size: $("#challenge").clientWidth < 300 ? "compact" : "normal",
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
  const submit = $("#enter");
  submit.disabled = true;
  $("#entry .secondary")?.setAttribute("disabled", "");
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
    submit.disabled = false;
    $("#entry .secondary")?.removeAttribute("disabled");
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
  window.scrollTo(0, 0);
  local = true;
  names = [];
  picks = [];
  lobby();
}
const characters = [
  "Girl",
  "Pilot",
  "Lady",
  "Gentleman",
  "Flapper",
  "Sultan",
  "Traveler",
  "Sneak",
];
function character(i) {
  return assignCharacters(names.map((_, idx) => picks[idx] ?? null))[i] ?? i;
}
function pickerGrid(i, solo = false) {
  return `<div class="picker">${characters
    .map((label, c) => {
      const taken = !solo && picks.some((v, j) => j !== i && v === c);
      return `<button class="choice" aria-pressed="${(solo ? 0 : character(i)) === c}" aria-label="${label}" ${taken ? "disabled" : ""} onclick="pickCharacter(${i},${c},${solo})">${portrait(i, c)}<span>${label}</span></button>`;
    })
    .join("")}</div>`;
}
function pickCharacter(i, c, solo) {
  if (solo) {
    dlg
      .querySelectorAll(".choice")
      .forEach((el, j) => el.setAttribute("aria-pressed", String(j === c)));
    return;
  }
  dlg.close();
  if (local) {
    picks[i] = c;
    lobby();
  } else act("character", c);
}
// Never offer a wall of empty portrait frames on a cold connection.
async function characterDialog(content) {
  modal('<p class="loadingPortraits" role="status">Loading characters…</p>');
  const loading = dlg.querySelector(".loadingPortraits");
  const results = await Promise.allSettled(
    decks.map((d) => preloadArt("cards/" + d + "Deck.jpg")),
  );
  if (!loading.isConnected || !dlg.open) return;
  if (results.some((r) => r.status === "rejected")) {
    loading.textContent = "Some characters couldn’t load.";
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = () => characterDialog(content);
    dlg.append(retry);
    return;
  }
  modal(content);
  dlg
    .querySelector('.choice[aria-pressed="true"]')
    ?.focus({ preventScroll: true });
}
function pickFor(i) {
  characterDialog(
    `<h2>Choose for ${names[i]}</h2>${pickerGrid(i)}<small>Reserved portraits are dimmed. Unclaimed portraits are assigned at the start.</small>`,
  );
}
function testSetup(cpu) {
  characterDialog(`<h2>${cpu ? "Play against bots" : "Control every seat"}</h2>
    <p>Choose your character</p>${pickerGrid(0, true)}
    <label class=seatCount>Players ${cpu ? "including you" : ""} <select id=count>${Array.from({ length: 7 }, (_, i) => `<option ${i === 2 ? "selected" : ""}>${i + 2}</option>`).join("")}</select></label>
    <button class=primary onclick="beginTest(${cpu})">Start race</button>`);
}
function beginTest(cpu) {
  const n = Number($("#count").value);
  picks = [
    Array.from(dlg.querySelectorAll(".choice")).findIndex(
      (el) => el.getAttribute("aria-pressed") === "true",
    ),
  ];
  dlg.close();
  testing = local = true;
  bots = cpu;
  names = Array.from({ length: n }, (_, i) =>
    cpu ? (i ? "Bot " + i : "You") : "Player " + (i + 1),
  );
  act("start");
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
function openTableMenu() {
  if (!state || busy || cover) return;
  modal(`<h2>Table controls</h2><div class=tableActions>
 <button onclick="positions()">Race order</button>
 ${state.receipts?.length ? '<button onclick="state.over?celebrate(false):receipt(0)">Scores</button>' : ""}
 ${!local ? `<button onclick="recovery()">Seat backup</button><button onclick="navigator.clipboard.writeText(location.href).then(()=>toast('Room link copied'))">Copy invitation</button>` : ""}
 ${local || me === 0 ? `<button onclick="manage('restart')">Restart race</button><button onclick="manage('end')">End game</button>` : ""}
 <button onclick="popup.close();home()">Leave table</button></div>`);
}
function manage(action) {
  const restart = action === "restart";
  modal(
    `<h2>${restart ? "Restart" : "End"} this race?</h2><p>${restart ? "All scores and bets will reset. The same players will start a new race." : "Everyone will return to the lobby. This race will be discarded without awarding a win."}</p><button onclick="popup.close()">Cancel</button><button class=primary onclick="popup.close();act('${action}')">${restart ? "Restart race" : "End race"}</button>`,
  );
}
function practiceGame() {
  characterDialog(
    `<h2>Choose your character</h2>${pickerGrid(0, true)}<button class=primary onclick="startPractice()">Start practice</button>`,
  );
}
function startPractice() {
  picks = [
    Array.from(dlg.querySelectorAll(".choice")).findIndex(
      (el) => el.getAttribute("aria-pressed") === "true",
    ),
  ];
  dlg.close();
  practice = local = true;
  names = ["You", "Nora"];
  act("start");
}
function portrait(i, c = character(i)) {
  return `<span class=portrait style="background-image:url(art/cards/${decks[c]}Deck.jpg)"></span>`;
}
function lobby() {
  hidePreview();
  const host = local || me === 0;
  app.innerHTML = `<section class="lobby paper"><h2>${local ? "Pass & play" : "Race lobby"} · ${names.length}/8</h2>
 ${local && names.length < 8 ? '<form class=row onsubmit="event.preventDefault();names.push(safe(extra.value));picks.push(null);lobby()"><input id=extra aria-label="Player name" placeholder="Player name" maxlength=16 required><button>Add</button></form>' : ""}
 ${!local && host ? '<label>Private invitation<input id=invite readonly onclick="this.select()"></label><button onclick="navigator.clipboard.writeText(invite.value).then(()=>toast(\'Link copied\')).catch(()=>invite.select())">Copy link</button>' : ""}
 <p>${!local && host && names.some((_, i) => !online.includes(i)) ? "Wait for offline guests or free their seats before starting." : local && names.length < 2 ? (names.length ? "Add one more player to start." : "Add two players to start.") : host ? "Choose your characters. Turn order is random." : "Waiting for the host to start."}</p>
 ${names.map((n, i) => `<div class="seat">${portrait(i)}<span class=grow>${n}${!local && me === i ? " · You" : ""}${!local && !online.includes(i) ? " · Offline" : ""}</span>${local || i === me ? `<button onclick="pickFor(${i})">${picks[i] == null ? "Choose character" : "Change"}</button>` : ""}</div>`).join("")}
 ${!local && host ? names.map((n, i) => (i && !online.includes(i) ? `<button onclick="act('vacate',${i})">Free offline seat · ${n}</button>` : "")).join("") : ""}
 ${local && names.length ? '<button onclick="names.pop();picks.pop();lobby()">Remove last</button>' : ""}
 ${host && names.length >= 2 && (local || names.every((_, i) => online.includes(i))) ? `<button class=primary onclick="act('start')">Start race</button>` : ""}
 ${local && !names.length ? '<button onclick="testSetup(false)">Control every seat</button>' : ""}</section>`;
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
    picks = names.map(() => null);
    mode = "";
    cover = false;
    practice = testing = bots = false;
    me = 0;
    lobby();
    return;
  }
  let next = structuredClone(state);
  if (args[0] === "start" || args[0] === "rematch" || args[0] === "restart")
    next = start(names);
  else if (!play(next, practice || bots ? state.turn : me, ...args))
    return toast("Choose a legal move");
  if (!state) picks = assignCharacters(names.map((_, i) => picks[i] ?? null));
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
        await animateMove(data.state.last, data.state);
      } catch (e) {
        console.warn("Skipped motion", e);
      }
    }
    if (data.picks) picks = data.picks;
    ({ names, state, me, revision, online } = data);
    if (changed && (!state || !state.last) && (old || state)) dlg.close();
    if (changed) {
      if (!state?.last || state.leg !== old?.leg) tileSides.length = 0;
      mode = "";
      selected = -1;
      inspect = false;
    }
    if (!state) {
      warmBoard();
      if (dlg.open && dlg.querySelector(".picker,.loadingPortraits"))
        dlg.close();
      lobby();
      return;
    }
    if (!old || (changed && !state.last)) await prepareTable();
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
    const finishing = scored && state.over && state.receipts?.length;
    if (scored) dlg.close();
    if (finishing) {
      document.body.classList.add("settlingRace");
    }
    render();
    if (
      changed &&
      !state.last &&
      state.opening?.length &&
      speed &&
      !document.hidden
    )
      await openRace();
    if (changed && speed && state.last?.type === "pair")
      document.querySelectorAll(".handshake.paired").forEach((el) =>
        el.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          duration: 240 / speed,
        }),
      );
    if (changed && me === state.turn && !state.over) chime();
    if (changed && old && speed && !scored)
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
    if (scored && state.receipts?.length) {
      try {
        if (!document.hidden) {
          await payLeg(state.receipts[0]);
          if (finishing) await revealFinish(state.receipts[0]);
        }
      } finally {
        if (finishing) {
          document.body.classList.remove("settlingRace");
          render();
          celebrate();
        }
      }
    }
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
// Google Noto Emoji 2D, U+1F42A, Unicode 18 (Apache-2.0).
// Original paths with racer palettes and mirrored clockwise runners.
const palette = [
  ["#269efa", "#1262bd", "#113a70"],
  ["#5bcf45", "#258638", "#175124"],
  ["#ff5044", "#bd212b", "#831828"],
  ["#ffdb21", "#df9217", "#935923"],
  ["#b068ed", "#7330af", "#502474"],
  ["#31313b", "#101019", "#aca9aa"],
  ["#fffef9", "#b7bdca", "#7b6e66"],
];
// The track turns after 6 and 13. Direction depends on the square, not the die.
function facesRight(c, x) {
  return c < 5 !== (x >= 7 && x <= 13);
}
function faceAt(el, c, x) {
  const right = facesRight(c, x);
  el.querySelector("g").setAttribute(
    "transform",
    right ? "translate(128 0) scale(-1 1)" : "",
  );
  el.querySelector("text").setAttribute("x", right ? 46 : 82);
}
const camelWidth = 8.35,
  camelRise = 7.25;
function stackLift(j) {
  return camelRise * j;
}
function hopRoute(f) {
  const direction = Math.sign(f.via - f.from);
  const route = Array.from(
    { length: f.n },
    (_, j) => f.from + (j + 1) * direction,
  );
  if (f.delta) route.push(f.to);
  return route;
}
// Replay the recorded draw without spending any of the first leg's dice.
async function openRace() {
  const track = $(".track"),
    bar = $(".bar"),
    opening = { placed: {}, skip: false };
  const layout = $(".layout");
  layout.classList.add("opening");
  bar.innerHTML = "<b>Starting grid</b><span></span>";
  const banner = document.createElement("div");
  banner.className = "boardBanner setupBanner";
  banner.innerHTML =
    '<strong>Setting up the game</strong><span role="status"></span><button type="button">Skip setup</button>';
  track.append(banner);
  const skip = () => {
    opening.skip = true;
    for (const a of track.getAnimations({ subtree: true }))
      if (a.effect.getComputedTiming().endTime !== Infinity) a.finish();
  };
  banner.querySelector("button").onclick = skip;
  const onHide = () => {
    if (document.hidden) skip();
  };
  document.addEventListener("visibilitychange", onHide);
  for (const [c] of state.opening) $("#camel" + c).style.visibility = "hidden";
  try {
    for (const [j, [c, n]] of state.opening.entries()) {
      if (opening.skip) break;
      const from = c < 5 ? 0 : 17,
        to = c < 5 ? n : 17 - n;
      const flight = { group: [c], n, from, to, via: to };
      const status = bar.querySelector("span");
      banner.querySelector("span").textContent =
        "Roll " + (j + 1) + " of " + state.opening.length;
      banner.style.setProperty(
        "--progress",
        (100 * (j + 1)) / state.opening.length + "%",
      );
      status.textContent = "Rolling…";
      const die = await dispense(flight, opening);
      if (opening.skip) break;
      status.textContent = colors[c] + " · " + n + " → " + to;
      await hopGroup(flight, state, opening);
      opening.placed[to] = (opening.placed[to] ?? 0) + 1;
      die.remove();
    }
  } catch (e) {
    console.warn("Skipped starting rolls", e);
  } finally {
    document.removeEventListener("visibilitychange", onHide);
    render();
  }
}
function tileCue(f, board, landing, rate) {
  const [x, y] = rect(landing(f.via)),
    [tx, ty] = rect(landing(f.to));
  const area = board.getBoundingClientRect(),
    dx = tx - x,
    dy = ty - y;
  const cue = document.createElement("div");
  cue.className = "tileCue";
  cue.style.left = x - area.left + "px";
  cue.style.top = y - area.top + "px";
  cue.style.setProperty("--accent", f.delta > 0 ? "#98ffbb" : "#ffb98b");
  const target = f.to < 1 || f.to > 16 ? "Finish" : f.to;
  cue.innerHTML = `<span style="width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)"></span><b>${f.delta > 0 ? "Cheer · Forward 1" : "Boo · Back 1"}<small>${f.via} → ${target}</small></b>`;
  board.append(cue);
  const tag = cue.querySelector("b");
  const margin = tag.offsetWidth / 2 + 6;
  tag.style.left =
    Math.max(margin, Math.min(area.width - margin, x - area.left)) -
    (x - area.left) +
    "px";
  tag.style.top = (dy > 0 ? -1 : 1) * area.width * 0.092 + "px";
  landing(f.via)
    .querySelector(".tile")
    ?.animate([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], {
      duration: 520 / rate,
      iterations: 2,
    });
  cue
    .querySelector("span")
    .animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }], {
      duration: 370 / rate,
    });
  chime(f.delta > 0 ? 720 : 225);
  return cue;
}
async function hopGroup(f, next, opening) {
  const board = $(".track"),
    unit = board.clientWidth / 100;
  const route = hopRoute(f),
    pieces = f.group.map((c) => $("#camel" + c));
  board.classList.add("hopping");
  const area = board.getBoundingClientRect();
  const origin = opening
      ? [area.left + area.width * 0.35, area.top + area.height * 0.526]
      : rect(pieces[0]),
    rate = speed * (opening ? 1.35 : 1);
  const copies = pieces.map((el, j) => {
    const ghost = el.cloneNode(true);
    ghost.removeAttribute("id");
    ghost.classList.add("jumper");
    ghost.style.visibility = "visible";
    const box = el.getBoundingClientRect(),
      container = board.getBoundingClientRect();
    Object.assign(ghost.style, {
      position: "absolute",
      left:
        (opening ? origin[0] - box.width / 2 : box.left) -
        container.left +
        "px",
      top:
        (opening ? origin[1] - box.height / 2 : box.top) - container.top + "px",
      bottom: "auto",
      translate: "none",
      width: box.width + "px",
      height: box.height + "px",
    });
    board.append(ghost);
    el.style.visibility = "hidden";
    return ghost;
  });
  const landing = (x) => (x < 1 || x > 16 ? $(".arrow") : $("#space" + x));
  let cue;
  let u = 0,
    v = 0;
  try {
    if (opening)
      await copies[0].animate(
        [
          { transform: "scale(.1)", opacity: 0 },
          { transform: "scale(1.18)" },
          { transform: "none" },
        ],
        { duration: 235 / rate },
      ).finished;
    for (const [j, x] of route.entries()) {
      if (opening?.skip) break;
      const final = j === route.length - 1;
      const [cx, cy] = rect(landing(x));
      // Intermediate stops use the untouched table. Only the destination uses
      // the final stack order, including a possible insertion underneath.
      const below = final
        ? next.board[x].indexOf(f.group[0])
        : opening
          ? (opening.placed[x] ?? 0)
          : (state.board[x]?.length ?? 0);
      const dx = cx - origin[0],
        dy = cy - origin[1] - stackLift(below) * unit;
      const arc = Math.min(
        4.4 * unit + Math.abs(dy - v) * 0.34,
        Math.max(
          0,
          origin[1] +
            Math.min(v, dy) -
            stackLift(copies.length - 1) * unit -
            board.getBoundingClientRect().top -
            (camelWidth * unit) / 2,
        ),
      );
      const frames = Array.from({ length: 15 }, (_, k) => {
        const t = k / 14;
        return {
          transform:
            "translate(" +
            (u + (dx - u) * t * t * (3 - 2 * t)) +
            "px," +
            (v + (dy - v) * t - 4 * arc * t * (1 - t)) +
            "px)",
        };
      });
      const duration = (j === f.n ? 650 : 275) / rate;
      const jumps = copies.map((el) =>
        el.animate(frames, { duration, fill: "forwards" }),
      );
      await Promise.all(jumps.map((a) => a.finished));
      copies.forEach((el, k) => faceAt(el, f.group[k], x));
      u = dx;
      v = dy;
      chime(305 + j * 55);
      // A small impact ring marks each landing, including the tile before a bonus hop.
      const ring = document.createElement("i");
      ring.className = "landingRing";
      const area = board.getBoundingClientRect();
      ring.style.left = cx - area.left + "px";
      ring.style.top = cy - area.top + unit * (2.8 - stackLift(below)) + "px";
      board.append(ring);
      ring
        .animate(
          [
            { transform: "scale(.55)", opacity: 1 },
            { transform: "scale(1.3)", opacity: 0 },
          ],
          { duration: 240 / rate },
        )
        .finished.finally(() => ring.remove());
      if (!final && x === f.via && f.delta)
        cue = tileCue(f, board, landing, rate);
      if (!final)
        await new Promise((done) =>
          setTimeout(done, (x === f.via ? 850 : below ? 115 : 60) / rate),
        );
    }
  } finally {
    cue?.remove();
    board.classList.remove("hopping");
    copies.forEach((el) => el.remove());
    pieces.forEach((el) => (el.style.visibility = ""));
  }
}
function camel(c, j, x) {
  const [body, shade, nose] = palette[c],
    eye = c === 5 ? "#ffefd5" : "#29272b";
  const right = facesRight(c, x);
  return `<svg id="camel${c}" class="animal" style="left:50%;width:${camelWidth}cqw;bottom:calc(50% + ${stackLift(j) - camelWidth / 2}cqw);--outline:${c === 5 ? "#fae4bd" : "#452613"}" viewBox="0 0 128 128" aria-hidden="true"><g transform="${right ? "translate(128 0) scale(-1 1)" : ""}"><path style="fill:${shade};" d="M62.87,81.8l-10.28,2.53c0,0,1.9,14.78,1.48,16.82c-0.42,2.04-2.18,9.57-2.75,10.14
	c-0.56,0.56-4.84,4.47-3.45,6.41c0.99,1.37,3.41,1.76,5.77,1.76c1.34,0,4.86-0.11,5.49-1.58c0.63-1.48,0.53-3.63,0.53-3.63
	s4.12-8.66,4.54-11.19C64.63,100.53,62.87,81.8,62.87,81.8z"/>
<path style="fill:${shade};" d="M88,88.21c0,0,2.25,10.56,1.9,12.46c-0.35,1.9-1.9,7.46-2.25,8.24c-0.35,0.77-3.8,5.3-1.69,6.83
	c1.65,1.2,3.8,1.2,5.63,1.2c2.71,0,4.5-1.06,5.14-2.11c0.63-1.06,0.49-4.36,0.49-4.36s2.89-9.85,2.96-11.12s-2.82-16.05-2.82-16.05
	L88,88.21z"/>
<path style="fill:${shade};" d="M54.91,18.45L39.64,38.16l-21.4,0.49l0.07-0.49L12.4,43.4c0,0,2.5-0.35,4.12-0.88
	c1.08-0.35,2.18-0.77,2.96-0.56c0.77,0.21,3.27,1.9,4.54,2.53c1.27,0.63,3.94,1.9,3.94,1.9l0.21,8.52l12.6,7.88l7.53-11.9
	c0,0,0.14-6.62,0.7-7.67c0.56-1.06,4.06-3.25,5-10.56c0.6-4.68,0.81-6.26,0.81-6.26s3.68-2.78,4.19-5.07
	c0.67-2.99-0.88-5.03-0.88-5.03L54.91,18.45z"/>
<path style="fill:${body};" d="M51.68,24.86c0,0-0.14,10.49-2.25,14.22c-1.61,2.85-6.04,6.39-9.7,6.72
	c-8.52,0.77-18.5-5.91-20.71-5.66c-1.9,0.21-7.04,6.9-13.16,0.99c-4.51-4.36-1.9-17.46,8.66-19.71c3.82-0.81,7.88-1.06,9.22-1.69
	c1.34-0.63,4.37-4.54,7.74-6.19c3.87-1.9,6.83-1.97,6.83-1.97s0.87-4.08,4.58-3.94c3.8,0.14,3.45,4.15,3.45,4.15
	s1.41,0.21,2.82,1.27c0.8,0.6,2.25,2.18,2.25,2.18s4.28-2.52,6.48,0.7C61.32,20.99,51.68,24.86,51.68,24.86z"/>
<path style="fill:${nose};" d="M7.49,30.77c0,0,4.56-3.01,6.19-1.22c1.97,2.16-5.49,4.41-5.49,4.41L8.01,37.1
	c0,0,0.99,0.99,2.77,0.89s3.52-1.6,4.55-0.47s-3.43,5.6-9.27,2.43c-2.06-1.12-2.91-4.41-2.46-4.73c1.13-0.8,0.99,1.6,1.69,0.99
	c0.19-0.61,0.19-3.85,0.19-3.85s-1.27-3.61,0.05-4.27C6.84,27.44,7.49,30.77,7.49,30.77z"/>
<path style="fill:${eye};" d="M32.65,25.56c0.94-0.19,2.44-0.15,4.69-0.09c1.74,0.05,3.79-0.03,3.85,0.94
	c0.09,1.5-0.87,2.24-1.64,2.72c-1.13,0.7-3.14,0.75-4.5,0.14C32.49,28.12,31.71,25.75,32.65,25.56z"/>
<path style="fill:${eye};" d="M33.16,26.31c0,0-0.35,0.66-1.74,1.45c-0.74,0.43-2.32,0.31-2.3,1.45c0.02,1.06,1.71,1.03,3.12,0.38
	c1.41-0.66,2.39-2.02,2.39-2.02l0.25,1.08c0,0-0.87,0.89-1.62,1.27c-0.75,0.38-2.17,0.89-1.63,1.74c0.54,0.84,2.4,0.25,3.46-0.72
	c0.93-0.84,1.79-2.01,1.79-2.01l0.82,0.21c0,0-0.59,1.1-1.15,1.71c-0.56,0.61-1.95,1.53-1.13,2.49c0.82,0.96,2.73-0.66,3.5-2.23
	c0.73-1.5,0.77-2.77,0.77-2.77L33.16,26.31z"/>
<path style="fill:${body};" d="M39.36,54.94c-5.14,1.13-11.26-2.14-11.26-2.14s0.05,13.46,2.32,19.6
	c2.09,5.65,6.78,10.5,12.98,12.75s13.05,2.53,16.14,2.35s4.13-0.47,4.13-0.47s1.22,0.75,1.78,1.03c0.56,0.28,1.5,0.47,1.5,0.47
	s2.06,8.54,1.78,11.73c-0.28,3.19-3.38,13.7-3.38,13.7s-4.64,3.78-3,5.91c1.08,1.41,4.79,1.79,7.41,1.79s6.09-0.55,6.9-3.52
	c0.42-1.56,0.33-4.38,0.33-4.38s1.22-5.35,1.69-7.23c0.47-1.88,1.31-4.04,1.31-5.26s-0.56-4.6-0.56-6.76s0-4.41,0-4.41
	s5.63,0.09,11.36-0.66c5.73-0.75,8.82-2.72,8.82-2.72s2.72,6.1,3.47,8.54c0.75,2.44,1.22,4.13,1.22,4.79c0,0.66-2.16,10.7-2.16,10.7
	s-4.6,4.6-4.22,7.04c0.38,2.44,4.13,2.16,8.63,1.78s4.88-2.72,4.88-4.88s3.38-11.64,3.38-13.89c0-2.25-3.19-12.48-2.91-13.98
	c0.28-1.5,1.03-4.41,1.5-6.85c0.47-2.44,0.84-6.76,0.84-6.76s1.13,5.63,2.91,8.54s4.41,6.1,6.1,4.5c1.69-1.6-1.6-2.91-2.35-7.13
	s-1.03-16.42-4.13-23.65c-3.1-7.23-10.04-9.57-10.04-9.57s-3.06-14.48-5.13-18.89s-7.17-9.64-13.55-9.08
	c-6.38,0.56-12.93,3.81-15.56,8.97s-3.31,15.8-4.06,16.37c-0.75,0.56-6.57,3-8.82,7.98c-2.25,4.97-2.25,8.26-2.25,8.26
	s-3.69,1.23-6.38-1.03c-3.26-2.75-2.59-9.92-2.59-9.92S47.05,53.25,39.36,54.94z"/>
<path style="fill:${shade};" d="M86.66,13.36c-5.91,0.09-9.35,3.46-11.64,7.79c-2.72,5.16-3.28,7.7-3.28,7.7s0.74-0.01,2.25-1.78
	c1.29-1.51,2.22-3.65,4.08-3.12c2.85,0.81-3.2,7.62,1.62,9.01c6.83,1.97,2.71-8.41,7.07-8.27c5.07,0.16-0.2,9.51,6.46,8.48
	c6.24-0.97-0.52-8.76,3.18-9.96c2.43-0.79,2.55,2.37,3.48,3.66c1.5,2.06,2.72,2.73,2.72,2.73s-1.14-6.36-4.79-10.98
	C95.49,15.65,92.16,13.27,86.66,13.36z"/></g><text x="${right ? 46 : 82}" y="78" text-anchor="middle" fill="white" stroke="#301b19" stroke-width="7" paint-order="stroke" font-size="39" font-weight="bold">${letters[c]}</text></svg>`;
}
// Both walls share a vertical ridge. Interpolate along the two sloping
// base edges so each masonry course follows its own face in projection.
function wallPoint(side, t, u) {
  return [73 + side * 67 * t * u, 6 + t * (102 - 21 * u)]
    .map((n) => +n.toFixed(2))
    .join(" ");
}
function mortar(side) {
  const rows = [0.18, 0.32, 0.47, 0.63, 0.81, 1];
  const point = (t, u) => wallPoint(side, t, u);
  return rows
    .map((t, i) => {
      const above = rows[i - 1] ?? 0;
      const line = "M" + point(t, 0) + "L" + point(t, 1);
      const cuts = [
        [],
        [0.5],
        [0.28, 0.78],
        [0.5],
        [0.17, 0.5, 0.83],
        [0.29, 0.71],
      ][i];
      return (
        line +
        cuts.map((u) => "M" + point(above, u) + "L" + point(t, u)).join("")
      );
    })
    .join("");
}
const pyramid = `<svg viewBox="0 0 146 116" aria-hidden="true">
 <defs>
 <linearGradient id="sand" x1="0" y1="0" x2=".28" y2="1"><stop stop-color="#fff5b4"/><stop offset=".6" stop-color="#ffd073"/><stop offset="1" stop-color="#e69a39"/></linearGradient>
 <linearGradient id="shade" x1=".2" y1="0" x2=".8" y2=".9"><stop stop-color="#f5b54a"/><stop offset="1" stop-color="#a9501c"/></linearGradient>
 </defs>
 <path fill="#582c18" d="M73 1L145 89L73 114L1 89Z"/>
 <path fill="url(#sand)" d="M73 6V108L6 87Z"/>
 <path fill="url(#shade)" d="M73 6V108L140 87Z"/>
 <path d="${mortar(-1)}${mortar(1)}" stroke="#ffdf8d" stroke-opacity=".7" stroke-width="2" transform="translate(0 1)" fill="none"/>
 <path d="${mortar(-1)}${mortar(1)}" stroke="#864517" stroke-width="1.2" fill="none"/>
 <path d="M73 6V109" stroke="#7f3a12" stroke-width="1.8"/>
 <path d="M73 6V24L61 20Z" fill="#fff5af"/>
 <path d="M73 6V24L85 20Z" fill="#f6bb46"/>
 <g transform="matrix(1 -.313 .328 .897 96 68.8)">
  <rect x="-12" y="-14" width="24" height="28" rx="1.6" fill="#3c1d12" stroke="#6f381a" stroke-width="3"/>
  <path fill="#1d1311" d="M-11-13H11V6L-11 10Z"/>
  <clipPath id="chuteMask"><rect x="-11" y="-13" width="22" height="26"/></clipPath><g clip-path="url(#chuteMask)"><g class="door">
   <rect x="-10.5" y="-12.5" width="21" height="25" rx="1" fill="#edac47" stroke="#743812" stroke-width="1.2"/>
   <path d="M-8-9H8V9H-8Z M-4 0L0-5L4 0L0 5Z" fill="none" stroke="#b56822" stroke-width="1.3"/>
  </g></g>
  <path d="M-14-16H14V-12H-14Z M-14 12H14V16H-14Z" fill="#ffce70" stroke="#713817" stroke-width="1.4"/>
  <circle class="outlet" r=".1" fill="none"/>
 </g>
</svg>`;
const can = () => state && !state.over && state.turn === me && !cover;
function choose(m = "", c = -1) {
  if (busy || pending) return;
  inspect = m === "inspect";
  mode = inspect ? "" : m;
  selected = c;
  render();
  if (m === "space") $(".popupTile .primary")?.focus({ preventScroll: true });
  else if (m === "card") $("#pile0")?.focus();
  else if (m === "pair") $(".seat.target")?.focus();
}
function slot(i) {
  const [x, y] = xy[i - 1];
  return `left:${x / 5.14}%;top:${y / 6}%`;
}
function pile(k) {
  return `<button data-hint="${k ? "Last" : "First"} · ${state.bets[k].length} bets" style="--depth:${Math.min(5, state.bets[k].length)}px" class="finish ${state.bets[k].length ? "dealt" : ""} ${mode === "card" ? "target" : ""}" id=pile${k} onclick="finish(${k})" aria-label="Overall ${k ? "loser" : "winner"}, ${state.bets[k].length} bets"><span>${k ? "Last" : "First"} · ${state.bets[k].length}</span></button>`;
}
function finish(k) {
  if (mode === "card" && can()) return act("bet", selected, k);
  const mine = state.bets[k]
    .filter(([i]) => i === me)
    .map(([, c]) => colors[c]);
  modal(
    `<h2>Overall ${k ? "loser" : "winner"}</h2><p>Choose a finish card in your hand, then tap First or Last. Once played, that card is spent.</p><p>Correct cards pay E£8, E£5, E£3, E£2, then E£1 in order. Wrong guesses cost E£1.</p>${local ? "" : `Your picks · ${mine.join(", ") || "None yet"}`}`,
  );
}
// The sheet contains three distinct faces per color. Both E£2 tickets
// deliberately share an image. Its color order differs from the race order.
function ticketFace(color, value) {
  const first = { Blue: 0, Green: 3, Purple: 6, Red: 9, Yellow: 12 };
  const offset = { 5: 0, 3: 1, 2: 2 };
  return value === undefined ? null : first[color] + offset[value];
}
function ticket(c) {
  const a = state.stock[c],
    idx = ticketFace(colors[c], a[0]) ?? 0;
  return `<button class="ticket ${a.length ? (can() && !mode ? "playable" : "") : "empty"}" id=ticket${c} style="left:${[12.8, 23.1, 33.5, 44, 54.8][c]}%;top:${[41.7, 38.3, 35.1, 31.9, 28.9][c]}%;background-position:${(idx % 5) * 25}% ${Math.floor(idx / 5) * 50}%" onclick="take(${c})" aria-label="${colors[c]} ticket, ${a[0] ?? "sold out"}, ${a.length} left" data-hint="${a.length} left · First +${a[0] || 0}, second +1, otherwise −1"><strong>${a[0] || "–"}</strong><i class=stock aria-hidden=true>${"•".repeat(a.length)}</i><span>${colors[c]}</span></button>`;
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
  return `<button id=card${c} style="--angle:${(c - 2) * 4}deg;background-image:url(art/cards/${decks[character(me)]}Deck.jpg);background-position:${(idx % 3) * 50}% ${Math.floor(idx / 3) * 100}%" class="card ${used ? "empty" : selected === c && mode === "card" ? "chosen" : can() ? "playable" : ""}" aria-label="${colors[c]} finish card${used ? " played" : ""}" ${used ? "disabled" : ""} onclick="if(can()&&!inspect)choose(mode==='card'&&selected===${c}?'':'card',${c});else finish(0)"><span>${used ? "Used" : colors[c]}</span></button>`;
}
// Previewing the other face never spends a turn or changes a placed tile.
const tileSides = [];
function handTile(p) {
  const d = tileSides[me] ?? p.tile?.d ?? 1;
  return `<div class=tileControls><button class="tileButton ${p.tile ? "muted" : ""}" onclick="if(can()&&!inspect)choose('tile');else guide()" aria-label="Place spectator tile · ${d === 1 ? "Cheer" : "Boo"}">${tile(me, d)}</button><button class=flipTile onclick="flipTile()" aria-label="Flip to ${d === 1 ? "Boo" : "Cheer"}">Flip</button></div>`;
}
function flipTile() {
  if (busy || pending || cover) return;
  tileSides[me] = -(tileSides[me] ?? state.players[me].tile?.d ?? 1);
  render();
  if (speed)
    $(".tileButton .tile").animate(
      [{ transform: "rotateY(-90deg)" }, { transform: "none" }],
      { duration: 245 / speed, easing: "ease-out" },
    );
}
function tileChoices() {
  const side = tileSides[me] ?? state.players[me].tile?.d ?? 1;
  return `<div class=popupTile role="group" aria-label="Spectator tile"><b>Space ${selected} · Earn E£1 when hit</b><div class=tileChoices>${[1, -1].map((d) => `<button class="${side === d ? "primary" : "secondary"}" onclick="tileSides[me]=${d};act('tile',selected,${d})">${tile(me, d)}${d === 1 ? "Cheer +1" : "Boo −1"}<small>${d === 1 ? "On top" : "Underneath"}</small></button>`).join("")}</div><button onclick="choose()">Cancel</button></div>`;
}
function tile(i, d) {
  const k = {
    girl: 1,
    pilot: 4,
    lady: 2,
    mustache: 3,
    flapper: 0,
    sultan: 6,
    woman: 7,
    sneak: 5,
  }[decks[character(i)]];
  return `<span class=tile style="display:block;background-image:url(art/cards/${d === -1 ? "boo" : "cheer"}Deck.jpg);background-position:${((k % 4) * 100) / 3}% ${k >= 4 ? 100 : 0}%"><span>${d ? "#" + (i + 1) + (d > 0 ? " +1" : " −1") : "Tile"}</span></span>`;
}
// Work in the board's 514-unit coordinate system, including passengers.
function markOverlaps() {
  const board = $(".track"),
    size = camelWidth * 5.14;
  const stacks = xy.flatMap(([x, y], j) => {
    const ids = state.board[j + 1];
    if (!ids?.length) return [];
    return [
      {
        x,
        y,
        ids,
        spot: $("#space" + (j + 1)),
        top: y - stackLift(ids.length - 1) * 5.14,
      },
    ];
  });
  // Paint back to front by the base of each stack. Keep the DOM in track
  // order for keyboard navigation and preserve passenger order within a spot.
  stacks.sort((a, b) => a.y - b.y);
  const layers = stacks.map((s) => s.spot);
  const finish = board.querySelector(".spot:not([id])");
  if (finish) layers.push(finish);
  layers.sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top));
  layers.forEach((spot, i) => spot.style.setProperty("--stack-depth", i));
  const pending = new Set(stacks);
  const clusters = [];
  for (const first of pending) {
    pending.delete(first);
    const group = [first];
    for (const a of group)
      for (const b of pending) {
        if (
          Math.abs(a.x - b.x) < size &&
          a.top < b.y + size &&
          b.top < a.y + size
        ) {
          pending.delete(b);
          group.push(b);
        }
      }
    if (group.length < 2) continue;
    group.sort((a, b) => a.x - b.x);
    const gap = size + 5,
      width = (group.length - 1) * gap;
    const start = Math.max(
      23,
      Math.min(
        491 - width,
        group.reduce((sum, s) => sum + s.x, 0) / group.length - width / 2,
      ),
    );
    const cluster = { group };
    clusters.push(cluster);
    const right = first.x > 257;
    let previousBottom = -Infinity;
    for (const s of [...group].sort((a, b) => a.y - b.y)) {
      s.dx = start + group.indexOf(s) * gap - s.x;
      s.spot.style.setProperty("--spread", s.dx / 5.14 + "cqw");
      s.spot.style.setProperty(
        "--spread-time",
        speed ? 320 / speed + "ms" : "0ms",
      );
      s.spot.classList.add("crowdedSpot");
      const height = s.ids.length * 12 + 4;
      const mx = right
        ? Math.min(s.x - 48, start - 32)
        : Math.max(s.x + 48, start + width + 32);
      const my = Math.max(previousBottom + 4, s.y + 20 - height);
      previousBottom = my + height;
      const marker = document.createElement("button");
      marker.className = "paintedStack";
      marker.setAttribute("aria-pressed", "false");
      marker.style.left = mx / 5.14 + "%";
      marker.style.top = my / 6 + "%";
      marker.setAttribute(
        "aria-label",
        s.spot.getAttribute("aria-label") + " · Separate stacks",
      );
      marker.innerHTML = `<svg aria-hidden="true" viewBox="0 0 16 ${height}">${s.ids.map((c, j) => `<g transform="translate(1.25 ${height - 14.7 - 12 * j}) scale(.105)">${$("#camel" + c + " g").outerHTML}</g>`).join("")}</svg>`;
      board.append(marker);
      s.marker = marker;
      marker.onclick = () => pin(cluster);
      for (const el of [marker, s.spot]) {
        el.addEventListener("focus", () => {
          if (el.matches(":focus-visible")) show(cluster);
        });
        el.addEventListener("blur", () => show(pinned));
      }
    }
  }
  // The frame follows the stack, while the space stays clickable in place.
  for (const s of stacks) {
    const frame = document.createElement("span");
    frame.className = "stackFrame";
    frame.setAttribute("aria-hidden", "true");
    frame.style.borderColor = palette[s.ids.at(-1)][0];
    frame.style.height =
      camelWidth + stackLift(s.ids.length - 1) + 0.65 + "cqw";
    s.spot.append(frame);
    s.frame = frame;
  }
  let hovered;
  function outline(s) {
    if (hovered === s) return;
    hovered?.spot.classList.remove("outlinedStack");
    hovered = s;
    s?.spot.classList.add("outlinedStack");
  }
  let pinned = null,
    active = null;
  function show(next) {
    if (active === next) return;
    active = next;
    for (const cluster of clusters)
      for (const s of cluster.group) {
        s.spot.classList.toggle("spread", cluster === next);
        s.marker.setAttribute("aria-pressed", String(cluster === pinned));
      }
  }
  function pin(cluster) {
    pinned = pinned === cluster ? null : cluster;
    active = undefined;
    show(pinned);
  }
  board.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || busy) return;
    const base = stacks.find((s) => s.spot.contains(e.target));
    const hit =
      (!active ? base : undefined) ??
      stacks.find((s) => s.marker?.contains(e.target)) ??
      stacks
        .slice()
        .reverse()
        .find((s) => {
          const r = s.frame.getBoundingClientRect();
          return (
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom
          );
        });
    outline(hit ?? base);
    if (pinned || !clusters.length) return;
    const box = board.getBoundingClientRect(),
      x = ((e.clientX - box.left) * 514) / box.width,
      y = ((e.clientY - box.top) * 600) / box.height;
    show(
      clusters.find((cluster) =>
        cluster.group.some((s) => {
          const shift = active === cluster ? s.dx : 0;
          return (
            s.marker.contains(e.target) ||
            (y > s.top - 23 &&
              y < s.y + 23 &&
              x > s.x + Math.min(0, shift) - 23 &&
              x < s.x + Math.max(0, shift) + 23)
          );
        }),
      ),
    );
  });
  board.addEventListener("pointerleave", () => {
    outline(null);
    show(pinned);
  });
  board.addEventListener("pointerdown", (e) => {
    if (pinned && !e.target.closest(".paintedStack")) pin(pinned);
  });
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
  return `<button id=space${x} class="spot ${(mode === "tile" && available) || (mode === "space" && selected === x) ? "target" : ""}" style="${slot(x)}" aria-label="Space ${x}, ${desc}" title="${desc}" onclick="tapSpace(${x})">${stack.map((c, j) => camel(c, j, x)).join("")}${owner >= 0 ? tile(owner, state.players[owner].tile.d) : ""}${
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
    "<h2>The pyramid</h2>Take a pyramid ticket worth E£1 at leg end. A random remaining die moves a camel 1–3 spaces. The grey die moves Black or White in reverse.<p>Remaining · " +
      state.dice.map((c) => (c === 5 ? "Grey" : colors[c])).join(", ") +
      "</p>",
  );
}
function heldTicket([c, v]) {
  const roll = c === 5;
  const idx = roll ? 0 : ticketFace(colors[c], v);
  const code = roll ? "△1" : letters[c] + v;
  const style = roll
    ? ""
    : `background-position:${(idx % 5) * 25}% ${Math.floor(idx / 5) * 50}%`;
  return `<span class="held ${roll ? "rollTicket" : ""}" style="${style}" aria-label="${roll ? "Pyramid" : colors[c]} · E£${v}"><b>${code}</b></span>`;
}
function partnership(i) {
  if (names.length < 6) return "";
  const other = state.players[i].partner;
  const k = [2, 5, 3, 4, 1, 0, 7, 6][character(other ?? i)];
  const label = other === null ? "Available" : "Partner · " + names[other];
  const style = `background-image:url(art/cards/partner${other === null ? "Front" : "Back"}.jpg);background-position:${((k % 4) * 100) / 3}% ${k >= 4 ? 100 : 0}%`;
  return `<span class="held handshake ${other === null ? "available" : "paired"}" style="${style}" aria-label="${label}"><b>${label}</b></span>`;
}
function handPartner() {
  if (names.length < 6) return "";
  const available = state.players[me].partner === null;
  const playable =
    available &&
    can() &&
    !inspect &&
    state.players.some((p, i) => i !== me && p.partner === null);
  return `<button id="partnerCard" class="partnerPlay ${playable ? "playable" : ""} ${mode === "pair" ? "chosen" : ""}" aria-label="${playable ? "Choose a partner" : "Partnership card"}" onclick="${playable ? "choose(mode==='pair'?'':'pair')" : "player(me)"}">${partnership(me)}</button>`;
}
function seatAction(event, i) {
  if (mode === "pair" && i !== me && state.players[i].partner === null)
    return act("pair", i);
  if (
    event.target.closest(".handshake") &&
    can() &&
    me === i &&
    !inspect &&
    state.players[i].partner === null
  )
    return choose("pair");
  player(i);
}
function seat(p, i) {
  const eligible = mode === "pair" && i !== me && p.partner === null;
  const marker =
    i === state.first
      ? '<img class="starter" src="art/tokens/firstplayer.png" alt="First player this leg" title="First player this leg">'
      : "";
  return `<button id=seat${i} class="seat ${state.turn === i && !state.over ? "active" : ""} ${eligible ? "target" : ""}" onclick="seatAction(event,${i})"><span class=identity>${portrait(i)}${marker}</span><span class=grow>${p.name}${i === me && !local ? " · You" : ""}<small>${!local && !online.includes(i) ? "Offline · " : ""}${p.partner !== null ? "↔ " + names[p.partner] : ""}</small><span class=stubs>${eligible || p.partner !== null ? partnership(i) : ""}${p.tickets.map(heldTicket).join("")}</span></span><span class=money><img alt="E£" src="art/tokens/1pound.jpg"><b>${p.cash}</b></span></button>`;
}
function player(i) {
  const p = state.players[i];
  modal(
    `<h2>${p.name} · E£${p.cash}</h2>${names.length >= 6 ? `<p>${p.partner !== null ? "Partner · " + names[p.partner] : can() && i === me ? "<button onclick=\"popup.close();choose('pair')\">Choose a partner</button>" : "Partnership available"}</p>` : ""}${p.tickets.map(([c, v]) => `<p>${c === 5 ? "Pyramid" : colors[c]} ticket · ${v}</p>`).join("") || "No tickets yet."}<p>${p.tile ? "Spectator at " + p.tile.x : "Spectator in hand"}</p>Finish cards played · ${state.bets.flat().filter(([j]) => j === i).length}`,
  );
}
// Older rooms may still have the previous currency suffix.
function logText(line) {
  return line?.replace(/([+-]?)([0-9]+) EP$/, "$1E£$2");
}
function render() {
  hidePreview();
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
            ? "Where will " + colors[selected] + " finish?"
            : mode === "pair"
              ? "Choose a partner"
              : mode === "ping"
                ? "Point to a space"
                : can()
                  ? "Your turn"
                  : !local
                    ? "Playing"
                    : "Thinking…";
  const remaining = Math.max(0, s.dice.length - 1);
  const tip =
    mode || inspect || s.over
      ? ""
      : practice
        ? lesson()
        : can() && !s.last
          ? "Roll the pyramid or take a ticket."
          : "";
  document.title = (can() ? "Your turn · " : "") + "Camel Up";
  app.innerHTML = `<div class="layout ${names.length >= 6 ? "crowded" : ""}"><section class=surface>
 <div class="bar ${can() ? "ready" : ""}" aria-live=polite>
 <b>${s.over ? "Finish" : names[s.turn]}</b><span>${prompt}</span>
 ${mode || inspect ? '<button class=secondary onclick="inspect=false;choose()">Cancel</button>' : `<span class=legCount>Leg ${s.leg}${s.over ? "" : " · " + remaining + " roll" + (remaining === 1 ? "" : "s") + " left"}</span>`}
 </div>
 <div class=track>${pile(0)}${racers.map(ticket).join("")}${pile(1)}<span class=arrow style="left:35%;top:52%">⚑ →</span>${
   s.over
     ? Object.entries(s.board)
         .filter(([x, a]) => (x < 1 || x > 16) && a.length)
         .map(
           ([, a]) =>
             `<button class=spot style="left:36%;top:52%" onclick="positions()">${a.map((c, j) => camel(c, j, 1)).join("")}<span class=num>Finish</span></button>`,
         )
         .join("")
     : ""
 }${xy.map((_, j) => space(j + 1)).join("")}
 <button id=pyramid class="pyramid ${can() && !mode ? "playable" : ""}" aria-label="Roll pyramid for an E£1 ticket" onclick="roll()">${pyramid}<span class=mini>${can() && !mode ? "Roll · +1" : "Pyramid"}</span></button>
 <button class=rolls aria-label="Pyramid tickets" onclick="roll()" data-hint="Roll the pyramid · ${Math.max(0, state.dice.length - 1)} tickets left"></button>
 ${(s.rolled || []).map(parkedDie).join("")}
 <button class=order onclick="positions()" aria-label="Race order ${r.map((c) => colors[c]).join(", ")}">⚑ ${r.map((c) => chip(c)).join("")}</button>
 ${mode === "space" ? tileChoices() : ""}</div>
 <div class=hand>${racers.map(card).join("")}${handPartner()}${handTile(p)}</div>
 <div class=handTools><button onclick="choose('inspect')">Inspect</button><span class=ownCash>${local && !bots && !practice ? "" : "You · "}E£${p.cash}</span></div>
 ${tip ? `<div class="caption guide">${tip}</div>` : ""}
 ${cover ? `<div class=private><h2>Pass to ${names[me]}</h2><button class=primary onclick="cover=false;render()">Show my hand</button></div>` : ""}
 </section><aside class=rack><div class=row><b class=grow>${s.over ? "Final scores" : "At the table"}</b><button onclick="positions()">Race order</button></div>
 ${(s.order ?? s.players.map((_, i) => i)).map((i) => seat(s.players[i], i)).join("")}
 ${s.receipts?.length || s.over || !local ? `<div class=toolbar>${s.receipts?.length ? '<button onclick="state.over?celebrate(false):receipt(0)">Scores</button>' : ""}${s.over ? rematch() : ""}${!local ? `<button onclick="choose('ping')">Ping</button>` : ""}</div>` : ""}
 ${!local && !muted ? `<div class=toolbar>${emojis.map((v, i) => `<button onclick="sendSignal(${i})">${v}</button>`).join("")}</div>` : ""}
 <div class=history aria-label="Race history">${s.log.map((l) => `<div>${logText(l)}</div>`).join("")}</div></aside></div>`;
  markOverlaps();
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
function lesson() {
  if (state.over)
    return "Practice complete. Start a fresh table from the title.";
  if (state.turn === 1) return "Nora will roll. Watch who rides along.";
  const p = state.players[0];
  return !p.tickets.length
    ? "Take a colored ticket. The number pays if that camel leads this leg."
    : !p.tile
      ? "Tap a vacant track space, then choose Cheer or Boo."
      : !state.bets.flat().some(([i]) => !i)
        ? "Choose a finish card, then First or Last."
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
async function payLeg(a) {
  const track = $(".track"),
    bank = track.querySelector(".rolls");
  const rate = speed || 1;
  const balances = a.rows.map((r) => r.open + r.tile);
  const seats = a.rows.map((_, i) => $("#seat" + i));
  const counters = seats.map((s) => s.querySelector(".money b"));
  counters.forEach((b, i) => (b.textContent = balances[i]));
  // A room started on a previous Worker may only have net amounts.
  const stages = a.stages?.filter(({ kind }) => a.order.indexOf(kind) < 2) ?? [
    {
      kind: "total",
      payments: a.rows
        .map((r, i) => [i, r.total - balances[i]])
        .filter(([, v]) => v),
    },
  ];
  // The receipt already caps losses at zero. Combine them for display only.
  if (a.stages) {
    const losses = new Map();
    for (const { kind, payments } of a.stages) {
      if (a.order.indexOf(kind) < 2) continue;
      for (const [i, v] of payments) losses.set(i, (losses.get(i) ?? 0) + v);
    }
    stages.push({ kind: "losses", payments: [...losses] });
  }
  const banner = document.createElement("div");
  banner.className = "boardBanner legBanner";
  banner.innerHTML = `<strong>Leg ${a.leg} is over</strong><span>1st · ${colors[a.order[0]]}</span><span>2nd · ${colors[a.order[1]]}</span><div role="status">Counting the tickets…</div><button>Skip count</button>`;
  track.append(banner);
  const status = banner.querySelector("div");
  const shade = document.createElement("div");
  shade.className = "payoutShade";
  document.body.append(shade);
  document.body.classList.add("paying");
  let skipped = false,
    resolveSkip;
  const stopped = new Promise((resolve) => (resolveSkip = resolve));
  const skip = () => {
    skipped = true;
    resolveSkip();
  };
  const onHide = () => {
    if (document.hidden) skip();
  };
  document.addEventListener("visibilitychange", onHide);
  banner.querySelector("button").onclick = skip;
  const wait = (ms) =>
    Promise.race([stopped, new Promise((done) => setTimeout(done, ms / rate))]);
  const money = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + "E£" + Math.abs(v);
  async function transfer(i, delta, title) {
    const seat = seats[i],
      pile = seat.querySelector(".money");
    seat.classList.add("collecting");
    const tag = document.createElement("span");
    tag.className = "delta" + (delta < 0 ? " loss" : "");
    tag.textContent = money(delta);
    pile.prepend(tag);
    if (title)
      status.textContent =
        title +
        " · " +
        names[i] +
        " " +
        (delta ? money(delta) : "has no coins left");
    try {
      if (!speed || !delta) {
        balances[i] += delta;
        counters[i].textContent = balances[i];
        await wait(1050);
        return;
      }
      const amount = Math.abs(delta);
      const coins = [
        ...Array(Math.floor(amount / 5)).fill(5),
        ...Array(amount % 5).fill(1),
      ];
      const endpoints = [rect(bank), rect(pile.querySelector("img"))];
      const [[x, y], [dx, dy]] = delta > 0 ? endpoints : endpoints.reverse();
      await Promise.all(
        coins.map(async (v, j) => {
          await wait(130 + j * 155);
          if (skipped) return;
          const coin = document.createElement("img");
          coin.src = "art/tokens/" + v + "pound.jpg";
          coin.alt = "";
          coin.className = "bankCoin";
          coin.style.left = x - 13.5 + "px";
          coin.style.top = y - 13.5 + "px";
          document.body.append(coin);
          try {
            const frames = Array.from({ length: 18 }, (_, k) => {
              const t = k / 17;
              return {
                transform: `translate(${(dx - x) * t}px,${(dy - y) * t - Math.sin(Math.PI * t) * 42}px) rotate(${t * 360}deg)`,
              };
            });
            await Promise.race([
              stopped,
              coin.animate(frames, {
                duration: 670 / rate,
                easing: "ease-in-out",
              }).finished,
            ]);
            if (skipped) return;
            balances[i] += Math.sign(delta) * v;
            counters[i].textContent = balances[i];
            counters[i].animate(
              [{ transform: "scale(1.4)" }, { transform: "none" }],
              { duration: 260 / rate },
            );
            if (!j && title) chime(delta > 0 ? 780 : 290);
          } finally {
            coin.remove();
          }
        }),
      );
      if (!skipped) await wait(460);
    } finally {
      tag.remove();
      seat.classList.remove("collecting");
    }
  }
  const clearSpotlights = () =>
    track.querySelectorAll(".scoringCamel").forEach((el) => el.remove());
  try {
    await wait(1250);
    for (const { kind, payments } of stages) {
      if (skipped) break;
      const rank = a.order.indexOf(kind);
      const losses = kind === "losses";
      const title =
        rank < 0
          ? {
              rolls: "Pyramid tickets",
              bonus: "Partnerships",
              total: "Leg total",
              losses: "Losing bets",
            }[kind]
          : ["1st", "2nd", "3rd", "4th", "5th"][rank] + " · " + colors[kind];
      status.textContent = title + (payments.length ? "" : " · No bets");
      const camels = losses ? a.order.slice(2) : rank >= 0 ? [kind] : [];
      const pieces = camels.map((c) => $("#camel" + c));
      pieces.sort(
        (a, b) =>
          parseFloat(a.parentElement.style.top) -
            parseFloat(b.parentElement.style.top) ||
          b.getBoundingClientRect().top - a.getBoundingClientRect().top,
      );
      for (const original of pieces) {
        const bounds = original.getBoundingClientRect(),
          area = track.getBoundingClientRect();
        const spotlight = original.cloneNode(true);
        spotlight.removeAttribute("id");
        spotlight.classList.add("scoringCamel");
        Object.assign(spotlight.style, {
          left: bounds.left - area.left + "px",
          top: bounds.top - area.top + "px",
          bottom: "auto",
          width: bounds.width + "px",
          height: bounds.height + "px",
        });
        track.append(spotlight);
        if (speed)
          spotlight.animate(
            [
              { opacity: 1 },
              { opacity: 0.28, transform: "scale(1.12)" },
              { opacity: 1 },
            ],
            { duration: 520 / rate, iterations: 2 },
          );
      }
      await wait(camels.length ? 1140 : 580);
      if (losses && !skipped) {
        const total = payments.reduce((sum, [, v]) => sum - v, 0);
        if (total) {
          status.textContent = "Losing bets · E£" + total + " back to the bank";
          const rack = $(".rack").getBoundingClientRect();
          const hidden = payments.filter(([i, v]) => {
            const box = seats[i].getBoundingClientRect();
            return (
              v &&
              (box.top < Math.max(0, rack.top) ||
                box.bottom > Math.min(innerHeight, rack.bottom))
            );
          });
          if (hidden.length)
            status.textContent = hidden
              .map(([i, v]) => names[i] + " " + money(v))
              .join(" · ");
          if (speed) chime(290);
        }
        await Promise.all(payments.map(([i, v]) => transfer(i, v)));
      } else
        for (const [i, delta] of payments) {
          if (skipped) break;
          await transfer(i, delta, title);
        }
      clearSpotlights();
    }
    if (!skipped) {
      status.textContent = state.over
        ? "Final bets"
        : "Leg " + state.leg + " · " + names[state.turn] + " starts";
      await wait(900);
    }
  } finally {
    document.removeEventListener("visibilitychange", onHide);
    clearSpotlights();
    banner.remove();
    shade.remove();
    document.body.classList.remove("paying");
    counters.forEach((b, i) => (b.textContent = a.rows[i].total));
  }
}
async function revealFinish(a) {
  if (!a.reveals.length) return;
  const stage = document.createElement("dialog");
  stage.className = "showdown";
  stage.setAttribute("aria-label", "Final bets");
  stage.innerHTML =
    '<div class=roundTitle></div><h2></h2><div class=turnCard><div class=flipFace></div><div class=flipBack></div></div><section aria-live="polite"></section><button>Skip to scores</button>';
  document.body.append(stage);
  const card = stage.querySelector(".turnCard"),
    result = stage.querySelector("section");
  const cash = a.rows.map((r) => r.total);
  let stop;
  const skipped = new Promise((resolve) => (stop = resolve));
  stage.querySelector("button").onclick = () => stage.close();
  stage.onclose = () => stop(true);
  const rate = speed || 1;
  const wait = (ms) =>
    Promise.race([skipped, new Promise((done) => setTimeout(done, ms / rate))]);
  try {
    stage.showModal();
    for (const k of [1, 0]) {
      const deck = a.reveals.filter((b) => b.k === k);
      const pile = $("#pile" + k);
      for (const [j, b] of deck.entries()) {
        if (document.hidden || !stage.open) return;
        const { i, c, v } = b;
        const idx = [4, 2, 0, 3, 1][c],
          art = decks[character(i)];
        stage.querySelector(".roundTitle").textContent =
          (k ? "Last" : "First") + " place · " + (j + 1) + " of " + deck.length;
        stage.querySelector("h2").textContent =
          colors[a.order[k ? 4 : 0]] +
          (k ? " finished last" : " finished first");
        result.replaceChildren();
        card.querySelector(".flipBack").style.backgroundImage =
          "url(art/cards/" + art + "B.jpg)";
        const face = card.querySelector(".flipFace");
        face.style.backgroundImage = "url(art/cards/" + art + "Deck.jpg)";
        face.style.backgroundPosition =
          (idx % 3) * 50 + "% " + Math.floor(idx / 3) * 100 + "%";
        const left = deck.length - j - 1;
        pile.classList.toggle("dealt", left > 0);
        pile.style.setProperty("--depth", Math.min(left, 5) + "px");
        card.style.transform = "rotateY(180deg)";
        if (speed) {
          const [x, y] = rect(pile),
            [cx, cy] = rect(card);
          const scale = pile.offsetWidth / card.offsetWidth;
          const flip = card.animate(
            [
              {
                transform: `translate(${x - cx}px,${y - cy}px) scale(${scale}) rotateZ(${k ? 9 : -10}deg) rotateY(180deg)`,
              },
              {
                transform: "translateY(-3%) scale(1.04) rotateY(180deg)",
                offset: 0.48,
              },
              { transform: "rotateY(0deg)" },
            ],
            { duration: (j ? 740 : 1050) / rate, easing: "ease-in-out" },
          );
          if (await Promise.race([skipped, flip.finished.then(() => false)]))
            return;
        } else if (await wait(350)) return;
        card.style.transform = "none";
        const before = cash[i];
        cash[i] = Math.max(0, before + v);
        const gain = cash[i] - before;
        $("#seat" + i + " .money b").textContent = cash[i];
        result.innerHTML = `<div>${names[i]} picked ${colors[c]}</div><strong class="${v > 0 ? "hit" : "miss"}">${gain > 0 ? "+" : gain < 0 ? "−" : ""}E£${Math.abs(gain)}</strong><div>E£${before} → E£${cash[i]}${gain === 0 ? " · No coins to lose" : ""}</div>`;
        chime(v > 0 ? 880 : 225);
        if (speed)
          result.animate(
            [
              { opacity: 0, transform: "scale(.8)" },
              { opacity: 1, transform: "scale(1.08)" },
              { transform: "none" },
            ],
            { duration: 340 / rate },
          );
        if (await wait(1450)) return;
      }
    }
  } finally {
    stage.remove();
  }
}
function finishCamel(c, first) {
  const art = $("#camel" + c + " g").cloneNode(true);
  art.setAttribute("transform", first ? "translate(128 0) scale(-1 1)" : "");
  return `<div class=finishCamel><svg viewBox="0 0 128 128" aria-hidden="true">${art.outerHTML}</svg><span>${first ? "First" : "Last"} · ${colors[c]}</span></div>`;
}
function celebrate(replay = true) {
  const race = state.receipts[0].order;
  const order = state.players
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => b.cash - a.cash);
  const champs = order.filter((p) => p.cash === order[0].cash);
  const rows = order
    .slice(champs.length)
    .map((p) => {
      const rank = 1 + order.findIndex((q) => q.cash === p.cash);
      return `<div class=finishRow><b>${rank}</b>${portrait(p.i)}<span>${p.name}</span><strong>E£${p.cash}</strong></div>`;
    })
    .join("");
  modal(`<section class=ceremony>
 <div class=laurels>
 <div class=trophyRow>${finishCamel(race[0], true)}
 <svg class=trophy viewBox="-5 -12 210 92" aria-hidden="true">
 <defs><linearGradient id="gold"><stop stop-color="#d88321"/><stop offset=".36" stop-color="#fff4a6"/><stop offset=".8" stop-color="#ffc74d"/><stop offset="1" stop-color="#d88223"/></linearGradient></defs>
 <path fill="none" stroke="#ffd465" stroke-width="5" d="M80 19H64Q64 43 90 43M120 19H136Q136 43 110 43"/>
 <path fill="url(#gold)" d="M76 9H124Q124 44 104 51V60L117 66V71H83V66L96 60V51Q76 44 76 9"/>
 <path fill="#a95a19" d="M100 17L103 25L112 26L105 32L107 40L100 35L93 40L95 32L88 26L97 25Z"/>
 <g fill="#ffdb82">${[1, -1].map((d) => `<g transform="translate(100 0) scale(${d} 1)">${Array.from({ length: 7 }, (_, i) => `<path transform="rotate(${i * 10 - 75} 0 -12)" d="M21 73Q14 69 15 61Q23 66 21 73M21 73Q30 72 32 64Q24 66 21 73"/>`).join("")}</g>`).join("")}</g>
 </svg>
 ${finishCamel(race.at(-1), false)}</div>
 <div class=victoryTitle>${champs.length > 1 ? "Shared victory" : "Race champion"}</div>
 <div class=champions>${champs.map((p) => `<div>${portrait(p.i)}<strong>${p.name}</strong></div>`).join("")}</div>
 <div class=jackpot>E£${champs[0].cash}${champs.length > 1 ? " each" : ""}</div>
 </div>
 <div class=podium><h3>Final standings</h3>${rows || "Everyone tied for first place."}</div>
 <footer><button onclick="receipt(0)">Score breakdown</button>${rematch()}</footer></section>`);
  const scene = dlg.querySelector(".ceremony");
  if (!replay || document.hidden) return;
  if (speed) {
    const hero = scene.querySelector(".laurels");
    hero
      .querySelector(".trophy")
      .animate(
        [
          { transform: "translateY(20px) scale(.3)", opacity: 0 },
          { transform: "scale(1.12)" },
          { transform: "none" },
        ],
        { duration: 730 / speed },
      );
    scene.querySelectorAll(".champions,.jackpot,.finishRow").forEach((el, i) =>
      el.animate(
        [
          { opacity: 0, transform: "translateY(15px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 420 / speed,
          delay: (340 + i * 95) / speed,
          fill: "backwards",
        },
      ),
    );
    for (let i = 0; i < 58; i++) {
      const bit = document.createElement("i");
      bit.style.cssText =
        "left:" +
        Math.random() * 100 +
        "%;background:" +
        ["#ffbe42", "#fff4ca", "#e77952", "#56e1ce"][i % 4];
      hero.append(bit);
      const x = (Math.random() - 0.5) * 130;
      bit
        .animate(
          [
            { transform: "translateY(-20px)" },
            {
              transform: `translate(${x}px,${hero.offsetHeight + 35}px) rotate(${i * 74}deg) rotateY(680deg)`,
            },
          ],
          {
            duration: (1650 + Math.random() * 1400) / speed,
            delay: (Math.random() * 970) / speed,
            easing: "ease-in",
          },
        )
        .finished.then(() => bit.remove());
    }
  }
  if (sound)
    [392, 523, 659, 784, 1046, 784, 1046].forEach((hz, i) =>
      setTimeout(() => {
        if (scene.isConnected && dlg.open && !document.hidden) chime(hz);
      }, [0, 145, 290, 440, 660, 915, 1060][i]),
    );
}
function receipt(j) {
  const a = state.receipts[j],
    end = state.over && j === 0;
  const sorted = state.players
    .map((p, i) => ({ ...p, i }))
    .sort((p, q) => q.cash - p.cash);
  const winner = sorted
    .filter((p) => p.cash === sorted[0].cash)
    .map((p) => p.name)
    .join(" & ");
  const signed = (n) =>
    n === 0 ? "—" : (n > 0 ? "+" : "−") + "E£" + Math.abs(n);
  const leg = `<div class=scoreScroll><table><thead><tr><th>Seat</th><th>Start</th><th>Tile</th><th>Bets</th><th>Roll</th><th>Pair</th><th>Total</th></tr></thead><tbody>
 ${a.rows.map((r, i) => `<tr><td>${names[i]}</td>${[r.open, r.tile, r.tickets, r.rolls, r.bonus, r.total].map((n) => `<td>${n}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
 <small>All amounts in E£. Leg totals stop at zero.</small>`;
  let running = a.rows.map((r) => r.total);
  const cards = a.reveals
    .map(({ i, c, k, v }) => {
      const before = running[i];
      running[i] = Math.max(0, before + v);
      return `<p>${names[i]} · ${colors[c]} ${k ? "last" : "first"} · ${before === running[i] ? "E£0" : signed(running[i] - before)}</p>`;
    })
    .join("");
  modal(`<section class=ledger>
 ${
   end
     ? `<header><h2>${winner}</h2><b>E£${sorted[0].cash} · ${sorted[1].cash === sorted[0].cash ? "Shared victory" : "Race champion"}</b></header>
 <h3>Final standings</h3>
 <table><thead><tr><th>Player</th><th>After leg ${a.leg}</th><th>Final bets</th><th>Final</th></tr></thead>
 <tbody>${sorted.map((p) => `<tr><td>${p.name}</td><td>E£${a.rows[p.i].total}</td><td>${signed(p.cash - a.rows[p.i].total)}</td><td><b>E£${p.cash}</b></td></tr>`).join("")}</tbody></table>
 <p>First · ${colors[a.order[0]]} &nbsp; Last · ${colors[a.order[4]]}</p>
 ${state.last?.flight ? `<p>${colors[state.last.flight.group[0]]} crossed the finish line${state.last.flight.to < 1 ? " in reverse" : ""}.</p>` : ""}
 <details><summary>Final bets (${a.reveals.length})</summary>${cards || "No final bets."}</details>
 <details><summary>Leg ${a.leg} tickets</summary>${leg}</details>`
     : `<h2>Leg ${a.leg}</h2><p>1st · ${colors[a.order[0]]} &nbsp; 2nd · ${colors[a.order[1]]}</p>${leg}`
 }
 <footer>${state.receipts.length > j + 1 ? `<button onclick="receipt(${j + 1})">Previous leg</button>` : ""}${j ? `<button onclick="receipt(${j - 1})">Next leg</button>` : ""}
 ${end ? `<button onclick="celebrate(false)">Podium</button>${rematch()}<button onclick="location.href=location.pathname">Exit</button>` : '<button onclick="popup.close()">Back to table</button>'}</footer></section>`);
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
const dieSpots = [
  [74, 56.1],
  [74, 62.5],
  [73.5, 67.6],
  [70.8, 73.2],
  [65, 76.5],
];
function dieStyle(face) {
  return face >= 5 ? "background:#908881;color:" + paint[face] : tint(face);
}
function parkedDie({ face, n }, j) {
  const [x, y] = dieSpots[j];
  return `<span class="die shown" aria-label="${colors[face]} rolled ${n}" style="left:${x}%;top:${y}%;${dieStyle(face)}"><span>${n}</span></span>`;
}
async function dispense(f, opening) {
  const board = $(".track"),
    pyr = $("#pyramid"),
    door = pyr.querySelector(".door");
  const face = f.group[0],
    rate = speed * (opening ? 1.65 : 1);
  const [tx, ty] = dieSpots[6 - state.dice.length];
  const die = document.createElement("span"),
    shadow = document.createElement("span");
  die.className = "die rolling";
  die.style.cssText = dieStyle(face);
  die.setAttribute("aria-hidden", "true");
  shadow.className = "dieShadow";
  // Offset, board position, rotation and scale for the two bounces.
  const area = board.getBoundingClientRect(),
    [cx, cy] = rect(pyr.querySelector(".outlet"));
  const outletX = (100 * (cx - area.left)) / area.width,
    outletY = (100 * (cy - area.top)) / area.height;
  const motions = [
    [0, outletX, outletY, 0, 0.21],
    [0.22, 51.7, 72.3, 94, 0.69],
    [0.47, 55.4, 81.6, 195, 1],
    [0.65, 57.3, 79.1, 264, 1],
    [0.79, 58.6, 81.6, 322, 1],
    [0.9, 59.1, 81, 349, 1],
    [1, 59.4, 81.6, 360, 1],
  ];
  chime(220);
  await pyr.animate(
    [0, -0.65, 0.16, -0.45, 0].map((d) => ({
      transform: "translateY(" + d + "cqw)",
    })),
    { duration: 210 / rate },
  ).finished;
  door.animate(
    [
      { transform: "translateY(0)" },
      { offset: 0.23, transform: "translateY(-25px)" },
      { offset: 0.72, transform: "translateY(-25px)" },
      { transform: "translateY(0)" },
    ],
    { duration: 440 / rate },
  );
  await new Promise((resolve) => setTimeout(resolve, 88 / rate));
  if (opening?.skip) return die;
  board.append(shadow, die);
  try {
    // Cosmetic faces only. Always finish on the authoritative roll.
    for (let i = 0; i < 4; i++) {
      const glyph = document.createElement("span");
      glyph.textContent = ((f.n + i - 1) % 3) + 1;
      die.append(glyph);
      glyph.animate([{ opacity: 1 }, { opacity: 1 }], {
        delay: (i * 92) / rate,
        duration: 92 / rate,
        fill: i === 3 ? "forwards" : "none",
      });
    }
    shadow.animate(
      motions.map(([offset, x, y]) => ({
        offset,
        left: x + "%",
        top: 82.2 + offset * 2.8 + "%",
        opacity: y < 78 ? 0.12 : 0.45,
      })),
      { duration: 565 / rate, fill: "forwards" },
    );
    await die.animate(
      motions.map(([offset, x, y, r, s]) => ({
        offset,
        left: x + "%",
        top: y + "%",
        transform: "rotate(" + r + "deg) scale(" + s + ")",
      })),
      { duration: 565 / rate },
    ).finished;
    if (opening) return die;
    chime(390);
    const landing = {
      left: tx + "%",
      top: ty + "%",
      transform: "scale(.625)",
    };
    shadow.animate([{ opacity: 0.45 }, { opacity: 0 }], {
      delay: 300 / rate,
      duration: 160 / rate,
      fill: "forwards",
    });
    await die.animate(
      [
        { left: "59.4%", top: "81.6%", transform: "rotate(0deg) scale(1)" },
        landing,
      ],
      {
        delay: 320 / rate,
        duration: 240 / rate,
        easing: "ease-in-out",
        fill: "forwards",
      },
    ).finished;
    return die;
  } finally {
    shadow.remove();
  }
}

async function animateMove(m, next) {
  if (!speed && m.flight?.delta)
    toast(
      (m.flight.delta > 0 ? "Cheer · Forward 1" : "Boo · Back 1") +
        " · " +
        m.flight.via +
        " → " +
        (m.flight.to < 1 || m.flight.to > 16 ? "Finish" : m.flight.to),
    );
  if (!speed || document.hidden || dlg.open) return;
  let seatEl = $("#seat" + m.i);
  if (m.type === "roll" && m.flight) {
    const f = m.flight;
    const dieEl = await dispense(f);
    const motion = hopGroup(f, next);
    if (f.owner >= 0) {
      await motion;
      const coin = $("#seat" + f.owner + " img").cloneNode();
      const [cx, cy] = rect($("#space" + f.via));
      coin.style =
        "position:fixed;width:28px;clip-path:circle(48%);left:" +
        cx +
        "px;top:" +
        cy +
        "px";
      document.body.append(coin);
      fly(coin, $("#seat" + f.owner), true).finally(() => coin.remove());
    } else await motion;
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
  else if (m.type === "pair") {
    // The roster hides available partner cards between turns. Animate from
    // each participant's own seat even for observers without a visible card.
    const partner = $("#seat" + m.c);
    const cards = [seatEl, partner].map((seat, j) => {
      const i = j ? m.c : m.i;
      const existing = seat.querySelector(".handshake");
      if (existing) return existing;
      seat
        .querySelector(".stubs")
        .insertAdjacentHTML("afterbegin", partnership(i));
      return seat.querySelector(".handshake");
    });
    await Promise.all([
      fly(cards[0], cards[1], true),
      fly(cards[1], cards[0], true),
    ]);
  }
}
// Render a fresh, full-size cell of the original sheet, never a scaled screenshot.
const zoom = document.createElement("div");
zoom.id = "cardPreview";
zoom.setAttribute("aria-hidden", "true");
zoom.innerHTML = "<div></div><strong></strong><small></small>";
zoom.hidden = true;
document.body.append(zoom);
let zoomTimer, zoomSource, pressOrigin, skipTap;
function previewTarget(target) {
  if (!state || cover || dlg.open || busy || !(target instanceof Element))
    return null;
  if (target.closest(".popupTile")) return null;
  const item = target.closest(
    ".ticket:not(.empty), .card, .held, .tile, .rolls, .finish.dealt",
  );
  if (item) return item;
  return (
    target
      .closest(".tileButton,.spot,.partnerPlay")
      ?.querySelector(".tile,.handshake") ?? null
  );
}
function hidePreview() {
  clearTimeout(zoomTimer);
  zoomSource = null;
  zoom.hidden = true;
}
function showPreview(el) {
  if (!el.isConnected || busy || cover || dlg.open) return;
  const style = getComputedStyle(el);
  if (style.backgroundImage === "none") return;
  const image = zoom.firstElementChild;
  const tile = el.matches(".tile"),
    roll = el.matches(".rolls,.rollTicket");
  const ratio = tile ? 1 : roll ? 1052 / 802 : 0.655;
  const availableWidth = Math.min(
    340,
    innerWidth * 0.77,
    (innerHeight - 108) * ratio,
  );
  image.style.backgroundImage = style.backgroundImage;
  image.style.backgroundPosition = style.backgroundPosition;
  image.style.backgroundSize = el.matches(".finish,.rolls,.rollTicket")
    ? "100% 100%"
    : style.backgroundSize;
  image.style.aspectRatio = String(ratio);
  zoom.style.width = availableWidth + "px";
  const label =
    el.getAttribute("aria-label") ||
    el.closest("[aria-label]")?.getAttribute("aria-label") ||
    "";
  zoom.querySelector("strong").textContent = el.matches(".handshake")
    ? "Partnership · " + label
    : label;
  zoom.querySelector("small").textContent =
    el.dataset.hint ||
    (el.matches(".held:not(.handshake)")
      ? el.textContent.trim()
      : tile
        ? "Spectator tile"
        : "");
  if (pressOrigin) skipTap = true;
  zoom.hidden = false;
  const b = el.getBoundingClientRect(),
    w = zoom.offsetWidth,
    h = zoom.offsetHeight;
  // Dock board previews beside the track whenever a side column can fit them.
  const table = $(".track").getBoundingClientRect();
  const gutter = Math.max(table.left, innerWidth - table.right);
  if (el.closest(".track") && gutter >= 235) {
    zoom.style.width = Math.min(availableWidth, gutter - 24) + "px";
    zoom.style.left =
      (table.left >= gutter
        ? table.left - zoom.offsetWidth - 12
        : table.right + 12) + "px";
    zoom.style.top = Math.max(6, (innerHeight - zoom.offsetHeight) / 2) + "px";
    return;
  }
  const right = innerWidth - b.right,
    left = b.left;
  let x = right >= left ? b.right + 16 : left - w - 16;
  let y = (b.top + b.bottom - h) / 2;
  if (Math.max(right, left) < w + 20) {
    x = (innerWidth - w) / 2;
    y = b.top > innerHeight - b.bottom ? b.top - h - 14 : b.bottom + 14;
  }
  zoom.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + "px";
  zoom.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + "px";
}
function schedulePreview(el, delay) {
  hidePreview();
  if (!el) return;
  zoomSource = el;
  zoomTimer = setTimeout(() => showPreview(el), delay);
}
app.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "touch" && !e.buttons) {
    const el = previewTarget(e.target);
    if (el !== zoomSource) schedulePreview(el, 260);
  }
});
app.addEventListener("pointerout", (e) => {
  if (
    e.pointerType !== "touch" &&
    zoomSource &&
    previewTarget(e.relatedTarget) !== zoomSource
  )
    hidePreview();
});
app.addEventListener("focusin", (e) => {
  if (e.target.matches(":focus-visible"))
    schedulePreview(previewTarget(e.target), 350);
});
app.addEventListener("focusout", hidePreview);
document.addEventListener(
  "pointerdown",
  (e) => {
    hidePreview();
    skipTap = false;
    const el = previewTarget(e.target);
    if (e.pointerType === "touch" && el) {
      pressOrigin = [e.clientX, e.clientY];
      schedulePreview(el, 420);
    }
  },
  true,
);
document.addEventListener("pointermove", (e) => {
  if (
    pressOrigin &&
    Math.hypot(e.clientX - pressOrigin[0], e.clientY - pressOrigin[1]) > 12
  )
    hidePreview();
});
function endPress() {
  if (pressOrigin) {
    pressOrigin = null;
    hidePreview();
  }
}
document.addEventListener("pointerup", endPress, true);
document.addEventListener("pointercancel", endPress, true);
app.addEventListener(
  "click",
  (e) => {
    if (skipTap && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    skipTap = false;
    hidePreview();
  },
  true,
);
app.addEventListener("contextmenu", (e) => {
  if (pressOrigin && zoomSource) e.preventDefault();
});
window.addEventListener("scroll", hidePreview, true);
window.addEventListener("resize", hidePreview);
window.addEventListener("blur", hidePreview);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hidePreview();
  if (e.key === "Escape" && !dlg.open && state) choose();
});
if (key) resume();
else landing();
