/* Interview Prep — study app.
   Content: content/*.json (listed in content/manifest.json). Diagrams: visuals.js. Progress: progress.json via server.py. Reviews: feedback.json. */
"use strict";

const PASS = 0.8;                 // quiz score that unlocks the next module
const LS_KEY = "prep-progress";
const LIVES = 3;                  // per mission
const LEVELS = [[0, "Intern"], [150, "IT Assistant"], [400, "IT Officer"], [800, "Senior IT Officer"], [1400, "IT Manager"], [2200, "Senior Manager (IT)"]];
const XP = { read: 10, cardKnew: 5, cardMiss: 1, quizRight: 20, comboStep: 5, explain: 30, stepFirstTry: 25, missionBase: 50, missionStar: 20 };
const ICON = {
  sound: `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6 6 0 0 1 0 9" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  mute: `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor"/><path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" stroke-width="1.3"/></svg>`,
  arrow: `<svg viewBox="0 0 16 16" width="13" height="13"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  play: `<svg viewBox="0 0 16 16" width="13" height="13"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`,
};

const $app = document.getElementById("app");
let manifest = null, feedback = {}, progress = null, cleanupViz = () => {};
const modules = {};

/* ---------- helpers ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const now = () => new Date().toISOString();
const today = () => new Date().toLocaleDateString("en-CA");
const pad = n => String(n).padStart(2, "0");
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pips = (n, max = 3, cls = "") => `<span class="pips ${cls}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
const KEYS = "ABCDEFGH";

function mp(id) {
  progress.modules ??= {};
  const r = (progress.modules[id] ??= {});
  r.chunksRead ??= []; r.cards ??= {}; r.quiz ??= { attempts: [], best: 0 }; r.explain ??= {}; r.missions ??= {}; r.override ??= false;
  return r;
}

/* ---------- sound (subtle) ---------- */
let actx = null;
function beep(notes) {
  if (progress?.game?.muted) return;
  try {
    actx ??= new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    for (const [f, d] of notes) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d); t += d * 0.8;
    }
  } catch { /* optional */ }
}
const sfx = { good: () => beep([[880, .08], [1320, .12]]), bad: () => beep([[300, .14], [240, .18]]), flip: () => beep([[620, .04]]),
  win: () => beep([[660, .09], [880, .09], [1320, .2]]) };

function confetti() {
  const c = document.getElementById("confetti"), x = c.getContext("2d");
  c.width = innerWidth; c.height = innerHeight;
  const cols = ["#151515", "#ff4f1a", "#d8d5cf"];
  const ps = Array.from({ length: 110 }, () => ({ x: innerWidth / 2, y: innerHeight * .35, vx: (Math.random() - .5) * 15, vy: Math.random() * -13 - 3,
    s: 3 + Math.random() * 5, c: cols[Math.floor(Math.random() * 3)], r: Math.random() * 6 }));
  let f = 0;
  (function tick() {
    x.clearRect(0, 0, c.width, c.height);
    for (const p of ps) { p.vy += .42; p.x += p.vx; p.y += p.vy; p.r += .15; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .5); x.restore(); }
    if (++f < 120) requestAnimationFrame(tick); else x.clearRect(0, 0, c.width, c.height);
  })();
}

/* ---------- XP / levels / streak ---------- */
function levelOf(xp) { let i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1][0]) i++; return i; }
function streak() {
  const days = new Set(progress.game.days); let n = 0;
  const d = new Date(); if (!days.has(today())) d.setDate(d.getDate() - 1);
  while (days.has(d.toLocaleDateString("en-CA"))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function toast(html) {
  const t = document.createElement("div"); t.className = "toast"; t.innerHTML = html;
  document.getElementById("toasts").appendChild(t); setTimeout(() => t.remove(), 1900);
}
function award(xp, label) {
  const g = progress.game, before = levelOf(g.xp);
  g.xp += xp;
  if (!g.days.includes(today())) g.days.push(today());
  toast(`<b>+${xp}</b> XP${label ? " · " + esc(label) : ""}`);
  const after = levelOf(g.xp);
  if (after > before) setTimeout(() => levelUp(after), 450);
  hud(); save();
}
function levelUp(i) {
  sfx.win(); confetti();
  const o = document.createElement("div"); o.className = "overlay";
  o.innerHTML = `<div class="levelup"><div class="label">Level ${i + 1} of ${LEVELS.length}</div><div class="big-num">${pad(i + 1)}</div>
    <h2>${esc(LEVELS[i][1])}</h2><p class="muted">${i === LEVELS.length - 1 ? "The title you're interviewing for." : "Next: " + esc(LEVELS[i + 1][1])}</p>
    <button class="btn">Continue</button></div>`;
  o.querySelector("button").onclick = () => o.remove();
  document.body.appendChild(o);
}
function hud() {
  const g = progress.game, i = levelOf(g.xp), [floor, name] = LEVELS[i], ceil = LEVELS[i + 1]?.[0];
  document.getElementById("lvlname").textContent = name;
  document.getElementById("xpfill").style.width = (ceil ? pct(g.xp - floor, ceil - floor) : 100) + "%";
  document.getElementById("xptext").textContent = `${g.xp} XP`;
  const s = streak(); document.getElementById("streak").textContent = s ? `${s}-day streak` : "";
  document.getElementById("mute").innerHTML = g.muted ? ICON.mute : ICON.sound;
}

/* ---------- saving ---------- */
let saveTimer = null;
const setSave = t => (document.getElementById("save").textContent = t);
const PREVIEW = new URLSearchParams(location.search).has("vt"); // screenshot mode: never writes progress
// progress.json + /api/* exist only when running locally via server.py; a hosted copy keeps progress in this browser only
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
function save() {
  if (PREVIEW) return;
  progress.updated = now();
  localStorage.setItem(LS_KEY, JSON.stringify(progress));
  clearTimeout(saveTimer);
  if (!LOCAL) { setSave("Saved in this browser"); return; }
  saveTimer = setTimeout(async () => {
    try {
      const r = await fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(progress) });
      setSave(r.ok ? "Saved" : (r.status === 404 || r.status === 405) ? "Saved on device" : "Save failed — kept in browser");
    } catch { setSave("Saved on device"); }
  }, 600);
}
function log(type, detail) { (progress.log ??= []).push({ t: now(), type, ...detail }); }

/* ---------- loading ---------- */
async function getJSON(url, fallback) {
  try { const r = await fetch(url); if (!r.ok) throw 0; return await r.json(); } catch { return fallback; }
}
async function boot() {
  if (new URLSearchParams(location.search).has("vt")) document.body.classList.add("static");
  manifest = await getJSON("content/manifest.json", null);
  if (!manifest) { $app.innerHTML = `<div class="card">Couldn't load the content. Start the app by double-clicking <code>start.bat</code>, then open <b>http://127.0.0.1:8765</b>.</div>`; return; }
  const [apiProg, fb] = LOCAL ? await Promise.all([getJSON("/api/progress", null), getJSON("/api/feedback", {})]) : [null, {}];
  const server = apiProg ?? {};
  feedback = fb || {};
  const local = JSON.parse(localStorage.getItem(LS_KEY) || "null");
  progress = (local && (!server.updated || local.updated > server.updated)) ? local : server;
  progress.version ??= 3; progress.questions ??= [];
  progress.game ??= { xp: 0, days: [], muted: false, bestCombo: 0 };
  for (const m of manifest.modules) modules[m.id] = await getJSON("content/" + m.file, null);
  try { await window.Explainer?.load(); } catch {}
  document.getElementById("mute").onclick = () => { progress.game.muted = !progress.game.muted; hud(); save(); };
  countdown(); setInterval(countdown, 60000); hud();
  window.addEventListener("hashchange", route);
  route();
}
function countdown() {
  const d = manifest.interview; if (!d) return;
  const ms = new Date(d.dateISO) - new Date();
  document.getElementById("countdown").textContent = ms > 0
    ? `INTERVIEW IN ${Math.floor(ms / 864e5)}D ${pad(Math.floor(ms / 36e5) % 24)}H · ROLL 306` : d.label;
}

/* ---------- unlocking & stats ---------- */
function unlocked() { return true; } // the night before: every module open
const trackOf = id => manifest.tracks.find(t => t.id === manifest.modules.find(m => m.id === id)?.track) || manifest.tracks[0];
const trackMods = tid => manifest.modules.filter(m => m.track === tid);
function trackPct(tid) {
  const ms = trackMods(tid); if (!ms.length) return 0;
  return Math.round(ms.reduce((a, m) => { const s = moduleStats(m.id); return a + (s.read + s.cards + s.quiz + s.explain) / 4; }, 0) / ms.length);
}
function moduleStats(id) {
  const m = modules[id], p = mp(id);
  if (!m) return { read: 0, missions: 0, cards: 0, quiz: 0, explain: 0, stars: 0, maxStars: 0 };
  const ms = m.missions || [];
  const stars = ms.reduce((s, x) => s + (p.missions[x.id]?.stars || 0), 0);
  return {
    read: pct(p.chunksRead.length, m.chunks.length), missions: pct(stars, ms.length * 3),
    cards: pct(m.flashcards.filter(c => (p.cards[c.id]?.box || 0) >= 3).length, m.flashcards.length),
    quiz: p.quiz.best, explain: pct(m.explain.filter(e => (p.explain[e.id]?.text || "").trim().length > 40).length, m.explain.length),
    stars, maxStars: ms.length * 3,
  };
}

/* ---------- router ---------- */
function route() {
  cleanupViz(); cleanupViz = () => {};
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  window.scrollTo(0, 0);
  if (parts[0] === "m" && modules[parts[1]]) return viewModule(parts[1], parts[2] || "learn", parts[3]);
  if (parts[0] === "ask") return viewAsk();
  if (parts[0] === "t" && manifest.tracks.some(t => t.id === parts[1])) return viewTrack(parts[1]);
  if (parts[0] === "x" && manifest.tracks.some(t => t.id === parts[1])) return window.Explainer ? (cleanupViz = Explainer.mount($app, parts[1], manifest)) : viewTrack(parts[1]);
  return viewHome();
}

/* ---------- home ---------- */
function viewHome() {
  const g = progress.game, i = levelOf(g.xp), [floor, name] = LEVELS[i], ceil = LEVELS[i + 1]?.[0];
  const stars = manifest.modules.reduce((s, m) => s + moduleStats(m.id).stars, 0);
  let h = `<section class="hero"><div><div class="label">Level ${pad(i + 1)} / ${pad(LEVELS.length)}</div>
      <div class="level">${esc(name)}</div><div class="bigbar"><i style="width:${ceil ? pct(g.xp - floor, ceil - floor) : 100}%"></i></div>
      <div class="muted small">${ceil ? `${ceil - g.xp} XP to ${esc(LEVELS[i + 1][1])}` : "Top level reached"}</div></div>
      <div class="kpis"><div class="kpi"><b>${g.xp}</b><span>XP</span></div><div class="kpi"><b>${streak()}</b><span>Day streak</span></div>
      <div class="kpi"><b>${stars}</b><span>Stars</span></div></div></section>
    <div class="tracks">`;
  manifest.tracks.forEach((t, k) => {
    const ms = trackMods(t.id), v = trackPct(t.id);
    h += `<a class="trackcard" href="#/t/${t.id}" style="animation-delay:${k * 70}ms">
      <img src="img/${t.img}.webp" alt="">
      <div class="label">Track ${pad(k + 1)} · ${ms.length} modules</div><h3>${esc(t.title)}</h3><div class="sub">${esc(t.summary)}</div>
      <div class="tbar"><i style="width:${v}%"></i></div><div class="meter-labels"><span>${v}% done</span><span>OPEN ${ICON.arrow}</span></div></a>`;
  });
  h += `</div><hr class="rule">
    <div class="aside"><div class="label">Questions</div><div>Stuck on something? Save it — Claude answers when you say <i>"answer my questions"</i>.
      <div class="row" style="margin-top:12px"><a class="btn ghost" href="#/ask">My questions · ${progress.questions.length}</a></div></div></div>
    <div class="aside"><div class="label">Reviews</div><div class="small">Quizzes grade instantly. Your written explanations are saved to <code>progress.json</code> —
      say <i>"review my answers"</i> and the review appears in each module's Feedback tab.</div></div>
    <div class="aside"><div class="label">XP</div><div class="small muted">Lesson ${XP.read} · Flashcard ${XP.cardKnew} · Quiz answer ${XP.quizRight} + combo ·
      Explanation ${XP.explain} · Mission step first try ${XP.stepFirstTry} · Mission clear ${XP.missionBase} + ${XP.missionStar} per star</div></div>`;
  $app.innerHTML = h;
  $app.querySelectorAll("[data-unlock]").forEach(b => b.onclick = e => { e.preventDefault(); mp(b.dataset.unlock).override = true; save(); viewHome(); });
}

/* ---------- track ---------- */
function viewTrack(tid) {
  const t = manifest.tracks.find(x => x.id === tid), ms = trackMods(tid);
  let h = `<a href="#/" class="back">← ALL TRACKS</a>
    <section class="trackhead"><div><div class="label">Track · ${ms.length} modules</div><h1>${esc(t.title)}</h1><p class="lede">${esc(t.summary)}</p>
      <div class="row"><a class="btn" href="#/x/${tid}">${ICON.play} Watch the overview</a>
      <a class="btn ghost" href="#/m/${ms[0].id}/watch">${ICON.play} Module 01 video</a></div></div>
      <img src="img/${t.img}.webp" alt=""></section><div class="track">`;
  ms.forEach((m, idx) => {
    const s = moduleStats(m.id);
    const parts = [["Read", s.read], ["Missions", s.missions], ["Cards", s.cards], ["Quiz", s.quiz], ["Explain", s.explain]].filter(([l]) => l !== "Missions" || (modules[m.id]?.missions || []).length);
    const vm = vidMin(m.id);
    h += `<a class="mod" href="#/m/${m.id}/${mp(m.id).watched ? "learn" : "watch"}" style="animation-delay:${idx * 60}ms"><div class="num">${pad(idx + 1)}</div><div>${vm ? `<div class="label">Video · ${vm} min${mp(m.id).watched ? " · watched" : ""}</div>` : ""}<h3>${esc(m.title)}</h3><div class="sub">${esc(m.summary)}</div>
      <div class="meter">${parts.map(([, v]) => `<span><i style="width:${v}%"></i></span>`).join("")}</div>
      <div class="meter-labels">${parts.map(([l, v]) => `<span>${l} ${v}%</span>`).join("")}</div></div>
      <div class="go">${parts.some(([, v]) => v) ? "CONTINUE" : "START"} ${ICON.arrow}</div></a>`;
  });
  $app.innerHTML = h + `</div>`;
}

/* ---------- module shell ---------- */
const TABS = [["watch", "Watch"], ["learn", "Learn"], ["missions", "Missions"], ["cards", "Flashcards"], ["quiz", "Quiz"], ["explain", "Explain it"], ["feedback", "Feedback"]];
function shell(id, tab, inner) {
  const m = modules[id], t = trackOf(id), tm = trackMods(t.id), idx = tm.findIndex(x => x.id === id);
  const tabs = TABS.filter(([k]) => k !== "missions" || (m.missions || []).length);
  return `<a href="#/t/${t.id}" class="back">← ${esc(t.title.toUpperCase())}</a><div class="label" style="margin-top:28px">${esc(t.title)} · Module ${pad(idx + 1)} of ${pad(tm.length)}</div>
    <h1>${esc(m.title)}</h1><p class="lede">${esc(m.why || "")}</p>
    <nav class="tabs">${tabs.map(([k, l]) => `<a href="#/m/${id}/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</nav>${inner}`;
}
function viewModule(id, tab, arg) {
  ({ watch: viewWatch, learn: viewLearn, missions: viewMissions, cards: viewCards, quiz: viewQuiz, explain: viewExplain, feedback: viewFeedback }[tab] || viewLearn)(id, arg);
}

/* ---------- watch (narrated deep-dive video) ---------- */
function viewWatch(id, arg) {
  $app.innerHTML = shell(id, "watch", `<div id="xroot"></div>`);
  cleanupViz = window.Explainer.mount(document.getElementById("xroot"), id, manifest, { embedded: true, start: parseInt(arg || "0", 10) || 0 });
  const p = mp(id); if (!p.watched) { p.watched = true; save(); }
}
const vidMin = id => { const x = window.Explainer?.get(id); return x ? window.Explainer.minutes(x) : 0; };

/* ---------- learn ---------- */
function viewLearn(id, arg) {
  const m = modules[id], p = mp(id);
  const i = Math.min(Math.max(parseInt(arg || "0", 10) || 0, 0), m.chunks.length - 1);
  const c = m.chunks[i], key = `${id}:${c.id}`;
  const fresh = !p.chunksRead.includes(c.id);
  if (fresh) p.chunksRead.push(c.id);
  const steps = m.chunks.map((x, k) => `<a href="#/m/${id}/learn/${k}" title="${esc(x.title)}" class="${k === i ? "on" : p.chunksRead.includes(x.id) ? "read" : ""}"></a>`).join("");
  const last = i === m.chunks.length - 1, hasMissions = (m.missions || []).length;
  const vm = vidMin(id);
  const watch = i === 0 && vm ? `<a class="watchcard" href="#/m/${id}/watch"><span class="pl">${ICON.play}</span>
      <div><div class="label">Watch first · about ${vm} min</div><b>The whole module, narrated</b></div><span class="go">PLAY ${ICON.arrow}</span></a>` : "";
  $app.innerHTML = shell(id, "learn", `${watch}<div class="lesson-head"><div class="label">Part ${pad(i + 1)} / ${pad(m.chunks.length)}</div></div>
    <div class="steps">${steps}</div>
    <h2>${esc(c.title)}</h2>
    ${window.Visuals?.has(key) ? `<figure class="viz" id="viz"></figure>` : ""}
    <div class="lesson">${c.img ? `<img class="illo" src="img/${c.img}.webp" alt="">` : ""}${c.body}</div>
    ${c.analogy ? `<div class="aside"><div class="label">Analogy</div><div>${c.analogy}</div></div>` : ""}
    ${c.bank ? `<div class="aside acc"><div class="label">At a microfinance</div><div>${c.bank}</div></div>` : ""}
    ${c.keyPoints?.length ? `<div class="keys"><div class="label">Remember</div><ul>${c.keyPoints.map(k => `<li>${k}</li>`).join("")}</ul></div>` : ""}
    <div class="row">${i > 0 ? `<a class="btn ghost" href="#/m/${id}/learn/${i - 1}">Previous</a>` : ""}
      ${last ? `<a class="btn" href="#/m/${id}/${hasMissions ? "missions" : "cards"}">${hasMissions ? "Play the missions" : "Flashcards"} ${ICON.arrow}</a>`
        : `<a class="btn" href="#/m/${id}/learn/${i + 1}">Next ${ICON.arrow}</a>`}</div>`);
  const fig = document.getElementById("viz");
  if (fig) cleanupViz = window.Visuals.mount(fig, key);
  if (fresh) award(XP.read, "lesson");
}

/* ---------- missions ---------- */
function viewMissions(id, arg) {
  const m = modules[id], p = mp(id);
  if (arg) { const ms = m.missions.find(x => x.id === arg); if (ms) return playMission(id, ms); }
  const list = m.missions.map((ms, k) => {
    const r = p.missions[ms.id];
    return `<a class="mission" href="#/m/${id}/missions/${ms.id}"><div class="num">${pad(k + 1)}</div>
      <div><h3>${esc(ms.title)}</h3><div class="sub muted small">${esc(ms.tagline)}</div></div>
      <div>${pips(r?.stars || 0)}</div></a>`;
  }).join("");
  $app.innerHTML = shell(id, "missions", `<p class="lede" style="margin-bottom:18px">You're the new IT Manager at a microfinance. Each mission is a real incident.
    You have ${LIVES} lives — a wrong call costs one. Finish with more lives for more stars.</p>${list}`);
}
function playMission(id, ms) {
  const p = mp(id);
  let stepI = 0, lives = LIVES, tried = new Set(), solved = false;
  const mix = st => shuffle(st.choices.map((_, i) => i));
  let order = mix(ms.steps[0]);
  const draw = () => {
    const s = ms.steps[stepI];
    const opts = order.map((i, n) => {
      const c = s.choices[i], state = tried.has(i) ? (c.ok ? "right" : "wrong") : "";
      return `<button class="opt ${state}" data-i="${i}" ${solved || tried.has(i) ? "disabled" : ""}><span class="k">${KEYS[n]}</span><span>${esc(c.t)}</span></button>`;
    }).join("");
    const lastTry = [...tried].pop(), res = lastTry !== undefined ? s.choices[lastTry] : null;
    $app.innerHTML = shell(id, "missions", `<div class="qtop"><div class="label">${esc(ms.title)} · Step ${stepI + 1} / ${ms.steps.length}</div>
        <div class="lives">${pips(lives, LIVES, "lives")}</div></div>
      <div class="card">${s.from ? `<div class="from">${esc(s.from)}</div>` : ""}<div class="scene-text">${s.text}</div>
        ${s.terminal ? `<div class="terminal">${esc(s.terminal)}</div>` : ""}
        <div class="q" style="font-size:20px">${esc(s.ask || "What do you do?")}</div>${opts}
        ${res ? `<div class="result ${res.ok ? "ok" : "no"}"><b>${res.ok ? "Right call." : "Not quite."}</b> ${res.r}</div>` : ""}</div>
      <div class="row">${solved ? `<button class="btn" id="next">${stepI === ms.steps.length - 1 ? "Finish mission" : "Continue"} ${ICON.arrow}</button>` : ""}
        <a class="btn ghost" href="#/m/${id}/missions">Quit</a></div>`);
    $app.querySelectorAll(".opt:not(:disabled)").forEach(b => b.onclick = () => {
      const i = +b.dataset.i, c = s.choices[i], first = tried.size === 0;
      tried.add(i);
      if (c.ok) { solved = true; sfx.good(); if (first) award(XP.stepFirstTry, "first try"); }
      else { sfx.bad(); lives = Math.max(0, lives - 1); if (lives === 0) return gameOver(); }
      draw();
    });
    document.getElementById("next")?.addEventListener("click", () => {
      if (stepI < ms.steps.length - 1) { stepI++; tried = new Set(); solved = false; order = mix(ms.steps[stepI]); draw(); } else finish();
    });
  };
  const gameOver = () => {
    log("mission", { module: id, mission: ms.id, result: "failed", step: stepI }); save();
    $app.innerHTML = shell(id, "missions", `<div class="card center"><div class="label">Mission failed</div><div class="big-num">0 lives</div>
      <p class="muted" style="max-width:520px;margin:14px auto">${ms.steps[stepI].choices.find(c => c.ok)?.r || ""}</p>
      <div class="row" style="justify-content:center"><button class="btn" id="retry">Retry mission</button><a class="btn ghost" href="#/m/${id}/learn">Review lessons</a></div></div>`);
    document.getElementById("retry").onclick = () => playMission(id, ms);
  };
  const finish = () => {
    const stars = Math.max(1, lives), prev = p.missions[ms.id]?.stars || 0;
    p.missions[ms.id] = { stars: Math.max(prev, stars), plays: (p.missions[ms.id]?.plays || 0) + 1, last: now() };
    log("mission", { module: id, mission: ms.id, result: "cleared", stars });
    sfx.win(); confetti();
    if (stars > prev) award(prev ? (stars - prev) * XP.missionStar : XP.missionBase + stars * XP.missionStar, "mission cleared"); else save();
    $app.innerHTML = shell(id, "missions", `<div class="card center"><div class="label">Mission cleared</div><h2 style="margin-top:10px">${esc(ms.title)}</h2>
      <div style="transform:scale(1.8);margin:18px 0 22px">${pips(stars)}</div>
      ${ms.debrief ? `<div class="keys" style="text-align:left"><div class="label">What this taught you</div><ul>${ms.debrief.map(d => `<li>${d}</li>`).join("")}</ul></div>` : ""}
      <div class="row" style="justify-content:center">${stars < 3 ? `<button class="btn ghost" id="retry">Replay for 3 stars</button>` : ""}
        <a class="btn" href="#/m/${id}/missions">All missions ${ICON.arrow}</a></div></div>`);
    document.getElementById("retry")?.addEventListener("click", () => playMission(id, ms));
  };
  draw();
}

/* ---------- flashcards (Leitner boxes 0-5) ---------- */
function viewCards(id) {
  const m = modules[id], p = mp(id);
  const box = c => p.cards[c.id]?.box || 0;
  const deck = shuffle(m.flashcards).sort((a, b) => box(a) - box(b));
  let k = 0, run = 0;
  const draw = () => {
    const c = deck[k], mastered = m.flashcards.filter(x => box(x) >= 3).length;
    $app.innerHTML = shell(id, "cards", `<div class="qtop"><div class="label">Card ${pad(k + 1)} / ${pad(deck.length)} · Mastered ${mastered} / ${m.flashcards.length}</div>
        ${run > 1 ? `<span class="combo">${run} IN A ROW</span>` : ""}</div>
      <div class="flip-wrap" id="fw"><div class="flip" id="fc">
        <div class="face"><div class="label">Question · Box ${box(c)}</div>${esc(c.front)}</div>
        <div class="face back"><div class="label">Answer</div><div>${c.back}</div></div></div></div>
      <div class="row" id="ctrl"><button class="btn" id="flip">Reveal answer</button><span class="muted small">or click the card</span></div>`);
    const flip = () => {
      const fc = document.getElementById("fc"); if (fc.classList.contains("on")) return;
      fc.classList.add("on"); sfx.flip();
      document.getElementById("ctrl").innerHTML = `<button class="btn bad" id="no">Didn't know</button><button class="btn good" id="yes">Knew it</button>`;
      document.getElementById("yes").onclick = () => grade(true);
      document.getElementById("no").onclick = () => grade(false);
    };
    document.getElementById("fw").onclick = flip;
    document.getElementById("flip").onclick = e => { e.stopPropagation(); flip(); };
    const grade = ok => {
      const r = (p.cards[c.id] ??= { box: 0, seen: 0, missed: 0 });
      r.seen++;
      if (ok) { r.box = Math.min(5, r.box + 1); run++; sfx.good(); award(XP.cardKnew); }
      else { r.box = 0; r.missed++; run = 0; sfx.bad(); award(XP.cardMiss); }
      k = (k + 1) % deck.length; draw();
    };
  };
  draw();
}

/* ---------- quiz ---------- */
function viewQuiz(id) {
  const m = modules[id], p = mp(id);
  const qs = shuffle(m.mcqs);
  const order = Object.fromEntries(qs.map(q => [q.id, shuffle(q.options.map((_, i) => i))]));
  const answers = {};
  let k = 0, combo = 0;
  const intro = () => {
    const hist = p.quiz.attempts.slice(-5).map(a => `<span class="mono small" style="color:${a.score >= PASS * 100 ? "var(--good)" : "var(--bad)"}">${a.score}%</span>`).join(" · ");
    $app.innerHTML = shell(id, "quiz", `<div class="card"><div class="label">${qs.length} questions</div><div class="q">Score ${PASS * 100}% to unlock the next module.</div>
      <p class="muted">${XP.quizRight} XP per correct answer, more for streaks. Every answer is explained right after you choose.</p>
      <p class="small">Best <b class="mono">${p.quiz.best}%</b>${hist ? ` <span class="muted">· recent</span> ${hist}` : ""}</p>
      <div class="row"><button class="btn" id="go">Start quiz ${ICON.arrow}</button></div></div>`);
    document.getElementById("go").onclick = draw;
  };
  const ticks = () => `<div class="ticks">${qs.map((q, i) => `<i class="${answers[q.id] === undefined ? (i === k ? "c" : "") : answers[q.id] === q.answer ? "g" : "b"}"></i>`).join("")}</div>`;
  const draw = () => {
    const q = qs[k], chosen = answers[q.id], done = chosen !== undefined;
    const opts = order[q.id].map((i, n) => {
      const cls = done ? (i === q.answer ? "right" : i === chosen ? "wrong" : "") : "";
      return `<button class="opt ${cls}" data-i="${i}" ${done ? "disabled" : ""}><span class="k">${KEYS[n]}</span><span>${esc(q.options[i])}</span></button>
        ${done && q.why?.[i] && (i === chosen || i === q.answer) ? `<div class="why">${q.why[i]}</div>` : ""}`;
    }).join("");
    $app.innerHTML = shell(id, "quiz", `<div class="qtop"><div class="label">Question ${pad(k + 1)} / ${pad(qs.length)}</div>
        ${combo > 1 ? `<span class="combo">STREAK ×${combo}</span>` : ""}</div>${ticks()}
      <div class="q">${esc(q.q)}</div>${opts}${done && q.explain ? `<div class="model">${q.explain}</div>` : ""}
      <div class="row">${done ? `<button class="btn" id="next">${k === qs.length - 1 ? "See result" : "Next"} ${ICON.arrow}</button>` : ""}</div>`);
    $app.querySelectorAll(".opt:not(:disabled)").forEach(b => b.onclick = () => {
      const i = +b.dataset.i; answers[q.id] = i;
      if (i === q.answer) {
        combo++; sfx.good();
        progress.game.bestCombo = Math.max(progress.game.bestCombo || 0, combo);
        award(XP.quizRight + XP.comboStep * Math.min(combo - 1, 4), combo > 1 ? `streak ×${combo}` : "");
      } else { combo = 0; sfx.bad(); }
      draw();
    });
    document.getElementById("next")?.addEventListener("click", () => { if (k < qs.length - 1) { k++; draw(); } else finish(); });
  };
  const finish = () => {
    const right = qs.filter(q => answers[q.id] === q.answer).length, score = pct(right, qs.length);
    const wrongIds = qs.filter(q => answers[q.id] !== q.answer).map(q => q.id);
    const wasLocked = p.quiz.best < PASS * 100;
    p.quiz.attempts.push({ t: now(), score, right, total: qs.length, wrong: wrongIds });
    p.quiz.best = Math.max(p.quiz.best, score);
    log("quiz", { module: id, score }); save();
    const idx = manifest.modules.findIndex(x => x.id === id), next = manifest.modules[idx + 1], passed = score >= PASS * 100;
    if (passed) { sfx.win(); confetti(); }
    const missed = qs.filter(q => wrongIds.includes(q.id));
    $app.innerHTML = shell(id, "quiz", `<div class="card center"><div class="label">${passed ? "Passed" : "Not yet"}</div><div class="big-num" style="margin:10px 0">${score}%</div>
      <p class="muted">${right} of ${qs.length} correct. ${passed ? (next && wasLocked ? `${esc(next.title)} is unlocked.` : "") : `You need ${PASS * 100}% — review the misses and run it again.`}</p></div>
      ${missed.length ? `<div class="label" style="margin-top:28px">Review what you missed</div>${missed.map(q => `<div class="aside"><div class="label fb-wrong">Missed</div>
        <div><b>${esc(q.q)}</b><div class="fb-right small">${esc(q.options[q.answer])}</div></div></div>`).join("")}` : ""}
      <div class="row"><button class="btn ghost" id="again">Retake quiz</button>
      ${next && passed ? `<a class="btn" href="#/m/${next.id}/learn">Start ${esc(next.title)} ${ICON.arrow}</a>` : `<a class="btn" href="#/m/${id}/explain">Explain it in your words ${ICON.arrow}</a>`}</div>`);
    document.getElementById("again").onclick = () => viewQuiz(id);
  };
  intro();
}

/* ---------- explain in your own words ---------- */
function kwRegex(w) {
  const k = w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // start must be a word boundary; very short words (ip, dr, lan) must also end at one (plural allowed)
  return new RegExp("(^|[^a-z0-9])" + k + (w.length <= 3 ? "s?(?![a-z0-9])" : ""), "i");
}
function coverage(text, e) { return e.keyPoints.map(kp => ({ label: kp.label, hit: kp.keywords.some(w => kwRegex(w).test(text)) })); }
function viewExplain(id) {
  const m = modules[id], p = mp(id);
  let h = `<p class="lede" style="margin-bottom:10px">Explain each one in your own words, as if to the interview panel. Nepali–English mix is fine.</p>
    <p class="muted small">The chips light up as you cover key points — a rough check. Say <i>"review my answers"</i> to Claude for a real review. ${XP.explain} XP per answer.</p>`;
  m.explain.forEach((e, i) => {
    const r = p.explain[e.id] || {};
    h += `<div class="card"><div class="label">Question ${pad(i + 1)}</div><h3 style="margin:8px 0 14px">${esc(e.prompt)}</h3>
      <textarea data-id="${e.id}" placeholder="Write your explanation…">${esc(r.text || "")}</textarea>
      <ul class="check" id="chk-${e.id}"></ul>
      <button class="btn ghost" data-model="${e.id}">Show model answer</button>
      <div class="model" id="model-${e.id}" hidden>${e.modelAnswer}</div></div>`;
  });
  $app.innerHTML = shell(id, "explain", h);
  const paint = e => {
    document.getElementById("chk-" + e.id).innerHTML = coverage(p.explain[e.id]?.text || "", e).map(c => `<li class="${c.hit ? "y" : ""}">${esc(c.label)}</li>`).join("");
  };
  m.explain.forEach(paint);
  $app.querySelectorAll("textarea").forEach(ta => ta.oninput = () => {
    const e = m.explain.find(x => x.id === ta.dataset.id), r = (p.explain[e.id] ??= {});
    r.text = ta.value; r.updated = now();
    r.coverage = pct(coverage(ta.value, e).filter(c => c.hit).length, e.keyPoints.length);
    paint(e);
    if (!r.xpGiven && ta.value.trim().length >= 80) { r.xpGiven = true; sfx.good(); award(XP.explain, "explanation"); } else save();
  });
  $app.querySelectorAll("[data-model]").forEach(b => b.onclick = () => {
    const box = document.getElementById("model-" + b.dataset.model); box.hidden = !box.hidden;
    (p.explain[b.dataset.model] ??= {}).modelViewed = true; save();
  });
}

/* ---------- feedback ---------- */
function viewFeedback(id) {
  const f = feedback.modules?.[id], m = modules[id];
  let h;
  if (!f) h = `<div class="card"><div class="label">No review yet</div><p style="margin-bottom:0">Play the missions, take the quiz and write your explanations. Then tell Claude <i>"review my answers"</i> and refresh this page.</p></div>`;
  else {
    h = `<div class="card"><div class="label">Reviewed ${esc(f.date || "")}</div><p style="font-size:18px">${f.summary}</p>
         ${f.verdict ? `<div class="label" style="color:${f.ready ? "var(--good)" : "var(--bad)"}">${esc(f.verdict)}</div>` : ""}</div>`;
    for (const e of m.explain) {
      const it = f.items?.[e.id]; if (!it) continue;
      h += `<div class="card"><h3>${esc(e.prompt)}</h3>
        ${it.right?.length ? `<div class="label fb-right" style="margin-top:12px">Right</div><ul>${it.right.map(x => `<li>${x}</li>`).join("")}</ul>` : ""}
        ${it.wrong?.length ? `<div class="label fb-wrong">Fix</div><ul>${it.wrong.map(x => `<li>${x}</li>`).join("")}</ul>` : ""}
        ${it.tip ? `<div class="aside"><div class="label">Tip</div><div>${it.tip}</div></div>` : ""}</div>`;
    }
    if (f.next) h += `<div class="aside acc"><div class="label">Next</div><div>${f.next}</div></div>`;
  }
  $app.innerHTML = shell(id, "feedback", h);
}

/* ---------- Q&A ---------- */
function viewAsk() {
  const answers = feedback.answers || {};
  const list = progress.questions.slice().reverse().map(q => `<div class="aside"><div class="label">${new Date(q.t).toLocaleDateString()}</div>
      <div><b>${esc(q.text)}</b>${answers[q.id] ? `<div class="model">${answers[q.id]}</div>` : `<div class="muted small">Waiting for an answer — say "answer my questions".</div>`}</div></div>`).join("");
  $app.innerHTML = `<a href="#/" class="back">← ALL MODULES</a><h1 style="margin-top:28px">Questions</h1>
    <p class="lede">Anything you don't understand. Claude answers them during your next review.</p>
    <div class="card"><textarea id="q" placeholder="e.g. What's the difference between a switch and a router?" style="min-height:100px"></textarea>
    <div class="row"><button class="btn" id="add">Save question</button></div></div>${list || `<p class="muted">No questions yet.</p>`}`;
  document.getElementById("add").onclick = () => {
    const t = document.getElementById("q").value.trim(); if (!t) return;
    progress.questions.push({ id: "q" + Date.now(), t: now(), text: t }); save(); viewAsk();
  };
}

boot();
