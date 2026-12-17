/* Animated, interactive lesson diagrams. Frame-based like Remotion: each scene is a pure function draw(t, state) -> SVG.
   Visuals.mount(el, "moduleId:chunkId") renders the scene for a lesson and returns a cleanup function. */
"use strict";
(function () {
  const C = { ink: "#151515", mute: "#8c8a85", line: "#d8d5cf", acc: "#ff4f1a", accS: "#fff0e9", good: "#127a46", goodS: "#e8f5ee",
    bad: "#cf2f24", badS: "#fdeceb", paper: "#ffffff", soft: "#f3f2ef" };
  const SANS = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
  const MONO = '"Cascadia Mono","Cascadia Code",Consolas,monospace';

  /* ---------- math & interpolation ---------- */
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const ease = x => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const lerp = (a, b, p) => a + (b - a) * p;
  function along(pts, p) {                     // point at fraction p along a polyline
    const ls = []; let L = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); ls.push(d); L += d; }
    let d = clamp(p) * L;
    for (let i = 0; i < ls.length; i++) {
      if (d <= ls[i] || i === ls.length - 1) { const q = ls[i] ? clamp(d / ls[i]) : 0; return [lerp(pts[i][0], pts[i + 1][0], q), lerp(pts[i][1], pts[i + 1][1], q)]; }
      d -= ls[i];
    }
    return pts[pts.length - 1];
  }
  function kf(t, keys) {                       // keyframes [[time,[x,y]],...] -> eased position
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) { const p = ease(seg(t, keys[i - 1][0], keys[i][0])); return [lerp(keys[i - 1][1][0], keys[i][1][0], p), lerp(keys[i - 1][1][1], keys[i][1][1], p)]; }
    }
    return keys[keys.length - 1][1];
  }
  const step = (steps, t) => { let i = 0; steps.forEach(([a], k) => { if (t >= a) i = k; }); return i; };

  /* ---------- SVG primitives ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const op = o => (o.op != null ? ` opacity="${o.op}"` : "");
  const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 13}" text-anchor="${o.anchor || "middle"}" fill="${o.fill || C.ink}"
    font-family="${o.mono ? MONO : SANS}" font-weight="${o.weight || 400}" letter-spacing="${o.ls || 0}"${op(o)}>${esc(s)}</text>`;
  const R = (x, y, w, h, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx ?? 7}" fill="${o.fill || C.paper}"
    stroke="${o.stroke || C.ink}" stroke-width="${o.sw ?? 1.25}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}${op(o)}/>`;
  function Box(x, y, w, h, label, o = {}) {
    const hl = o.hl, bad = o.bad;
    const stroke = bad ? C.bad : hl ? C.acc : o.dim ? C.line : C.ink;
    const fill = bad ? C.badS : hl ? C.accS : C.paper;
    return R(x, y, w, h, { fill, stroke, sw: hl || bad ? 1.75 : 1.25, op: o.op }) +
      T(x + w / 2, y + h / 2 + (o.sub ? -3 : 4.5), label, { weight: 600, size: o.size || 13, fill: bad ? C.bad : hl ? C.acc : o.dim ? C.mute : C.ink, op: o.op }) +
      (o.sub ? T(x + w / 2, y + h / 2 + 14, o.sub, { size: 10.5, fill: C.mute, mono: true, op: o.op }) : "");
  }
  const L = (x1, y1, x2, y2, o = {}) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1.5}"
    ${o.dash ? `stroke-dasharray="${o.dash}"` : ""} ${o.arrow ? `marker-end="url(#${o.stroke === C.acc ? "ahA" : o.stroke === C.ink ? "ahI" : "ah"})"` : ""}${op(o)}/>`;
  const PL = (pts, o = {}) => `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1.5}"
    ${o.dash ? `stroke-dasharray="${o.dash}"` : ""} stroke-linejoin="round"${op(o)}/>`;
  const Dot = (x, y, o = {}) => `<circle cx="${x}" cy="${y}" r="${o.r || 6}" fill="${o.fill || C.acc}"${op(o)}/>` +
    (o.halo ? `<circle cx="${x}" cy="${y}" r="${(o.r || 6) + 5}" fill="none" stroke="${o.fill || C.acc}" stroke-opacity=".25" stroke-width="3"/>` : "");
  function Pill(x, y, s, o = {}) {
    const w = s.length * 7.2 + 18;
    return R(x - w / 2, y - 11, w, 22, { rx: 11, fill: o.fill || C.ink, stroke: o.fill || C.ink }) + T(x, y + 4, s, { size: 11.5, mono: true, fill: o.color || "#fff" });
  }
  const Check = (x, y) => `<path d="M${x - 6},${y} l4.5,4.5 l8,-9" fill="none" stroke="${C.good}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const Cross = (x, y, s = 6, c = C.bad) => L(x - s, y - s, x + s, y + s, { stroke: c, sw: 2.4 }) + L(x + s, y - s, x - s, y + s, { stroke: c, sw: 2.4 });
  const Lock = (x, y, c) => `<rect x="${x - 7}" y="${y - 2}" width="14" height="11" rx="2" fill="${c}"/><path d="M${x - 4.5},${y - 2} v-3 a4.5,4.5 0 0 1 9,0 v3" fill="none" stroke="${c}" stroke-width="2"/>`;
  const marker = (id, col) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`;
  const svg = (inner, h = 300) => `<svg viewBox="0 0 640 ${h}" class="viz-svg" role="img">
    <defs>${marker("ah", C.mute)}${marker("ahA", C.acc)}${marker("ahI", C.ink)}</defs>${inner}</svg>`;
  const Tag = (x, y, s, o = {}) => T(x, y, s.toUpperCase(), { size: 10, mono: true, fill: o.fill || C.mute, ls: 1, anchor: o.anchor || "start", weight: 600 });

  /* ---------- scene engine ---------- */
  function scene(el, dur, draw, o = {}) {
    el.innerHTML = `<div class="viz-stage"></div>${o.controls ? `<div class="viz-ctrl">${o.controls}</div>` : ""}
      ${o.noBar ? `<div class="viz-cap solo"></div>` : `<div class="viz-bar"><button class="viz-play" aria-label="Pause">${PAUSE}</button>
      <input class="viz-scrub" type="range" min="0" max="1000" value="0" aria-label="Scrub"><span class="viz-time"></span></div><div class="viz-cap"></div>`}`;
    const stage = el.querySelector(".viz-stage"), cap = el.querySelector(".viz-cap");
    const btn = el.querySelector(".viz-play"), scrub = el.querySelector(".viz-scrub"), time = el.querySelector(".viz-time");
    const st = o.state || {};
    const vt = parseFloat(new URLSearchParams(location.search).get("vt"));
    let t = isNaN(vt) ? 0 : Math.min(vt, dur), playing = isNaN(vt), last = null, raf = 0, alive = true, lastSvg = "";
    const setPlaying = p => { playing = p; if (btn) btn.innerHTML = p ? PAUSE : PLAY; };
    const frame = ts => {
      if (!alive) return;
      if (last != null && playing) {
        t += (ts - last) / 1000;
        if (t >= dur) { if (o.once) { t = dur; setPlaying(false); } else t %= dur; }
      }
      last = ts;
      if (scrub) { scrub.value = Math.round((t / dur) * 1000); time.textContent = t.toFixed(1) + "s"; }
      const out = draw(t, st);
      const s = typeof out === "string" ? out : out.svg;
      if (s !== lastSvg) { stage.innerHTML = s; lastSvg = s; }
      const c = typeof out === "string" ? "" : out.cap || "";
      if (cap.textContent !== c) cap.textContent = c;
      raf = requestAnimationFrame(frame);
    };
    if (btn) btn.onclick = () => { if (!playing && t >= dur) t = 0; setPlaying(!playing); };
    if (scrub) scrub.oninput = () => { t = (scrub.value / 1000) * dur; setPlaying(false); };
    const restart = () => { t = 0; setPlaying(true); };
    if (o.bind) o.bind(el, st, restart);
    if (!playing && btn) btn.innerHTML = PLAY;
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }
  const PLAY = `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`;
  const PAUSE = `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>`;
  const btns = (name, items, cur) => items.map(([v, l]) => `<button class="seg ${v === cur ? "on" : ""}" data-${name}="${v}">${l}</button>`).join("");
  function segBind(el, name, st, key, after) {
    el.querySelector(".viz-ctrl").addEventListener("click", e => {
      const b = e.target.closest(`[data-${name}]`); if (!b) return;
      st[key] = b.dataset[name];
      el.querySelectorAll(`[data-${name}]`).forEach(x => x.classList.toggle("on", x === b));
      after && after();
    });
  }

  const S = {};   // scenes by "module:chunk"

  /* =================== DAY 1 · HOW COMPUTERS WORK =================== */

  S["d1-computers:c1"] = el => scene(el, 6.5, t => {
    const caps = [[0, "Input — the teller types Rs. 5,000"], [1.3, "Process — the CPU works on it"], [3.0, "Storage — the result is saved"], [4.5, "Output — a receipt prints and an SMS goes out"]];
    const a = step(caps, t);
    const [x, y] = kf(t, [[0, [125, 120]], [1.3, [125, 120]], [2.1, [320, 120]], [3.0, [320, 120]], [3.6, [320, 232]], [4.1, [320, 232]], [4.5, [320, 120]], [5.2, [515, 120]], [6.5, [515, 120]]]);
    return { cap: caps[a][1], svg: svg(
      L(190, 120, 252, 120, { arrow: 1, stroke: C.mute }) + L(388, 120, 448, 120, { arrow: 1, stroke: C.mute }) + L(320, 146, 320, 204, { stroke: C.mute, dash: "4 4" }) +
      Box(60, 95, 130, 50, "Input", { sub: "keyboard · scanner", hl: a === 0 }) + Box(255, 95, 130, 50, "Process", { sub: "CPU", hl: a === 1 }) +
      Box(450, 95, 130, 50, "Output", { sub: "screen · printer · SMS", hl: a === 3 }) + Box(255, 205, 130, 50, "Storage", { sub: "SSD · database", hl: a === 2 }) +
      Dot(x, y, { halo: 1 }) + Tag(60, 50, "Every computer · IPO + S")) };
  });

  S["d1-computers:c2"] = el => scene(el, 1, (t, st) => {
    const v = st.bits.reduce((s, b, i) => s + (b << (7 - i)), 0);
    let cells = "";
    st.bits.forEach((b, i) => {
      const x = 76 + i * 62;
      cells += `<g data-bit="${i}" style="cursor:pointer">${R(x, 70, 52, 62, { fill: b ? C.ink : C.paper, stroke: b ? C.ink : C.line, sw: 1.5 })}
        ${T(x + 26, 110, b, { size: 26, mono: true, fill: b ? "#fff" : C.mute, weight: 600 })}</g>${T(x + 26, 154, 2 ** (7 - i), { size: 11, mono: true, fill: b ? C.acc : C.mute })}`;
    });
    const ch = v >= 33 && v <= 126 ? String.fromCharCode(v) : v === 32 ? "space" : "—";
    return { cap: "Click any bit to flip it. 8 bits make 1 byte — enough for one character.", svg: svg(
      Tag(76, 50, "One byte = 8 bits · click to flip") + cells +
      T(76, 205, "Decimal", { anchor: "start", size: 11, fill: C.mute, mono: true }) + T(76, 240, v, { anchor: "start", size: 30, weight: 700 }) +
      T(250, 205, "Character (ASCII)", { anchor: "start", size: 11, fill: C.mute, mono: true }) + T(250, 240, ch, { anchor: "start", size: 30, weight: 700, fill: C.acc }) +
      T(430, 205, "Hex", { anchor: "start", size: 11, fill: C.mute, mono: true }) + T(430, 240, "0x" + v.toString(16).toUpperCase().padStart(2, "0"), { anchor: "start", size: 30, weight: 700, mono: true })) };
  }, {
    noBar: 1, state: { bits: [0, 1, 0, 0, 0, 0, 0, 1] },
    controls: `<button class="seg" data-v="65">Letter A</button><button class="seg" data-v="98">Letter b</button><button class="seg" data-v="255">All ones (255)</button><button class="seg" data-v="0">Clear</button>`,
    bind: (el, st) => {
      el.querySelector(".viz-stage").addEventListener("click", e => { const g = e.target.closest("[data-bit]"); if (g) st.bits[+g.dataset.bit] ^= 1; });
      el.querySelector(".viz-ctrl").addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) st.bits = [...Array(8)].map((_, i) => (+b.dataset.v >> (7 - i)) & 1); });
    },
  });

  S["d1-computers:c3"] = el => scene(el, 6, (t, st) => {
    const cores = +st.cores, ph = Math.floor((t * 1.5) % 3), ang = ((t * 1.5) % 3) / 3 * Math.PI * 2 - Math.PI / 2;
    const nodes = [["Fetch", -Math.PI / 2], ["Decode", Math.PI / 6], ["Execute", (5 * Math.PI) / 6]];
    let g = `<circle cx="160" cy="160" r="82" fill="none" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="3 5"/>` + T(160, 157, "CPU core", { weight: 600 }) + T(160, 174, "~3 billion cycles / s", { size: 10.5, fill: C.mute, mono: true });
    nodes.forEach(([n, a], i) => { const x = 160 + 82 * Math.cos(a), y = 160 + 82 * Math.sin(a); g += Box(x - 44, y - 17, 88, 34, n, { hl: i === ph, size: 12.5 }); });
    g += Dot(160 + 82 * Math.cos(ang), 160 + 82 * Math.sin(ang), { r: 5 });
    const rate = 0.8, done = Math.min(16, Math.floor(t * cores * rate));
    for (let i = 0; i < 16; i++) { const x = 360 + (i % 8) * 30, y = 150 + Math.floor(i / 8) * 30; g += R(x, y, 22, 22, { rx: 4, fill: i < done ? C.ink : C.paper, stroke: i < done ? C.ink : C.line }); }
    for (let c = 0; c < cores; c++) g += R(360 + c * 30, 100, 22, 22, { rx: 4, fill: C.accS, stroke: C.acc }) + T(371 + c * 30, 115, c + 1, { size: 10, mono: true, fill: C.acc });
    g += Tag(360, 88, `${cores} core${cores > 1 ? "s" : ""}`) + Tag(360, 140, `Tasks done ${done}/16`) + Tag(40, 40, "Fetch → decode → execute, billions of times a second");
    return { cap: `${cores} core${cores > 1 ? "s" : ""}: 16 tasks finish in ${(16 / (cores * rate)).toFixed(1)} s. More cores = more work at once.`, svg: svg(g) };
  }, {
    state: { cores: "1" }, controls: `<span class="ctrl-label">Cores</span>` + btns("cores", [["1", "1"], ["2", "2"], ["4", "4"], ["8", "8"]], "1"),
    bind: (el, st, restart) => segBind(el, "cores", st, "cores", restart),
  });

  S["d1-computers:c4"] = el => scene(el, 9, t => {
    const caps = [[0, "Opening a program copies it from storage into RAM"], [2.2, "The CPU works from RAM — far faster than storage"], [5, "Power cut — RAM is wiped instantly"], [6, "Storage still has everything. That's why we save, use UPS and take backups."]];
    const a = step(caps, t), off = t >= 5 && t < 6.2;
    let g = Box(50, 60, 220, 200, "", {}) + Tag(66, 84, "Storage · SSD") + T(66, 248, "permanent · slower", { anchor: "start", size: 11, mono: true, fill: C.mute });
    g += Box(370, 60, 220, 200, "", { hl: a === 1 }) + Tag(386, 84, "RAM · memory", { fill: a === 1 ? C.acc : C.mute }) + T(386, 248, "fast · temporary", { anchor: "start", size: 11, mono: true, fill: C.mute });
    const files = ["CBS client", "Excel", "Browser", "Photos", "HR files", "Backup"];
    files.forEach((f, i) => { const x = 66 + (i % 2) * 100, y = 98 + Math.floor(i / 2) * 46; g += R(x, y, 90, 36, { rx: 5, fill: C.soft, stroke: C.line }) + T(x + 45, y + 22, f, { size: 11.5 }); });
    const ramOp = t < 5 ? 1 : 1 - seg(t, 5, 5.8);
    [0, 1, 2].forEach(i => {
      const from = [66 + (i % 2) * 100, 98 + Math.floor(i / 2) * 46], to = [386 + (i % 2) * 100, 98 + Math.floor(i / 2) * 46];
      if (t < 0.3 + i * 0.5) return;
      const [x, y] = kf(t, [[0.3 + i * 0.5, from], [1.3 + i * 0.5, to]]);
      const pulse = a === 1 && Math.floor(t * 3 + i) % 3 === 0;
      g += R(x, y, 90, 36, { rx: 5, fill: C.paper, stroke: pulse ? C.acc : C.ink, sw: pulse ? 2 : 1.25, op: ramOp }) + T(x + 45, y + 22, files[i], { size: 11.5, op: ramOp });
    });
    if (off) g += R(370, 60, 220, 200, { fill: C.ink, stroke: C.ink, op: .9 }) + T(480, 166, "POWER CUT", { fill: "#fff", weight: 700, size: 18, mono: true, ls: 2 });
    g += L(276, 160, 362, 160, { stroke: C.mute, arrow: 1, dash: "4 4" });
    return { cap: caps[a][1], svg: svg(g) };
  });

  S["d1-computers:c5"] = el => scene(el, 7, t => {
    const caps = [[0, "The app asks to open a customer file"], [1.4, "OS checks: is this user allowed? (permissions)"], [2.8, "OS finds the file in the file system"], [4.1, "Hardware: the SSD reads the data"], [5.4, "The data travels back up to the app"]];
    const a = step(caps, t);
    const rows = [["Applications", ["CBS client", "Excel", "Browser"], 36], ["Operating system", ["Processes", "Users & permissions", "Files", "Drivers"], 128], ["Hardware", ["CPU", "RAM", "SSD", "Network card"], 220]];
    const chipPos = {}; let g = "";
    rows.forEach(([name, chips, y]) => {
      g += R(40, y, 560, 64, { fill: C.soft, stroke: C.soft, rx: 10 }) + Tag(56, y + 18, name);
      const w = (520 - (chips.length - 1) * 10) / chips.length;
      chips.forEach((c, i) => { const x = 60 + i * (w + 10); chipPos[c] = [x + w / 2, y + 42]; });
    });
    const visit = [["CBS client", 0], ["Users & permissions", 1], ["Files", 2], ["SSD", 3], ["CBS client", 4]];
    const hlChip = visit.find(v => v[1] === a)?.[0];
    rows.forEach(([, chips, y]) => {
      const w = (520 - (chips.length - 1) * 10) / chips.length;
      chips.forEach((c, i) => { g += Box(60 + i * (w + 10), y + 26, w, 30, c, { hl: c === hlChip, size: 12 }); });
    });
    const P = n => chipPos[n];
    const [x, y] = kf(t, [[0, P("CBS client")], [0.6, P("CBS client")], [1.4, P("Users & permissions")], [2.2, P("Users & permissions")], [2.8, P("Files")], [3.5, P("Files")], [4.1, P("SSD")], [4.8, P("SSD")], [5.4, P("Files")], [6.2, P("CBS client")], [7, P("CBS client")]]);
    g += Dot(x, y, { halo: 1, r: 5 });
    return { cap: caps[a][1], svg: svg(g) };
  });

  S["d1-computers:c6"] = el => scene(el, 4.6, (t, st) => {
    const crash = st.mode === "crash";
    const A = [155, 145], B = [485, 145], mid = [320, 145];
    let pos, balA, balB, stepIdx, cap;
    if (!crash) {
      pos = kf(t, [[0, A], [0.7, A], [2.6, B], [4.6, B]]);
      balA = t >= 0.7 ? "20,000" : "25,000"; balB = t >= 2.6 ? "10,000" : "5,000";
      stepIdx = t < 0.7 ? 0 : t < 2.6 ? 1 : t < 3.2 ? 2 : 3;
      cap = ["BEGIN — start the transfer", "DEBIT Sita, money in flight", "CREDIT Ram", "COMMIT — both changes saved together"][stepIdx];
    } else {
      pos = kf(t, [[0, A], [0.7, A], [1.6, mid], [2.5, mid], [3.4, A], [4.6, A]]);
      balA = t >= 0.7 && t < 3.4 ? "20,000" : "25,000"; balB = "5,000";
      stepIdx = t < 0.7 ? 0 : t < 1.6 ? 1 : t < 3.4 ? 2 : 3;
      cap = ["BEGIN — start the transfer", "DEBIT Sita…", "CRASH — the server dies mid-transfer", "ROLLBACK — the half-done debit is undone. Nothing is lost."][stepIdx];
    }
    const labels = crash ? ["BEGIN", "DEBIT", "CRASH", "ROLLBACK"] : ["BEGIN", "DEBIT", "CREDIT", "COMMIT"];
    let g = Box(70, 105, 170, 80, "", {}) + Tag(86, 126, "Account · Sita") + T(86, 166, "Rs " + balA, { anchor: "start", size: 22, weight: 700, mono: true });
    g += Box(400, 105, 170, 80, "", {}) + Tag(416, 126, "Account · Ram") + T(416, 166, "Rs " + balB, { anchor: "start", size: 22, weight: 700, mono: true });
    g += L(246, 145, 394, 145, { stroke: C.line, dash: "4 5" });
    if (t >= 0.7 && !(crash && t >= 3.4) && !(!crash && t >= 2.6)) g += Pill(pos[0], pos[1] - 26, "Rs 5,000", { fill: C.acc });
    if (crash && t >= 1.6 && t < 3.4) g += Cross(320, 145, 10) + T(320, 200, "SERVER CRASH", { fill: C.bad, mono: true, weight: 700, size: 12, ls: 1.5 });
    labels.forEach((l, i) => {
      const x = 130 + i * 110, on = i === stepIdx, isBad = crash && i === 2 && on;
      g += R(x - 46, 244, 92, 28, { rx: 14, fill: on ? (isBad ? C.bad : C.ink) : C.paper, stroke: on ? (isBad ? C.bad : C.ink) : C.line }) + T(x, 262, l, { size: 11, mono: true, weight: 600, fill: on ? "#fff" : C.mute, ls: 1 });
      if (i < 3) g += L(x + 48, 258, x + 62, 258, { stroke: C.line });
    });
    g += Tag(70, 60, crash ? "Transaction with a crash" : "A normal transfer");
    return { cap, svg: svg(g) };
  }, {
    once: 1, state: { mode: "ok" }, controls: btns("mode", [["ok", "Run a transfer"], ["crash", "Transfer — and crash midway"]], "ok"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d1-computers:c7"] = el => scene(el, 4, (t, st) => {
    const fail = st.fail === "1";
    const srv = [375, 85], dr = [375, 215];
    let g = "";
    const clients = [45, 105, 165, 225];
    clients.forEach((cy, i) => {
      const from = [150, cy + 18], to = fail ? [300, 215] : [300, 85];
      g += L(from[0], from[1], to[0], to[1], { stroke: fail ? C.acc : C.line, sw: fail ? 1.75 : 1.5 });
      g += Box(40, cy, 110, 36, "Branch PC", { size: 12 });
      const p = ((t + i * 0.55) % 2) / 2, pp = p < .5 ? p * 2 : 2 - p * 2;
      g += Dot(lerp(from[0], to[0], pp), lerp(from[1], to[1], pp), { r: 4.5, fill: p < .5 ? C.acc : C.ink });
    });
    g += Box(300, 50, 150, 70, "Head office", { sub: "data centre · CBS", bad: fail, hl: !fail });
    if (fail) g += Cross(375, 85, 18);
    g += Box(300, 180, 150, 70, "DR site", { sub: "standby copy", hl: fail });
    g += L(375, 122, 375, 178, { stroke: fail ? C.line : C.mute, dash: "4 4" });
    if (!fail) { const p = (t % 1); g += Dot(375, lerp(124, 176, p), { r: 3.5, fill: C.mute }); }
    g += Tag(490, 90, "Replication", { fill: C.mute }) + T(490, 108, fail ? "stopped" : "every change copied", { anchor: "start", size: 11, mono: true, fill: C.mute });
    g += Tag(40, 30, "Clients request · servers respond");
    return { cap: fail ? "Data centre down — branches switch to the DR site and keep serving members." : "Branch PCs (clients) send requests; the server answers. Every change is copied to the DR site.", svg: svg(g, 270) };
  }, {
    state: { fail: "0" }, controls: btns("fail", [["0", "Normal"], ["1", "Fail the data centre"]], "0"),
    bind: (el, st) => segBind(el, "fail", st, "fail"),
  });

  S["d1-computers:c8"] = el => scene(el, 10, t => {
    const nodes = [["Teller PC", "client"], ["Network", "WAN"], ["CBS server", "app"], ["Database", "transaction"], ["DR site", "copy"], ["Member", "receipt · SMS"]];
    const caps = ["Teller enters the Rs. 5,000 deposit", "The request crosses the WAN to head office", "Core banking checks the account", "Saved as one all-or-nothing transaction", "Copied to the DR site", "Receipt printed, SMS sent to the member"];
    const i = Math.min(5, Math.floor(t / 1.6)), local = t - i * 1.6;
    const cx = k => 62 + k * 103;
    let g = L(cx(0), 150, cx(5), 150, { stroke: C.line });
    g += L(cx(0), 150, i === 5 ? cx(5) : lerp(cx(i), cx(i + 1), ease(seg(local, 1.0, 1.6))), 150, { stroke: C.acc, sw: 2 });
    nodes.forEach(([n, s], k) => { g += Box(cx(k) - 47, 122, 94, 56, n, { sub: s, hl: k === i, dim: k > i, size: 12 }); });
    const x = i === 5 ? cx(5) : lerp(cx(i), cx(i + 1), ease(seg(local, 1.0, 1.6)));
    g += Dot(x, 196, { r: 5 }) + T(x, 222, "Rs 5,000", { mono: true, size: 11, fill: C.acc });
    g += Tag(15, 60, `Step ${i + 1} of 6`) + T(15, 90, caps[i], { anchor: "start", size: 18, weight: 600 });
    return { cap: "Follow one deposit through every system you'll be responsible for.", svg: svg(g, 250) };
  });

  /* =================== DAY 1 · NETWORKING =================== */

  S["d1-networking:n1"] = el => scene(el, 6.5, t => {
    const pcs = [[80, 85], [150, 85], [220, 85]], sw = [150, 155], rt = [150, 225], ho = [525, 145];
    let g = R(28, 48, 244, 222, { dash: "5 5", stroke: C.mute, fill: "none" }) + Tag(40, 66, "Branch LAN · Butwal");
    pcs.forEach(p => { g += L(p[0], p[1] + 15, sw[0], sw[1] - 15); });
    g += L(sw[0], sw[1] + 15, rt[0], rt[1] - 15);
    g += PL([[rt[0] + 40, rt[1]], [340, 225], [400, 145], [440, 145]], { stroke: C.mute, dash: "6 5" });
    g += `<ellipse cx="368" cy="190" rx="44" ry="22" fill="${C.paper}" stroke="${C.mute}" stroke-dasharray="3 4"/>` + T(368, 194, "WAN", { mono: true, size: 12, fill: C.mute, weight: 600 });
    const local = t < 2.8, a = local ? 0 : 1;
    pcs.forEach((p, i) => { g += Box(p[0] - 30, p[1] - 15, 60, 30, "PC " + (i + 1), { size: 11.5, hl: (local && (i === 0 || i === 2)) || (!local && i === 1) }); });
    g += Box(sw[0] - 40, sw[1] - 15, 80, 30, "Switch", { size: 12, hl: true });
    g += Box(rt[0] - 40, rt[1] - 15, 80, 30, "Router", { size: 12, hl: !local });
    g += Box(440, 115, 170, 60, "Head office", { sub: "core banking", hl: !local });
    const pos = local ? kf(t, [[0.2, pcs[0]], [1.2, sw], [2.4, pcs[2]]])
      : kf(t, [[2.9, pcs[1]], [3.5, sw], [4.1, rt], [5.6, ho]]);
    g += Dot(pos[0], pos[1], { halo: 1, r: 5 });
    return { cap: ["LAN — PC 1 to PC 3 inside the branch, through the switch", "WAN — PC 2 to head office, through the router and the WAN link"][a], svg: svg(g, 285) };
  });

  S["d1-networking:n2"] = el => scene(el, 9, t => {
    const A = [70, 75], B = [70, 215], SW = [215, 145], RT = [355, 145], FW = [480, 145], NET = [590, 145];
    const caps = [[0, "Switch — delivers inside the LAN, using MAC addresses"], [3, "Router — forwards to other networks, using IP addresses"], [6, "Firewall — blocks traffic its rules don't allow (here: an attack on port 3389)"]];
    const a = step(caps, t);
    let g = L(A[0] + 40, A[1], SW[0] - 40, SW[1]) + L(B[0] + 40, B[1], SW[0] - 40, SW[1]) + L(SW[0] + 40, SW[1], RT[0] - 40, RT[1]) + L(RT[0] + 40, RT[1], FW[0] - 40, FW[1]) + L(FW[0] + 40, FW[1], NET[0] - 32, NET[1]);
    g += Box(A[0] - 40, A[1] - 17, 80, 34, "PC A", { size: 12 }) + Box(B[0] - 40, B[1] - 17, 80, 34, "PC B", { size: 12, hl: a === 0 });
    g += Box(SW[0] - 40, SW[1] - 20, 80, 40, "Switch", { sub: "MAC", hl: a === 0, size: 12 }) + Box(RT[0] - 40, RT[1] - 20, 80, 40, "Router", { sub: "IP", hl: a === 1, size: 12 });
    g += Box(FW[0] - 40, FW[1] - 20, 80, 40, "Firewall", { sub: "rules", hl: a === 2, size: 12 });
    g += `<ellipse cx="${NET[0]}" cy="${NET[1]}" rx="34" ry="24" fill="${C.paper}" stroke="${C.ink}" stroke-width="1.25"/>` + T(NET[0], NET[1] + 4, "Internet", { size: 11.5, weight: 600 });
    if (a === 0) { const p = kf(t, [[0.3, A], [1.3, SW], [2.5, B]]); g += Dot(p[0], p[1], { halo: 1, r: 5 }); }
    if (a === 1) { const p = kf(t, [[3.3, A], [4.0, SW], [4.7, RT], [5.3, FW], [5.9, NET]]); g += Dot(p[0], p[1], { halo: 1, r: 5 }); }
    if (a === 2) {
      const p = kf(t, [[6.2, NET], [7.2, [FW[0] + 46, FW[1]]]]);
      g += Dot(p[0], p[1], { fill: C.bad, r: 5 }) + Pill(p[0] + 4, p[1] - 26, ":3389", { fill: C.bad });
      if (t > 7.2) g += Cross(FW[0] + 58, FW[1], 8) + T(FW[0], FW[1] + 44, "BLOCKED", { fill: C.bad, mono: true, size: 11, weight: 700, ls: 1.5 });
    }
    return { cap: caps[a][1], svg: svg(g, 270) };
  });

  function ipInfo(ip) {
    const m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*$/.exec(ip);
    if (!m) return null;
    const o = m.slice(1).map(Number); if (o.some(x => x > 255)) return null;
    let kind, note, col = C.ink;
    if (o[0] === 10) { kind = "Private"; note = "10.0.0.0/8 — used inside organisations, not on the internet"; col = C.good; }
    else if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) { kind = "Private"; note = "172.16.0.0/12 — used inside organisations"; col = C.good; }
    else if (o[0] === 192 && o[1] === 168) { kind = "Private"; note = "192.168.0.0/16 — home & office networks"; col = C.good; }
    else if (o[0] === 169 && o[1] === 254) { kind = "APIPA"; note = "169.254.x.x — DHCP failed, so the PC gave itself this address"; col = C.bad; }
    else if (o[0] === 127) { kind = "Loopback"; note = "127.x.x.x — means 'this computer itself'"; col = C.mute; }
    else { kind = "Public"; note = "Reachable on the internet — must be protected by a firewall"; col = C.acc; }
    return { o, kind, note, col };
  }
  S["d1-networking:n3"] = el => scene(el, 1, (t, st) => {
    const info = ipInfo(st.ip);
    let g = Tag(40, 40, "IPv4 = 32 bits = 4 numbers × 8 bits");
    if (!info) return { cap: "Type an IPv4 address like 192.168.1.25", svg: svg(g + T(320, 150, "Not a valid IPv4 address", { fill: C.bad, size: 18, weight: 600 }), 260) };
    info.o.forEach((n, i) => {
      const x = 40 + i * 145;
      g += R(x, 62, 125, 64, { fill: C.soft, stroke: C.soft }) + T(x + 62, 106, n, { size: 30, weight: 700, mono: true });
      g += T(x + 62, 148, n.toString(2).padStart(8, "0"), { size: 14, mono: true, fill: C.mute, ls: 2 });
      if (i < 3) g += T(x + 135, 106, ".", { size: 30, weight: 700 });
    });
    g += R(40, 178, 560, 62, { fill: C.paper, stroke: info.col, sw: 1.75 }) + T(60, 204, info.kind.toUpperCase(), { anchor: "start", mono: true, weight: 700, fill: info.col, ls: 1.5, size: 13 });
    g += T(60, 226, info.note, { anchor: "start", size: 13 });
    return { cap: "Try the examples — then type your own PC's address from ipconfig.", svg: svg(g, 260) };
  }, {
    noBar: 1, state: { ip: "192.168.1.25" },
    controls: `<input class="viz-input" value="192.168.1.25" spellcheck="false" aria-label="IP address">` +
      ["10.1.5.23", "172.20.0.4", "8.8.8.8", "169.254.37.112", "127.0.0.1"].map(x => `<button class="seg" data-ip="${x}">${x}</button>`).join(""),
    bind: (el, st) => {
      const inp = el.querySelector(".viz-input");
      inp.oninput = () => (st.ip = inp.value);
      el.querySelector(".viz-ctrl").addEventListener("click", e => { const b = e.target.closest("[data-ip]"); if (b) { st.ip = inp.value = b.dataset.ip; } });
    },
  });

  S["d1-networking:n4"] = el => scene(el, 1, (t, st) => {
    const p = +st.p, mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
    const base = ((10 << 24) | (1 << 16) | (5 << 8) | 0) >>> 0, net = (base & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    const dq = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join(".");
    const hosts = p >= 31 ? 0 : 2 ** (32 - p) - 2;
    let g = Tag(40, 36, `/${p} = ${p} network bits + ${32 - p} host bits`);
    for (let i = 0; i < 32; i++) {
      const x = 40 + i * 17.5 + Math.floor(i / 8) * 4, isNet = i < p;
      g += R(x, 50, 14, 34, { rx: 3, fill: isNet ? C.ink : C.accS, stroke: isNet ? C.ink : C.acc, sw: 1 });
    }
    g += T(40, 104, "network", { anchor: "start", size: 11, mono: true }) + T(600, 104, "hosts", { anchor: "end", size: 11, mono: true, fill: C.acc });
    const rows = [["Subnet mask", dq(mask)], ["Usable devices", hosts.toLocaleString()], ["Network (example)", dq(net)], ["First – last usable", hosts ? dq(net + 1) + " – " + dq(bc - 1) : "—"], ["Broadcast", dq(bc)]];
    rows.forEach(([k, v], i) => { g += T(40, 140 + i * 26, k, { anchor: "start", size: 13, fill: C.mute }) + T(250, 140 + i * 26, v, { anchor: "start", size: 14, mono: true, weight: 600, fill: i === 1 ? C.acc : C.ink }); });
    return { cap: p === 24 ? "/24 — the classic branch LAN: 254 devices." : `Drag the slider. Fewer network bits = more devices per subnet.`, svg: svg(g, 270) };
  }, {
    noBar: 1, state: { p: "24" },
    controls: `<span class="ctrl-label">Prefix</span><input class="viz-range" type="range" min="16" max="30" value="24" aria-label="Prefix length"><span class="ctrl-val">/24</span>`,
    bind: (el, st) => { const r = el.querySelector(".viz-range"), v = el.querySelector(".ctrl-val"); r.oninput = () => { st.p = r.value; v.textContent = "/" + r.value; }; },
  });

  S["d1-networking:n5"] = el => scene(el, 8, t => {
    const BR = [95, 145], RS = [325, 65], AU = [325, 225], WS = [550, 145];
    const steps = [[0, "Browser asks the resolver: what is gblbs.com.np?", BR, RS, "gblbs.com.np ?"], [1.6, "The resolver asks the authoritative DNS server", RS, AU, "gblbs.com.np ?"],
      [3.2, "DNS answers with the IP address", AU, RS, "203.0.113.10"], [4.8, "The resolver passes the IP back to the browser", RS, BR, "203.0.113.10"], [6.2, "Now the browser connects to that IP on port 443", BR, WS, "connect :443"]];
    const a = step(steps, t), s = steps[a], end = steps[a + 1]?.[0] ?? 8;
    const p = ease(seg(t, s[0] + 0.2, end - 0.2));
    let g = L(BR[0] + 55, BR[1] - 12, RS[0] - 60, RS[1] + 10) + L(RS[0], RS[1] + 25, AU[0], AU[1] - 25) + L(BR[0] + 55, BR[1], WS[0] - 60, WS[1], { dash: a === 4 ? "" : "4 5", stroke: a === 4 ? C.acc : C.line });
    g += Box(BR[0] - 55, BR[1] - 25, 110, 50, "Browser", { sub: "your PC", hl: s[2] === BR || s[3] === BR }) + Box(RS[0] - 60, RS[1] - 25, 120, 50, "DNS resolver", { sub: "ISP / office", hl: s[2] === RS || s[3] === RS });
    g += Box(AU[0] - 60, AU[1] - 25, 120, 50, "Authoritative", { sub: "DNS for .com.np", hl: s[2] === AU || s[3] === AU }) + Box(WS[0] - 60, WS[1] - 25, 120, 50, "Web server", { sub: "203.0.113.10", hl: a === 4 });
    const x = lerp(s[2][0], s[3][0], p), y = lerp(s[2][1], s[3][1], p);
    g += Pill(x, y - 34, s[4], { fill: a >= 2 && a <= 3 ? C.acc : C.ink }) + Dot(x, y, { r: 4.5, fill: a >= 2 && a <= 3 ? C.acc : C.ink });
    g += T(320, 290, "203.0.113.10 is an example address", { size: 10.5, fill: C.mute, mono: true });
    return { cap: `${a + 1}/5 · ${s[1]}`, svg: svg(g, 300) };
  });

  S["d1-networking:n6"] = el => scene(el, 7.5, (t, st) => {
    const udp = st.mode === "udp", CX = 170, SX = 470;
    let g = L(CX, 60, CX, 288, { stroke: C.ink, sw: 1.25 }) + L(SX, 60, SX, 288, { stroke: C.ink, sw: 1.25 });
    g += Box(CX - 55, 22, 110, 34, "Client", { size: 12.5 }) + Box(SX - 55, 22, 110, 34, "Server", { size: 12.5 });
    let cap;
    if (!udp) {
      const msgs = [["SYN", 1, "Client: can we talk?"], ["SYN-ACK", -1, "Server: yes — can you hear me?"], ["ACK", 1, "Client: yes. Connection open."], ["DATA", 1, "Data is sent…"], ["ACK", -1, "…and every piece is confirmed. Lost data is re-sent."]];
      const k = Math.min(4, Math.floor(t / 1.4));
      msgs.forEach(([m, dir, c], i) => {
        if (i > k) return;
        const y0 = 75 + i * 42, y1 = y0 + 30, p = i < k ? 1 : ease(seg(t - i * 1.4, 0, 1));
        const x0 = dir > 0 ? CX : SX, x1 = dir > 0 ? SX : CX;
        const col = i <= 2 ? C.acc : C.ink;
        g += L(x0, y0, lerp(x0, x1, p), lerp(y0, y1, p), { stroke: col, sw: 1.75, arrow: p > .97 ? 1 : 0 });
        g += T((CX + SX) / 2, (y0 + y1) / 2 - 6, m, { mono: true, size: 12, weight: 700, fill: col, op: clamp(p * 2) });
      });
      g += Tag(495, 120, "3-way handshake", { fill: C.acc }) + L(490, 75, 490, 190, { stroke: C.acc, sw: 1 });
      cap = msgs[k][2];
    } else {
      for (let i = 0; i < 6; i++) {
        const t0 = i * 0.9; if (t < t0) continue;
        const y0 = 75 + i * 36, lost = i === 3, p = ease(seg(t, t0, t0 + 1)), pe = lost ? Math.min(p, .5) : p;
        g += L(CX, y0, lerp(CX, SX, pe), lerp(y0, y0 + 26, pe), { stroke: lost ? C.bad : C.ink, sw: 1.75, arrow: !lost && p > .97 ? 1 : 0 });
        g += T(CX - 12, y0 + 4, "pkt " + (i + 1), { anchor: "end", mono: true, size: 11, fill: lost ? C.bad : C.mute });
        if (lost && p >= .5) g += Cross(lerp(CX, SX, .5), y0 + 13, 7);
      }
      cap = t < 3.2 ? "UDP just sends — no handshake, no confirmation" : "Packet 4 is lost and nobody re-sends it. Fine for a live video call, not for a bank transfer.";
    }
    return { cap, svg: svg(g, 300) };
  }, {
    state: { mode: "tcp" }, controls: btns("mode", [["tcp", "TCP"], ["udp", "UDP"]], "tcp"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d1-networking:n7"] = el => scene(el, 10.5, t => {
    const names = ["Physical", "Data link", "Network", "Transport", "Session", "Presentation", "Application"];
    const notes = { 7: "Application — your data, e.g. an HTTP request", 6: "Presentation — format and encryption", 5: "Session — keeps the conversation open", 4: "Transport — TCP adds ports and sequence numbers", 3: "Network — IP adds source and destination addresses", 2: "Data link — MAC addresses for the next hop", 1: "Physical — bits on the cable or Wi-Fi" };
    const rowY = l => 270 - l * 32;            // layer 1 at bottom
    let layer, side, px, cap;
    if (t < 4.9) { layer = 7 - Math.floor(t / 0.7); side = 0; px = 260; }
    else if (t < 6.1) { layer = 1; side = 1; px = lerp(260, 380, ease(seg(t, 4.9, 6.1))); }
    else { layer = Math.min(7, 1 + Math.floor((t - 6.1) / 0.6)); side = 2; px = 380; }
    cap = side === 1 ? "The bits cross the wire to the receiver" : side === 0 ? `Sending · ${notes[layer]}` : `Receiving · unwrap in reverse · ${notes[layer]}`;
    let g = Tag(30, 22, "Sender") + Tag(610, 22, "Receiver", { anchor: "end" });
    for (let l = 1; l <= 7; l++) {
      const y = rowY(l) - 12, onS = side === 0 && l === layer, onR = side === 2 && l === layer;
      g += R(30, y, 150, 26, { rx: 5, fill: onS ? C.accS : C.soft, stroke: onS ? C.acc : C.soft }) + T(42, y + 17, `${l}  ${names[l - 1]}`, { anchor: "start", size: 12, mono: true, fill: onS ? C.acc : C.ink });
      g += R(460, y, 150, 26, { rx: 5, fill: onR ? C.accS : C.soft, stroke: onR ? C.acc : C.soft }) + T(598, y + 17, `${names[l - 1]}  ${l}`, { anchor: "end", size: 12, mono: true, fill: onR ? C.acc : C.ink });
    }
    const py = side === 1 ? rowY(1) : side === 0 ? lerp(rowY(Math.min(7, layer + 1)), rowY(layer), ease(seg(t % 0.7, 0, .35))) : lerp(rowY(Math.max(1, layer - 1)), rowY(layer), ease(seg((t - 6.1) % 0.6, 0, .3)));
    const hdr = [["MAC", 2], ["IP", 3], ["TCP", 4]].filter(([, lv]) => layer <= lv);
    const parts = [...hdr.map(h => [h[0], 34, C.ink]), ["DATA", 46, C.acc]];
    const W = parts.reduce((s, p) => s + p[1], 0); let x = px - W / 2;
    parts.forEach(([n, w, c]) => { g += R(x, py - 11, w - 2, 22, { rx: 3, fill: c, stroke: c }) + T(x + (w - 2) / 2, py + 4, n, { size: 10, mono: true, fill: "#fff", weight: 700 }); x += w; });
    g += L(180, rowY(1) + 18, 460, rowY(1) + 18, { stroke: C.line, dash: "2 4" });
    return { cap, svg: svg(g, 290) };
  });

  S["d1-networking:n8"] = el => scene(el, 5.5, (t, st) => {
    const sec = st.mode === "https", msg = "PIN=4321", enc = "9f$Kq!2x#Lw";
    const p = ease(seg(t, 0.4, 3.6)), x = lerp(150, 490, p);
    let g = L(150, 130, 490, 130, { stroke: sec ? C.good : C.mute, sw: sec ? 2.5 : 1.5 });
    if (sec) g += Lock(320, 108, C.good) + T(320, 92, "TLS", { mono: true, size: 11, weight: 700, fill: C.good });
    g += Box(40, 100, 110, 60, "Mobile app", { sub: "customer" }) + Box(490, 100, 110, 60, "Bank server", { sub: sec ? "HTTPS :443" : "HTTP :80" });
    g += L(320, 130, 320, 205, { stroke: C.bad, dash: "3 4" }) + Box(255, 205, 130, 44, "Attacker", { sub: "same café Wi-Fi", bad: 1, size: 12.5 });
    if (t > 0.4 && t < 3.8) g += Pill(x, 130, sec ? enc : msg, { fill: sec ? C.good : C.ink });
    if (t >= 2.1) {
      g += R(405, 205, 200, 44, { fill: sec ? C.goodS : C.badS, stroke: sec ? C.good : C.bad }) + Tag(417, 222, "Attacker sees", { fill: sec ? C.good : C.bad });
      g += T(417, 240, sec ? enc + "  (useless)" : msg, { anchor: "start", mono: true, size: 13, weight: 700, fill: sec ? C.good : C.bad });
    }
    return { cap: sec ? "HTTPS: TLS encrypts the data, proves the server's identity and detects tampering." : "HTTP: anyone on the network path can read the PIN in plain text.", svg: svg(g, 270) };
  }, {
    state: { mode: "http" }, controls: btns("mode", [["http", "HTTP"], ["https", "HTTPS"]], "http"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d1-networking:n9"] = el => scene(el, 4, (t, st) => {
    const cut = st.cut === "1";
    const branches = [60, 135, 210], HO = [345, 135], BK = [215, 262];
    let g = "";
    branches.forEach((y, i) => {
      const prim = [[140, y], [280, HO[1]]], back = [[140, y + 10], [BK[0] - 45, BK[1]], [BK[0] + 45, BK[1]], [HO[0], HO[1] + 32]];
      g += PL(prim, { stroke: cut ? C.bad : C.ink, dash: cut ? "4 4" : "", sw: 1.5 }) + PL(back, { stroke: cut ? C.acc : C.line, dash: cut ? "" : "4 5", sw: cut ? 1.75 : 1.25 });
      if (cut) g += Cross(210, lerp(y, HO[1], .5), 6);
      g += Box(30, y - 18, 110, 36, "Branch " + "ABC"[i], { size: 12 });
      const p = ((t + i * 0.6) % 2) / 2;
      const [x, yy] = cut ? along(back, p) : along(prim, p);
      g += Dot(x, yy, { r: 4.5, fill: cut ? C.acc : C.ink });
    });
    g += Box(BK[0] - 45, BK[1] - 15, 90, 30, "Backup 4G", { size: 11.5, hl: cut });
    g += Box(280, 100, 130, 70, "Head office", { sub: "data centre" });
    g += Box(480, 30, 130, 40, "DR site", { size: 12 }) + L(410, 120, 480, 55, { stroke: C.mute, dash: "4 4" });
    g += Box(480, 115, 130, 40, "Firewall · DMZ", { size: 12 }) + L(410, 135, 480, 135, { stroke: C.ink });
    g += Box(480, 205, 130, 40, "Internet", { sub: "mobile app users", size: 12 }) + L(545, 205, 545, 157, { stroke: C.ink, arrow: 1 });
    const q = (t % 2) / 2; g += Dot(545, lerp(205, 157, q), { r: 3.5, fill: C.mute });
    g += Tag(30, 24, cut ? "Primary link down · backup 4G + VPN" : "Primary link · MPLS / leased line", { fill: cut ? C.acc : C.mute });
    return { cap: cut ? "Primary link cut — branches fail over to the backup 4G link through an encrypted VPN tunnel." : "Branches reach head office over the primary WAN link. Internet traffic enters only through the firewall and DMZ.", svg: svg(g, 290) };
  }, {
    state: { cut: "0" }, controls: btns("cut", [["0", "Normal"], ["1", "Cut the primary link"]], "0"),
    bind: (el, st) => segBind(el, "cut", st, "cut"),
  });

  S["d1-networking:n10"] = el => scene(el, 7.5, (t, st) => {
    const steps = ["Power & cables", "IP address · ipconfig", "Gateway · ping 10.1.5.1", "Head office · ping 10.0.0.10", "DNS · nslookup", "Application"];
    const sc = {
      switch: { fail: 0, out: ["Switch lights: OFF"], fix: "Physical layer — the switch has no power. Plug it back in." },
      fibre: { fail: 3, out: ["Lights on, cables in", "IPv4 10.1.5.23  gw 10.1.5.1", "Reply from 10.1.5.1  1 ms", "Request timed out."], fix: "LAN is fine, the WAN link is down. Call the ISP and fail over to the backup link." },
      dns: { fail: 4, out: ["Lights on, cables in", "IPv4 10.1.5.23  gw 10.1.5.1", "Reply from 10.1.5.1  1 ms", "Reply from 10.0.0.10  18 ms", "DNS request timed out."], fix: "Network works, name lookup doesn't. Fix or restart the DNS server." },
    }[st.sc];
    const k = Math.min(sc.fail, Math.floor(t / 1.1));
    const done = t >= sc.fail * 1.1 + 1.1;
    let g = Tag(40, 30, "Troubleshoot bottom-up");
    steps.forEach((s, i) => {
      const y = 250 - i * 38, state = i < k || (i === k && done) ? (i === sc.fail ? "fail" : "ok") : i === k ? "run" : "wait";
      g += R(40, y - 15, 250, 30, { rx: 6, fill: state === "fail" ? C.badS : state === "run" ? C.accS : C.paper, stroke: state === "fail" ? C.bad : state === "run" ? C.acc : state === "ok" ? C.ink : C.line });
      g += T(56, y + 4.5, `${i + 1}  ${s}`, { anchor: "start", size: 12.5, mono: true, fill: state === "wait" ? C.mute : C.ink });
      if (state === "ok") g += Check(270, y); if (state === "fail") g += Cross(270, y, 5);
    });
    let term = "";
    sc.out.slice(0, k + 1).forEach((line, i) => { const isLast = i === k; term += T(338, 70 + i * 22, "> " + line, { anchor: "start", mono: true, size: 12, fill: isLast && done && i === sc.fail ? "#ff8f84" : "#9ef0bf" }); });
    g += R(320, 40, 290, 220, { rx: 8, fill: "#111", stroke: "#111" }) + term;
    if (done) g += T(338, 240, "Found it.", { anchor: "start", mono: true, size: 12, fill: "#fff", weight: 700 });
    return { cap: done ? sc.fix : "Checking each layer from the bottom up…", svg: svg(g, 280) };
  }, {
    once: 1, state: { sc: "fibre" }, controls: btns("sc", [["switch", "Switch unplugged"], ["fibre", "Fibre cut"], ["dns", "DNS server down"]], "fibre"),
    bind: (el, st, restart) => segBind(el, "sc", st, "sc", restart),
  });

  /* =================== DAY 2 · MICROECONOMICS =================== */

  S["d2-microeconomics:e1"] = el => scene(el, 6, (t, st) => {
    const credit = st.flow === "credit";
    const HH = [125, 87], FM = [515, 87], MFI = [320, 232];
    let g = Tag(40, 32, credit ? "Credit & savings flow" : "Circular flow · households ↔ firms");
    g += L(205, 76, 435, 76, { stroke: credit ? C.line : C.ink, arrow: 1 }) + L(435, 98, 205, 98, { stroke: credit ? C.line : C.acc, arrow: 1 });
    g += L(125, 115, 235, 224, { stroke: credit ? C.good : C.line, dash: credit ? "" : "4 4", arrow: 1 });
    g += L(405, 224, 515, 115, { stroke: credit ? C.acc : C.line, dash: credit ? "" : "4 4", arrow: 1 });
    g += T(320, 64, "Labour & spending", { size: 11, fill: credit ? C.mute : C.ink, mono: true });
    g += T(320, 118, "Wages & goods", { size: 11, fill: credit ? C.mute : C.acc, mono: true });
    g += T(156, 184, "Savings", { size: 11, fill: credit ? C.good : C.mute, mono: true });
    g += T(484, 184, "Micro-loans", { size: 11, fill: credit ? C.acc : C.mute, mono: true });
    g += Box(45, 60, 160, 54, "Households", { sub: "labour · savings", hl: !credit });
    g += Box(435, 60, 160, 54, "Local businesses", { sub: "shops · dairy · farms", hl: !credit });
    g += Box(235, 205, 170, 54, "MFI / Bank", { sub: "channels savings → loans", hl: credit });
    const p1 = (t % 3) / 3, p2 = ((t + 1.5) % 3) / 3;
    if (!credit) {
      g += Dot(lerp(205, 435, p1), 76, { r: 5, fill: C.ink }) + Dot(lerp(435, 205, p2), 98, { r: 5, fill: C.acc });
    } else {
      g += Dot(lerp(125, 235, p1), lerp(115, 224, p1), { r: 5, fill: C.good }) + Dot(lerp(405, 515, p2), lerp(224, 115, p2), { r: 5, fill: C.acc });
    }
    return { cap: credit ? "MFIs sit in the middle: turning small household savings and wholesale capital into productive micro-loans." : "Households supply labour and buy goods; local businesses pay wages and produce goods.", svg: svg(g, 285) };
  }, {
    state: { flow: "real" }, controls: btns("flow", [["real", "Goods & Wages"], ["credit", "Savings & Loans"]], "real"),
    bind: (el, st) => segBind(el, "flow", st, "flow"),
  });

  S["d2-microeconomics:e2"] = el => scene(el, 1, (t, st) => {
    const xVal = +st.x, tech = st.tech === "1", scale = tech ? 1.22 : 1;
    const ox = 72, oy = 235, W = 240, H = 175;
    const yVal = Math.sqrt(Math.max(0, 1 - (xVal / 10) ** 2)) * 10;
    const sx = xVal * scale, sy = yVal * scale;
    const px = v => ox + (v / 12.5) * W, py = v => oy - (v / 12.5) * H;
    let ptsBase = [], ptsTech = [];
    for (let i = 0; i <= 20; i++) {
      const u = (i / 20) * 10, v = Math.sqrt(Math.max(0, 1 - (u / 10) ** 2)) * 10;
      ptsBase.push([px(u).toFixed(1), py(v).toFixed(1)]);
      ptsTech.push([px(u * 1.22).toFixed(1), py(v * 1.22).toFixed(1)]);
    }
    const oc = xVal < 9.5 ? ((yVal - Math.sqrt(Math.max(0, 1 - ((xVal + 1) / 10) ** 2)) * 10) * scale).toFixed(1) : "—";
    let g = Tag(40, 30, "Production Possibility Frontier (PPF)");
    g += L(ox, oy, ox + W + 15, oy, { stroke: C.ink, arrow: 1 }) + L(ox, oy, ox, oy - H - 15, { stroke: C.ink, arrow: 1 });
    g += T(ox + W / 2, oy + 26, "Dairy buffaloes (capital A)", { size: 11.5, fill: C.mute });
    g += T(ox - 10, oy - H - 20, "Tailoring machines", { anchor: "start", size: 11.5, fill: C.mute });
    g += PL(ptsBase, { stroke: tech ? C.line : C.ink, sw: 2, dash: tech ? "4 4" : "" });
    if (tech) g += PL(ptsTech, { stroke: C.good, sw: 2.2 });
    const cx = px(sx), cy = py(sy);
    g += L(cx, oy, cx, cy, { stroke: C.line, dash: "3 3" }) + L(ox, cy, cx, cy, { stroke: C.line, dash: "3 3" });
    g += Dot(cx, cy, { r: 6, fill: tech ? C.good : C.acc, halo: 1 });
    g += Dot(px(3.5), py(4.0), { r: 4.5, fill: C.mute }) + T(px(3.5) + 8, py(4.0) + 4, "inefficient", { anchor: "start", size: 10.5, fill: C.mute, mono: true });
    g += R(360, 56, 245, 185, { fill: C.soft, stroke: C.line });
    g += Tag(378, 80, tech ? "With tech & training (+22%)" : "Fixed budget · trade-off", { fill: tech ? C.good : C.acc });
    g += T(378, 114, `Buffaloes: ${sx.toFixed(1)}`, { anchor: "start", size: 16, weight: 700, mono: true });
    g += T(378, 144, `Machines:  ${sy.toFixed(1)}`, { anchor: "start", size: 16, weight: 700, mono: true });
    g += T(378, 182, "Opportunity cost (+1 buffalo):", { anchor: "start", size: 11.5, fill: C.mute });
    g += T(378, 206, oc === "—" ? "At maximum" : `${oc} machines given up`, { anchor: "start", size: 14, weight: 700, fill: C.acc });
    return { cap: "Drag the trade-off slider. Moving along the curve gives up one good to get more of the other; technology shifts the whole curve out.", svg: svg(g, 275) };
  }, {
    noBar: 1, state: { x: "6", tech: "0" },
    controls: `<span class="ctrl-label">Choice</span><input class="viz-range" type="range" min="0" max="10" step="0.5" value="6" aria-label="Trade-off slider">` + btns("tech", [["0", "Fixed budget"], ["1", "Add tech / credit"]], "0"),
    bind: (el, st) => {
      el.querySelector(".viz-range").oninput = e => (st.x = e.target.value);
      segBind(el, "tech", st, "tech");
    },
  });

  S["d2-microeconomics:e3"] = el => scene(el, 1, (t, st) => {
    const P = +st.p, dSh = st.dem === "hi" ? 4 : 0, sSh = st.sup === "it" ? 4 : 0;
    const Qd = clamp(22 + dSh - 0.8 * P, 0, 26), Qs = clamp(-2 + sSh + 0.8 * P, 0, 26);
    const Peq = (24 + dSh - sSh) / 1.6, Qeq = 22 + dSh - 0.8 * Peq;
    const ox = 65, oy = 232, W = 260, H = 175;
    const px = q => ox + (q / 25) * W, py = p => oy - ((p - 4) / 22) * H;
    let g = Tag(40, 28, "Supply, demand & interest rate cap");
    g += L(ox, oy, ox + W + 10, oy, { stroke: C.ink, arrow: 1 }) + L(ox, oy, ox, oy - H - 12, { stroke: C.ink, arrow: 1 });
    g += T(ox + W / 2, oy + 24, "Quantity of loans (Q)", { size: 11, fill: C.mute });
    g += T(ox - 8, oy - H - 16, "Interest % (P)", { anchor: "start", size: 11, fill: C.mute });
    const d1 = [clamp(22 + dSh - 0.8 * 25, 0, 25), 25], d2 = [clamp(22 + dSh - 0.8 * 5, 0, 25), 5];
    const s1 = [clamp(-2 + sSh + 0.8 * 5, 0, 25), 5], s2 = [clamp(-2 + sSh + 0.8 * 25, 0, 25), 25];
    g += L(px(d1[0]), py(d1[1]), px(d2[0]), py(d2[1]), { stroke: C.ink, sw: 2 }) + T(px(d2[0]) - 6, py(d2[1]) - 6, "D", { weight: 700, size: 12 });
    g += L(px(s1[0]), py(s1[1]), px(s2[0]), py(s2[1]), { stroke: C.acc, sw: 2 }) + T(px(s2[0]) - 6, py(s2[1]) - 6, "S", { weight: 700, size: 12, fill: C.acc });
    g += Dot(px(Qeq), py(Peq), { r: 4, fill: C.good });
    const yp = py(P), diff = Qs - Qd;
    g += L(ox, yp, ox + W, yp, { stroke: Math.abs(diff) < 0.8 ? C.good : C.bad, dash: "4 4", sw: 1.5 });
    g += Dot(px(Qd), yp, { r: 5.5, fill: C.ink }) + Dot(px(Qs), yp, { r: 5.5, fill: C.acc });
    const status = Math.abs(diff) < 0.8 ? ["EQUILIBRIUM", C.good, "Market clears cleanly"] : diff < 0 ? ["SHORTAGE", C.bad, `${(Qd - Qs).toFixed(1)} unmet demand`] : ["SURPLUS", C.acc, `${(Qs - Qd).toFixed(1)} idle funds`];
    g += R(360, 48, 245, 194, { fill: C.soft, stroke: status[1], sw: 1.5 });
    g += Tag(378, 72, status[0], { fill: status[1] });
    g += T(378, 102, `Rate / Price: ${P}%`, { anchor: "start", size: 17, weight: 700, mono: true });
    g += T(378, 128, `Equilibrium: ${Peq.toFixed(1)}%`, { anchor: "start", size: 12, fill: C.mute, mono: true });
    g += T(378, 158, `Demanded (Qd): ${Qd.toFixed(1)}`, { anchor: "start", size: 14, weight: 600 });
    g += T(378, 182, `Supplied (Qs): ${Qs.toFixed(1)}`, { anchor: "start", size: 14, weight: 600, fill: C.acc });
    g += T(378, 214, status[2], { anchor: "start", size: 13, weight: 700, fill: status[1] });
    return { cap: "Try Price = 12% (cap below equilibrium -> shortage), then click 'Low-cost IT' to shift Supply right and cure the shortage!", svg: svg(g, 270) };
  }, {
    noBar: 1, state: { p: "15", dem: "norm", sup: "norm" },
    controls: `<span class="ctrl-label">Rate</span><input class="viz-range" type="range" min="6" max="24" step="1" value="15" aria-label="Interest rate">` +
      btns("dem", [["norm", "Normal demand"], ["hi", "High demand"]], "norm") +
      btns("sup", [["norm", "Paper ops"], ["it", "Low-cost IT (S→)"]], "norm"),
    bind: (el, st) => {
      el.querySelector(".viz-range").oninput = e => (st.p = e.target.value);
      segBind(el, "dem", st, "dem");
      segBind(el, "sup", st, "sup");
    },
  });

  S["d2-microeconomics:e4"] = el => scene(el, 1, (t, st) => {
    const elastic = st.kind === "el", P = +st.p;
    const Q = elastic ? clamp(120 - 2.1 * P, 5, 100) : clamp(75 - 0.35 * P, 10, 100);
    const rev = Math.round(P * Q);
    const ox = 65, oy = 232, W = 250, H = 175;
    const px = q => ox + (q / 105) * W, py = p => oy - (p / 55) * H;
    let g = Tag(40, 28, elastic ? "Elastic demand (many substitutes)" : "Inelastic demand (necessity)");
    g += R(ox, py(P), px(Q) - ox, oy - py(P), { fill: elastic ? C.accS : C.goodS, stroke: "none", rx: 0 });
    g += L(ox, oy, ox + W + 10, oy, { stroke: C.ink, arrow: 1 }) + L(ox, oy, ox, oy - H - 12, { stroke: C.ink, arrow: 1 });
    const qTop = elastic ? clamp(120 - 2.1 * 50, 5, 100) : clamp(75 - 0.35 * 50, 10, 100);
    const qBot = elastic ? clamp(120 - 2.1 * 10, 5, 100) : clamp(75 - 0.35 * 10, 10, 100);
    g += L(px(qTop), py(50), px(qBot), py(10), { stroke: C.ink, sw: 2.2 });
    g += Dot(px(Q), py(P), { r: 6, fill: elastic ? C.acc : C.good, halo: 1 });
    g += T(ox + W / 2, oy + 24, "Quantity (Q)", { size: 11, fill: C.mute });
    g += T(ox - 8, oy - H - 16, "Price (P)", { anchor: "start", size: 11, fill: C.mute });
    g += R(360, 52, 245, 182, { fill: C.soft, stroke: C.line });
    g += Tag(378, 76, "Revenue = Price × Quantity");
    g += T(378, 110, `Price: Rs. ${P}`, { anchor: "start", size: 16, weight: 700, mono: true });
    g += T(378, 136, `Quantity: ${Math.round(Q)}`, { anchor: "start", size: 16, weight: 700, mono: true });
    g += T(378, 174, `Total Revenue: Rs. ${rev.toLocaleString()}`, { anchor: "start", size: 17, weight: 700, fill: elastic ? C.acc : C.good });
    g += T(378, 206, elastic ? "Higher price → revenue drops!" : "Higher price → revenue rises", { anchor: "start", size: 12.5, fill: C.mute });
    return { cap: "Slide the Price up and down: on elastic wallet fees, raising price drives customers away and cuts total revenue.", svg: svg(g, 270) };
  }, {
    noBar: 1, state: { kind: "el", p: "25" },
    controls: btns("kind", [["in", "Inelastic (Essential)"], ["el", "Elastic (Wallet fee)"]], "el") +
      `<span class="ctrl-label">Price</span><input class="viz-range" type="range" min="10" max="50" step="2" value="25" aria-label="Price">`,
    bind: (el, st) => {
      segBind(el, "kind", st, "kind");
      el.querySelector(".viz-range").oninput = e => (st.p = e.target.value);
    },
  });

  S["d2-microeconomics:e5"] = el => scene(el, 1, (t, st) => {
    const n = +st.n; // members in thousands: 10..200
    const FC = 120, vcRate = 0.8, revRate = 2.0; // in Rs. lakh
    const TC = FC + vcRate * n, TR = revRate * n, profit = TR - TC;
    const unitCost = Math.round((TC * 100000) / (n * 1000));
    const beN = FC / (revRate - vcRate); // 100k
    const ox = 65, oy = 232, W = 255, H = 175;
    const px = k => ox + (k / 210) * W, py = v => oy - (v / 420) * H;
    let g = Tag(40, 28, "Economies of scale & break-even");
    g += L(ox, oy, ox + W + 10, oy, { stroke: C.ink, arrow: 1 }) + L(ox, oy, ox, oy - H - 12, { stroke: C.ink, arrow: 1 });
    g += L(px(0), py(FC), px(200), py(FC), { stroke: C.mute, dash: "5 4" }) + T(px(12), py(FC) - 6, "Fixed IT", { anchor: "start", size: 10.5, fill: C.mute, mono: true });
    g += L(px(0), py(FC), px(200), py(FC + vcRate * 200), { stroke: C.acc, sw: 2 }) + T(px(195), py(FC + vcRate * 200) - 6, "TC", { size: 11, fill: C.acc, weight: 700 });
    g += L(px(0), py(0), px(200), py(revRate * 200), { stroke: C.good, sw: 2 }) + T(px(195), py(revRate * 200) + 14, "TR", { size: 11, fill: C.good, weight: 700 });
    g += Dot(px(beN), py(revRate * beN), { r: 4.5, fill: C.ink });
    g += Dot(px(n), py(TR), { r: 5, fill: C.good }) + Dot(px(n), py(TC), { r: 5, fill: C.acc });
    g += T(ox + W / 2, oy + 24, "Members (thousands)", { size: 11, fill: C.mute });
    g += R(360, 48, 245, 192, { fill: C.soft, stroke: profit >= 0 ? C.good : C.bad, sw: 1.5 });
    g += Tag(378, 72, `${n},000 members`, { fill: profit >= 0 ? C.good : C.bad });
    g += T(378, 106, `Unit cost: Rs. ${unitCost} / member`, { anchor: "start", size: 15, weight: 700, mono: true });
    g += T(378, 134, `Total Cost: Rs. ${Math.round(TC)}L`, { anchor: "start", size: 13.5, fill: C.acc, mono: true });
    g += T(378, 158, `Total Rev:  Rs. ${Math.round(TR)}L`, { anchor: "start", size: 13.5, fill: C.good, mono: true });
    g += T(378, 198, profit >= 0 ? `Surplus: +Rs. ${Math.round(profit)}L` : `Loss: Rs. ${Math.round(profit)}L (below 100k BE)`, { anchor: "start", size: 14, weight: 700, fill: profit >= 0 ? C.good : C.bad });
    return { cap: "Drag Members from 20k to 200k: spreading fixed CBS cost drops unit cost per member from Rs. 680 down to Rs. 140!", svg: svg(g, 270) };
  }, {
    noBar: 1, state: { n: "120" },
    controls: `<span class="ctrl-label">Members</span><input class="viz-range" type="range" min="20" max="200" step="10" value="120" aria-label="Members in thousands">`,
    bind: (el, st) => { el.querySelector(".viz-range").oninput = e => (st.n = e.target.value); },
  });

  S["d2-microeconomics:e6"] = el => scene(el, 1, (t, st) => {
    const data = {
      perf: { title: "Perfect competition", sellers: 18, power: 10, barrier: 10, ex: "Vegetable haat bazaar — identical goods, pure price takers." },
      monoC: { title: "Monopolistic competition", sellers: 12, power: 38, barrier: 28, ex: "MFIs in Terai towns, tailors, tea shops — differentiated service." },
      olig: { title: "Oligopoly", sellers: 3, power: 75, barrier: 80, ex: "NTC / Ncell telecoms, big banks — few players watching rivals." },
      mono: { title: "Monopoly", sellers: 1, power: 95, barrier: 98, ex: "NEA electricity grid — single seller, regulated by government." },
    }[st.ms];
    let g = Tag(40, 32, "Market structures explorer");
    g += R(40, 52, 560, 195, { fill: C.card, stroke: C.ink, sw: 1.5 });
    g += T(64, 86, data.title, { anchor: "start", size: 22, weight: 700 });
    g += Tag(64, 118, "Number of sellers");
    for (let i = 0; i < data.sellers; i++) g += Dot(72 + i * 16, 138, { r: 5, fill: C.acc });
    g += Tag(340, 118, "Pricing power");
    g += R(340, 130, 220, 12, { rx: 6, fill: C.soft, stroke: C.line }) + R(340, 130, 220 * (data.power / 100), 12, { rx: 6, fill: C.ink, stroke: C.ink });
    g += Tag(340, 166, "Barriers to entry");
    g += R(340, 178, 220, 12, { rx: 6, fill: C.soft, stroke: C.line }) + R(340, 178, 220 * (data.barrier / 100), 12, { rx: 6, fill: C.acc, stroke: C.acc });
    g += T(64, 222, data.ex, { anchor: "start", size: 13.5, fill: C.ink2 });
    return { cap: "Click each market structure to compare seller count, pricing power and Nepal examples.", svg: svg(g, 265) };
  }, {
    noBar: 1, state: { ms: "monoC" },
    controls: btns("ms", [["perf", "Perfect"], ["monoC", "Monopolistic"], ["olig", "Oligopoly"], ["mono", "Monopoly"]], "monoC"),
    bind: (el, st) => segBind(el, "ms", st, "ms"),
  });

  S["d2-microeconomics:e7"] = el => scene(el, 7.5, (t, st) => {
    const mfi = st.mode === "mfi";
    const ph = t < 3.6 ? 0 : 1;
    let g = Tag(40, 30, mfi ? "Grameen group + CIB / IT screening" : "Solo bank (no local info)");
    g += Box(40, 62, 135, 52, "Safe borrower", { sub: "steady shop", hl: !mfi && ph === 0 ? false : true });
    g += Box(40, 160, 135, 52, "Risky borrower", { sub: "4 hidden debts", bad: true });
    g += Box(245, 110, 145, 56, mfi ? "Group + CIB" : "No checks", { sub: mfi ? "peer screen + API" : "high rate only", hl: mfi, bad: !mfi });
    g += Box(460, 110, 140, 56, ph === 0 ? "Approval" : "Outcome", { sub: ph === 0 ? "before loan" : "after loan", hl: mfi && ph === 1, bad: !mfi && ph === 1 });
    if (ph === 0) {
      const p = ease(seg(t, 0.3, 2.8));
      if (!mfi) {
        g += Dot(lerp(175, 460, p), lerp(186, 138, p), { r: 5.5, fill: C.bad, halo: 1 });
        if (t > 2.8) g += T(530, 190, "ADVERSE SELECTION", { fill: C.bad, mono: true, size: 11, weight: 700 });
      } else {
        g += Dot(lerp(175, 245, Math.min(1, p * 1.6)), lerp(186, 145, Math.min(1, p * 1.6)), { r: 5, fill: C.bad });
        if (p > 0.6) g += Cross(236, 152, 7);
        g += Dot(lerp(175, 460, p), lerp(88, 138, p), { r: 5.5, fill: C.good, halo: 1 });
        if (t > 2.8) g += Check(530, 186);
      }
    } else {
      const p = ease(seg(t, 3.8, 6.6));
      g += Pill(lerp(390, 530, p), 94, mfi ? "Weekly monitor + SMS" : "No monitoring", { fill: mfi ? C.good : C.bad });
      if (t > 5.8) g += T(530, 192, mfi ? "REPAID (no moral hazard)" : "DIVERTED (moral hazard)", { fill: mfi ? C.good : C.bad, mono: true, size: 11, weight: 700 });
    }
    return { cap: mfi ? ["1/2 · Before loan: peer group + CIB catches the risky multi-borrower.", "2/2 · After loan: weekly Centre + SMS alerts stop moral hazard."][ph] : ["1/2 · Adverse selection: risky borrowers crowd in when screening is weak.", "2/2 · Moral hazard: unmonitored cash gets diverted."][ph], svg: svg(g, 250) };
  }, {
    state: { mode: "mfi" }, controls: btns("mode", [["solo", "Solo bank (no checks)"], ["mfi", "Grameen + CIB / IT"]], "mfi"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d2-microeconomics:e8"] = el => scene(el, 5, (t, st) => {
    const dig = st.mode === "dig";
    const items = dig
      ? [["Fixed IT / CBS", 18, C.ink], ["Field officer time", 22, C.good], ["Errors & re-entry", 4, C.good], ["Default (CIB/AI)", 10, C.good]]
      : [["Fixed IT / CBS", 10, C.ink], ["Field paper & travel", 58, C.bad], ["Errors & re-entry", 24, C.bad], ["Default (blind)", 32, C.bad]];
    let g = Tag(40, 30, dig ? "Digital + AI unit economics (cost per loan)" : "Paper branch unit economics (cost per loan)");
    const total = items.reduce((s, x) => s + x[1], 0);
    items.forEach(([lbl, val, col], i) => {
      const y = 60 + i * 44;
      g += T(40, y + 18, lbl, { anchor: "start", size: 13.5, weight: 600 });
      g += R(225, y + 2, 260, 22, { rx: 6, fill: C.soft, stroke: C.line });
      g += R(225, y + 2, val * 3.8, 22, { rx: 6, fill: col, stroke: col });
      g += T(498, y + 18, `Rs. ${val * 25}`, { anchor: "start", size: 13, mono: true, weight: 700, fill: col });
    });
    g += R(40, 236, 560, 34, { fill: dig ? C.goodS : C.badS, stroke: dig ? C.good : C.bad });
    g += T(60, 258, `Total marginal cost / loan: Rs. ${(total * 25).toLocaleString()}`, { anchor: "start", size: 14, weight: 700, fill: dig ? C.good : C.bad });
    g += T(580, 258, dig ? "Viable inside 15% cap" : "Squeezed by 15% cap", { anchor: "end", size: 13, mono: true, weight: 700, fill: dig ? C.good : C.bad });
    return { cap: dig ? "Higher upfront IT investment cuts staff re-entry, errors and NPLs — slashing marginal cost per loan by more than half." : "Paper processes look cheap upfront, but high marginal staff time, errors and defaults kill margins.", svg: svg(g, 285) };
  }, {
    noBar: 1, state: { mode: "dig" }, controls: btns("mode", [["paper", "Paper branch"], ["dig", "Digital Tablet + AI"]], "dig"),
    bind: (el, st) => segBind(el, "mode", st, "mode"),
  });

  /* =================== DAY 2 · MICROFINANCE OPERATIONS =================== */

  S["d2-microfinance:mf1"] = el => scene(el, 1, (t, st) => {
    const mfi = st.kind === "mfi";
    const rows = mfi
      ? [["Regulator", "NRB Class 'D' (Laghubitta)"], ["Collateral", "Social collateral (5-member group)"], ["Typical loan", "Rs. 30,000 – 1,50,000"], ["Delivery", "Doorstep village Centre (Kendra)"], ["Repayment", "Small weekly / bi-weekly / monthly"]]
      : [["Regulator", "NRB Class 'A' Commercial Bank"], ["Collateral", "Land title (lalpurja) / building"], ["Typical loan", "Rs. 5,00,000 – 5,00,00,000+"], ["Delivery", "Town branch counter"], ["Repayment", "Monthly / quarterly"]];
    let g = Tag(40, 30, mfi ? "Grameen Microfinance Model" : "Traditional Commercial Bank");
    rows.forEach(([k, v], i) => {
      const y = 52 + i * 42;
      g += R(40, y, 560, 34, { rx: 7, fill: i === 1 && mfi ? C.accS : C.soft, stroke: i === 1 && mfi ? C.acc : C.line });
      g += T(58, y + 21, k, { anchor: "start", size: 12.5, mono: true, fill: C.mute, weight: 600 });
      g += T(220, y + 21, v, { anchor: "start", size: 14, weight: 600, fill: i === 1 && mfi ? C.acc : C.ink });
    });
    return { cap: "Toggle between a Commercial Bank and Grameen MFI: social collateral and village centres reach households banks cannot serve.", svg: svg(g, 270) };
  }, {
    noBar: 1, state: { kind: "mfi" }, controls: btns("kind", [["bank", "Commercial Bank"], ["mfi", "Grameen MFI"]], "mfi"),
    bind: (el, st) => segBind(el, "kind", st, "kind"),
  });

  S["d2-microfinance:mf2"] = el => scene(el, 1, (t, st) => {
    const lend = +st.lend, cof = +st.cof, ops = +st.ops, npl = +st.npl;
    const cost = cof + ops + npl, margin = +(lend - cost).toFixed(1), oss = Math.round((lend / cost) * 100);
    const ok = margin >= 0;
    let g = Tag(40, 30, "MFI Spread & OSS Simulator (per Rs. 100 lent)");
    const barW = v => Math.max(4, v * 20);
    g += T(40, 74, `Income (Lending ${lend}%)`, { anchor: "start", size: 13, weight: 600 }) + R(220, 56, barW(lend), 24, { rx: 5, fill: C.good, stroke: C.good });
    g += T(40, 114, `Cost of Funds (${cof}%)`, { anchor: "start", size: 13, fill: C.mute }) + R(220, 96, barW(cof), 24, { rx: 5, fill: C.ink, stroke: C.ink });
    g += T(40, 154, `Ops + IT Cost (${ops}%)`, { anchor: "start", size: 13, fill: C.mute }) + R(220, 136, barW(ops), 24, { rx: 5, fill: C.acc, stroke: C.acc });
    g += T(40, 194, `NPL Provision (${npl}%)`, { anchor: "start", size: 13, fill: C.mute }) + R(220, 176, barW(npl), 24, { rx: 5, fill: C.bad, stroke: C.bad });
    g += R(40, 222, 560, 44, { fill: ok ? C.goodS : C.badS, stroke: ok ? C.good : C.bad, sw: 1.5 });
    g += T(60, 249, `Net Margin: ${margin >= 0 ? "+" : ""}${margin}%   ·   OSS: ${oss}%`, { anchor: "start", size: 16, weight: 700, fill: ok ? C.good : C.bad, mono: true });
    g += T(580, 249, ok ? "SELF-SUSTAINING" : "LOSING MONEY", { anchor: "end", size: 12, mono: true, weight: 700, fill: ok ? C.good : C.bad });
    return { cap: "See how tight MFI margins are: lowering Ops Cost with IT or NPL Provision with CIB directly boosts OSS above 100%.", svg: svg(g, 280) };
  }, {
    noBar: 1, state: { lend: "15", cof: "9", ops: "4", npl: "1" },
    controls: `<span class="ctrl-label">Yield</span><input class="viz-range" data-k="lend" style="width:90px" type="range" min="12" max="18" step="0.5" value="15">` +
      `<span class="ctrl-label">Funds</span><input class="viz-range" data-k="cof" style="width:90px" type="range" min="6" max="12" step="0.5" value="9">` +
      `<span class="ctrl-label">Ops</span><input class="viz-range" data-k="ops" style="width:90px" type="range" min="2" max="7" step="0.5" value="4">` +
      `<span class="ctrl-label">NPL</span><input class="viz-range" data-k="npl" style="width:90px" type="range" min="0" max="5" step="0.5" value="1">`,
    bind: (el, st) => { el.querySelectorAll(".viz-range").forEach(r => (r.oninput = () => (st[r.dataset.k] = r.value))); },
  });

  S["d2-microfinance:mf3"] = el => scene(el, 1, (t, st) => {
    const assets = st.cash + st.loans, liabEq = st.sav + st.debt + st.eq;
    let g = Tag(40, 28, "Double-entry General Ledger · Assets = Liabilities + Equity");
    g += Box(40, 48, 265, 130, "", {}) + Tag(56, 70, "ASSETS (Debits grow these)");
    g += T(56, 106, `Cash Vault:  Rs. ${st.cash.toLocaleString()}`, { anchor: "start", size: 14, mono: true, weight: 600 });
    g += T(56, 132, `Member Loans: Rs. ${st.loans.toLocaleString()}`, { anchor: "start", size: 14, mono: true, weight: 600 });
    g += T(56, 162, `Total = Rs. ${assets.toLocaleString()}`, { anchor: "start", size: 14, mono: true, weight: 700, fill: C.acc });
    g += Box(335, 48, 265, 130, "", {}) + Tag(351, 70, "LIABILITIES + EQUITY (Credits grow)");
    g += T(351, 102, `Member Savings: Rs. ${st.sav.toLocaleString()}`, { anchor: "start", size: 13.5, mono: true, weight: 600 });
    g += T(351, 126, `Wholesale Debt: Rs. ${st.debt.toLocaleString()}`, { anchor: "start", size: 13.5, mono: true, weight: 600 });
    g += T(351, 148, `Equity + Income: Rs. ${st.eq.toLocaleString()}`, { anchor: "start", size: 13.5, mono: true, weight: 600 });
    g += T(351, 168, `Total = Rs. ${liabEq.toLocaleString()}`, { anchor: "start", size: 13.5, mono: true, weight: 700, fill: C.good });
    g += R(40, 196, 560, 56, { fill: C.soft, stroke: C.good, sw: 1.5 });
    g += Tag(58, 216, "Last Journal Entry (CBS)", { fill: C.good }) + T(58, 238, st.last, { anchor: "start", size: 13, mono: true, weight: 600 });
    return { cap: "Click any banking action: both sides always move by the exact same amount so Assets = Liabilities + Equity.", svg: svg(g, 270) };
  }, {
    noBar: 1, state: { cash: 100000, loans: 200000, sav: 80000, debt: 170000, eq: 50000, last: "Opening balance — books balanced" },
    controls: `<button class="seg" data-a="dep">+ Deposit Rs 2,000</button><button class="seg" data-a="disb">+ Disburse Rs 50,000 Loan</button><button class="seg" data-a="rep">+ Repay Rs 5,000 + 500 Int</button><button class="seg" data-a="rst">Reset</button>`,
    bind: (el, st) => {
      el.querySelector(".viz-ctrl").addEventListener("click", e => {
        const b = e.target.closest("[data-a]"); if (!b) return;
        const a = b.dataset.a;
        if (a === "dep") { st.cash += 2000; st.sav += 2000; st.last = "Dr Cash Rs 2,000  |  Cr Member Savings Rs 2,000"; }
        if (a === "disb" && st.cash >= 50000) { st.cash -= 50000; st.loans += 50000; st.last = "Dr Member Loans Rs 50,000  |  Cr Cash Rs 50,000"; }
        if (a === "rep" && st.loans >= 5000) { st.cash += 5500; st.loans -= 5000; st.eq += 500; st.last = "Dr Cash 5,500 | Cr Loans 5,000 + Cr Interest Income 500"; }
        if (a === "rst") { Object.assign(st, { cash: 100000, loans: 200000, sav: 80000, debt: 170000, eq: 50000, last: "Opening balance — books balanced" }); }
      });
    },
  });

  S["d2-microfinance:mf4"] = el => scene(el, 1, (t, st) => {
    const flat = st.mode === "flat", P = 120000, r = 0.01, n = 12;
    const emi = (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    let rem = P, totInt = 0, bars = "";
    for (let m = 1; m <= 12; m++) {
      const interest = flat ? P * r : rem * r;
      const principal = flat ? P / n : emi - interest;
      rem = Math.max(0, rem - principal);
      totInt += interest;
      const x = 48 + (m - 1) * 45, totH = ((principal + interest) / 12000) * 140;
      const intH = (interest / 12000) * 140, prinH = totH - intH;
      bars += R(x, 200 - prinH, 32, prinH, { rx: 3, fill: C.ink, stroke: C.ink });
      bars += R(x, 200 - totH, 32, intH, { rx: 3, fill: C.acc, stroke: C.acc });
      bars += T(x + 16, 218, "M" + m, { size: 10.5, mono: true, fill: C.mute });
    }
    let g = Tag(40, 28, "Rs. 1,20,000 loan · 12% p.a. · 12 months") + bars;
    g += R(40, 232, 560, 36, { fill: C.soft, stroke: flat ? C.bad : C.good });
    g += T(60, 255, `Total Interest Paid: Rs. ${Math.round(totInt).toLocaleString()}`, { anchor: "start", size: 15, weight: 700, fill: flat ? C.bad : C.good, mono: true });
    g += T(580, 255, flat ? "Orange = Interest (never shrinks!)" : "Orange = Interest (shrinks monthly)", { anchor: "end", size: 12, fill: C.acc });
    return { cap: flat ? "Flat rate charges 1% on the full Rs. 1,20,000 every single month — nearly double the real interest!" : "Reducing balance charges interest only on remaining principal, so interest drops every month.", svg: svg(g, 280) };
  }, {
    noBar: 1, state: { mode: "red" }, controls: btns("mode", [["red", "Reducing balance (NRB)"], ["flat", "Flat rate"]], "red"),
    bind: (el, st) => segBind(el, "mode", st, "mode"),
  });

  S["d2-microfinance:mf5"] = el => scene(el, 1, (t, st) => {
    const tiers = {
      pass: { name: "Pass (0–30 days)", pct: 1, col: C.good, desc: "Healthy loan — general 1% buffer." },
      watch: { name: "Watchlist (31–90 days)", pct: 5, col: C.ink, desc: "Missed 1–2 cycles — Field Officer visits now." },
      sub: { name: "Substandard (3–6 months)", pct: 25, col: C.acc, desc: "NPL! Quarter of remaining loan locked from profit." },
      doubt: { name: "Doubtful (6–12 months)", pct: 50, col: C.bad, desc: "Half of loan balance charged against profit." },
      loss: { name: "Loss (> 12 months)", pct: 100, col: C.bad, desc: "100% written off against profit — wipes out ~33 good loans!" },
    }[st.tier];
    const prov = tiers.pct * 1000, wiped = Math.round(prov / 3000);
    let g = Tag(40, 28, "NRB Aging & Provisioning on a Rs. 1,00,000 loan");
    g += R(40, 54, 560, 34, { rx: 8, fill: C.soft, stroke: C.line });
    g += R(40, 54, 560 * (tiers.pct / 100), 34, { rx: 8, fill: tiers.col, stroke: tiers.col });
    g += T(320, 76, `Mandatory Provision: ${tiers.pct}%  =  Rs. ${prov.toLocaleString()}`, { weight: 700, size: 14, fill: tiers.pct > 55 ? "#fff" : C.ink, mono: true });
    g += Box(40, 112, 265, 92, tiers.name, { sub: `Overdue bucket`, bad: tiers.pct >= 50, hl: tiers.pct === 25 });
    g += Box(335, 112, 265, 92, `${wiped} healthy loans`, { sub: "annual profit wiped out", bad: wiped >= 15 });
    g += T(320, 238, tiers.desc, { size: 14, weight: 600, fill: tiers.col });
    return { cap: "Click each aging bucket: catching overdue borrowers in the first 30 days saves huge mandatory provisions.", svg: svg(g, 265) };
  }, {
    noBar: 1, state: { tier: "sub" },
    controls: btns("tier", [["pass", "Pass 1%"], ["watch", "Watch 5%"], ["sub", "Sub 25%"], ["doubt", "Doubt 50%"], ["loss", "Loss 100%"]], "sub"),
    bind: (el, st) => segBind(el, "tier", st, "tier"),
  });

  S["d2-microfinance:mf6"] = el => scene(el, 7, (t, st) => {
    const tab = st.mode === "tab";
    const nodes = [["5-Member Group", "Kendra meeting"], ["Field Officer", tab ? "Offline Tablet" : "Paper Sheet"], ["Branch", tab ? "Auto 4G Sync" : "Manual Re-entry"], ["CBS + SMS", tab ? "Instant Proof" : "Delayed / Risk"]];
    const k = Math.min(3, Math.floor(t / 1.75));
    let g = Tag(40, 30, tab ? "Offline Tablet App · Single Entry" : "Paper Ledger · Double Handling");
    nodes.forEach(([n, s], i) => {
      const x = 40 + i * 148;
      if (i < 3) g += L(x + 128, 125, x + 148, 125, { stroke: tab ? C.good : C.acc, arrow: 1 });
      g += Box(x, 95, 128, 60, n, { sub: s, hl: i === k && tab, bad: !tab && i >= 2 && k >= 2, size: 11.5 });
    });
    const xPos = lerp(104, 548, ease(seg(t, 0.2, 6.2)));
    g += Dot(xPos, 182, { r: 5.5, fill: tab ? C.good : C.acc, halo: 1 });
    g += Pill(xPos, 210, tab ? "Encrypted sync + SMS" : "Cash + paper sheet", { fill: tab ? C.good : C.ink });
    if (!tab && t > 4.5) g += Cross(400, 125, 9) + T(400, 248, "Line 14 skipped during 4 PM re-entry!", { fill: C.bad, mono: true, size: 12, weight: 700 });
    if (tab && t > 4.5) g += Check(550, 76) + T(320, 248, "Works offline in hills → syncs cleanly → member gets instant SMS", { fill: C.good, mono: true, size: 12, weight: 700 });
    return { cap: tab ? "Field Officer captures once on an offline tablet; CBS updates and sends an instant SMS receipt." : "Paper sheets force double entry at the branch, delaying CBS and risking missed or altered lines.", svg: svg(g, 270) };
  }, {
    state: { mode: "tab" }, controls: btns("mode", [["paper", "Paper Sheet"], ["tab", "Offline Tablet App"]], "tab"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d2-microfinance:mf7"] = el => scene(el, 6, (t, st) => {
    const clean = st.sc === "ok";
    const gates = [["1. KYC & Bio", "ID + photo"], ["2. AML Screen", "Watchlist"], ["3. CIB Check", "Other MFI loans"]];
    const k = Math.min(2, Math.floor(t / 1.8));
    let g = Tag(40, 30, "Pre-Loan Compliance & Risk Gates");
    g += Box(40, 100, 110, 56, "Applicant", { sub: clean ? "1st loan" : "4 hidden loans", bad: !clean });
    gates.forEach(([n, s], i) => {
      const x = 190 + i * 140, failHere = !clean && i === 2 && t >= 4.0;
      g += L(x - 30, 128, x, 128, { stroke: C.ink, arrow: 1 });
      g += Box(x, 100, 110, 56, n, { sub: s, hl: i === k && !failHere, bad: failHere, size: 11.5 });
      if ((clean && t > (i + 1) * 1.6) || (!clean && i < 2 && t > (i + 1) * 1.6)) g += Check(x + 55, 84);
      if (failHere) g += Cross(x + 55, 84, 7);
    });
    const endX = clean ? lerp(95, 525, ease(seg(t, 0.3, 5.2))) : lerp(95, 480, ease(seg(t, 0.3, 4.0)));
    g += Dot(endX, 185, { r: 5.5, fill: !clean && t >= 4.0 ? C.bad : C.good, halo: 1 });
    if (t >= 4.8) g += T(320, 232, clean ? "ALL GATES PASSED → APPROVED FOR DISBURSEMENT" : "BLOCKED AT CIB → 4 ACTIVE LOANS AT OTHER MFIs!", { size: 13, weight: 700, mono: true, fill: clean ? C.good : C.bad });
    return { cap: clean ? "Verified identity, clean watchlist and safe debt ratio → loan approved." : "KYC passes, but live CIB API catches 4 other MFI loans — stopping over-indebtedness before cash leaves.", svg: svg(g, 260) };
  }, {
    once: 1, state: { sc: "bad" }, controls: btns("sc", [["ok", "Clean applicant"], ["bad", "Over-indebted (4 MFIs)"]], "bad"),
    bind: (el, st, restart) => segBind(el, "sc", st, "sc", restart),
  });

  S["d2-microfinance:mf8"] = el => scene(el, 8, t => {
    const phases = [
      ["9:30 AM · Open", "Vault cash & teller open in CBS", "Branches"],
      ["10 AM – 3 PM", "Centre collections & disbursements", "Field Officers"],
      ["3:30 PM · Reconcile", "Physical cash MUST match CBS", "Branch Mgr"],
      ["5:30 PM · CBS EOD", "Interest, PAR aging, GL & DR backup", "Head Office IT"],
    ];
    const a = Math.min(3, Math.floor(t / 2));
    let g = Tag(40, 28, "MFI Hierarchy & Daily Operational Clock");
    g += Box(225, 45, 190, 42, "Board & CEO", { sub: "Head Office · IT · Credit · Finance", size: 11.5, hl: a === 3 });
    g += L(320, 87, 320, 108, { stroke: C.mute });
    g += Box(160, 108, 320, 38, "Regional Offices → 80+ Branches → Centres", { size: 12, hl: a < 3 });
    phases.forEach(([tm, desc, who], i) => {
      const x = 35 + i * 146, on = i === a;
      if (i < 3) g += L(x + 132, 206, x + 146, 206, { stroke: C.line });
      g += R(x, 168, 132, 76, { rx: 8, fill: on ? C.accS : C.paper, stroke: on ? C.acc : C.line, sw: on ? 1.75 : 1.25 });
      g += T(x + 66, 190, tm, { size: 11.5, weight: 700, mono: true, fill: on ? C.acc : C.ink });
      g += T(x + 66, 212, who, { size: 11.5, weight: 600 });
      g += T(x + 66, 232, i === 3 ? "EOD + DR" : i === 2 ? "Cash = CBS" : i === 1 ? "Field sync" : "Vault open", { size: 10.5, mono: true, fill: C.mute });
    });
    return { cap: `${phases[a][0]} — ${phases[a][1]}`, svg: svg(g, 265) };
  });

  /* =================== DAY 3 · CBS, MOBILE & PAYMENTS =================== */

  S["d3-cbs-payments:p1"] = el => scene(el, 6, (t, st) => {
    const dual = st.mc === "dual";
    const ph = Math.min(2, Math.floor(t / 2));
    let g = Tag(40, 28, dual ? "CBS with Maker–Checker Dual Control" : "Single-user bypass (unsafe!)");
    g += Box(40, 88, 145, 56, "1. Maker", { sub: "Teller / Officer", hl: ph === 0 });
    g += L(185, 116, 240, 116, { stroke: C.ink, arrow: 1 });
    g += Box(240, 88, 155, 56, dual ? "2. Checker" : "Self-Approve", { sub: dual ? "Branch Mgr" : "same person!", hl: dual && ph === 1, bad: !dual });
    g += L(395, 116, 450, 116, { stroke: dual ? C.good : C.bad, arrow: 1 });
    g += Box(450, 88, 150, 56, "CBS Ledger", { sub: "CIF + Loan + GL", hl: dual && ph === 2, bad: !dual && ph >= 1 });
    const px = dual ? lerp(112, 525, ease(seg(t, 0.2, 5.2))) : lerp(112, 525, ease(seg(t, 0.2, 3.2)));
    g += Dot(px, 174, { r: 5.5, fill: dual ? C.good : C.bad, halo: 1 });
    if (dual && ph === 2) g += Check(525, 72) + T(320, 224, "Posted to GL + Audit Trail locked", { mono: true, size: 12, weight: 700, fill: C.good });
    if (!dual && t > 2.2) g += Cross(317, 72, 7) + T(320, 224, "FRAUD RISK: One person created AND approved Rs. 2,00,000!", { mono: true, size: 12, weight: 700, fill: C.bad });
    return { cap: dual ? "Maker enters the transaction; Checker verifies independently before CBS posts to the General Ledger." : "Without Maker–Checker, a single compromised login can disburse fake loans unchecked.", svg: svg(g, 250) };
  }, {
    state: { mc: "dual" }, controls: btns("mc", [["dual", "Maker–Checker"], ["solo", "No Dual Control"]], "dual"),
    bind: (el, st, restart) => segBind(el, "mc", st, "mc", restart),
  });

  S["d3-cbs-payments:p2"] = el => scene(el, 6, (t, st) => {
    const safe = st.arch === "gw";
    const nodes = safe ? [["Mobile App", "HTTPS + JWT"], ["API Gateway", "DMZ · Rate limit"], ["Middleware", "Translate"], ["CBS DB", "Private LAN"]]
      : [["Mobile App", "Internet"], ["Firewall", "Port open!"], ["CBS SQL DB", "Exposed!"]];
    let g = Tag(40, 28, safe ? "Layered Mobile Banking Architecture" : "Unsafe Direct Database Exposure");
    const stepW = safe ? 148 : 200;
    nodes.forEach(([n, s], i) => {
      const x = 40 + i * stepW, w = safe ? 126 : 165;
      if (i < nodes.length - 1) g += L(x + w, 126, x + stepW, 126, { stroke: safe ? C.ink : C.bad, arrow: 1 });
      g += Box(x, 96, w, 60, n, { sub: s, hl: safe && i === 1, bad: !safe && i >= 1, size: 12 });
    });
    const p = ease(seg(t, 0.2, 5.2));
    const endX = safe ? 545 : 520;
    g += Dot(lerp(95, endX, p), 185, { r: 5.5, fill: safe ? C.good : C.bad, halo: 1 });
    g += T(320, 230, safe ? "Token + OTP verified at DMZ; CBS stays isolated inside Head Office LAN" : "BOT ATTACK: Brute-forcing SQL straight from the internet!", { size: 12, mono: true, weight: 700, fill: safe ? C.good : C.bad });
    return { cap: safe ? "Mobile requests pass through HTTPS → API Gateway → Middleware before touching CBS." : "Never expose the Core Banking database directly to mobile apps or the internet.", svg: svg(g, 255) };
  }, {
    state: { arch: "gw" }, controls: btns("arch", [["gw", "API Gateway (Safe)"], ["direct", "Direct DB (Unsafe)"]], "gw"),
    bind: (el, st, restart) => segBind(el, "arch", st, "arch", restart),
  });

  S["d3-cbs-payments:p3"] = el => scene(el, 7, (t, st) => {
    const gap = st.mode === "gap";
    const ph = Math.min(3, Math.floor(t / 1.75));
    let g = Tag(40, 28, gap ? "Timeout Gap Caught by 3-Way Reconciliation" : "Smooth QR / Wallet Repayment Flow");
    g += Box(35, 86, 125, 56, "Member QR", { sub: "Rs. 3,000", hl: ph === 0 });
    g += L(160, 114, 195, 114, { arrow: 1, stroke: C.ink });
    g += Box(195, 86, 130, 56, "Switch / NCHL", { sub: "Auth + Settle", hl: ph === 1 });
    g += L(325, 114, 360, 114, { arrow: 1, stroke: gap ? C.bad : C.good });
    g += Box(360, 86, 115, 56, "CBS API", { sub: gap ? "504 Timeout!" : "Loan credit", hl: !gap && ph === 2, bad: gap && ph >= 2 });
    g += L(475, 114, 505, 114, { arrow: 1, stroke: C.ink });
    g += Box(505, 86, 100, 56, "3-Way Rec", { sub: "Switch=Bank=CBS", hl: ph === 3 });
    const x = lerp(95, 555, ease(seg(t, 0.2, 6.2)));
    g += Dot(x, 172, { r: 5.5, fill: gap && ph >= 2 ? C.bad : C.good, halo: 1 });
    if (gap && ph === 2) g += Cross(417, 70, 7);
    if (ph === 3) g += T(320, 224, gap ? "Matched by Txn UUID in 3-Way Recon → Safe auto-post / refund!" : "Instant SMS sent + Switch, Bank & CBS balance 100% matched", { size: 12, mono: true, weight: 700, fill: gap ? C.acc : C.good });
    return { cap: gap ? "When a callback times out mid-payment, daily 3-way reconciliation by unique Txn ID catches and resolves it cleanly." : "Authorization confirms in seconds; settlement and 3-way reconciliation keep books balanced.", svg: svg(g, 250) };
  }, {
    state: { mode: "ok" }, controls: btns("mode", [["ok", "Normal QR"], ["gap", "Network Timeout + Recon"]], "ok"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d3-cbs-payments:p4"] = el => scene(el, 1, (t, st) => {
    const tier = {
      cold: { name: "Cold Backup (Tape/Offsite)", rpo: "24 hours", rto: "24–48 hours", cost: "$", col: C.bad, desc: "Cheap, but loses a whole day of branch collections and takes days to rebuild." },
      warm: { name: "Warm DR Site (Async Replication)", rpo: "15 minutes", rto: "2 hours", cost: "$$", col: C.good, desc: "Sweet spot for MFIs: low data loss, affordable, survives data centre floods/fires." },
      hot: { name: "Active-Active Hot DR", rpo: "< 5 seconds", rto: "< 5 minutes", cost: "$$$$", col: C.acc, desc: "Near-zero loss and downtime, but requires expensive dual live infrastructure." },
    }[st.tier];
    let g = Tag(40, 28, "Disaster Recovery Trade-Off: RPO vs RTO");
    g += R(40, 52, 560, 178, { fill: C.card, stroke: tier.col, sw: 1.75 });
    g += T(64, 86, tier.name, { anchor: "start", size: 20, weight: 700 });
    g += Box(64, 108, 155, 62, tier.rpo, { sub: "RPO (max data loss)", hl: st.tier === "warm" });
    g += Box(242, 108, 155, 62, tier.rto, { sub: "RTO (max downtime)", hl: st.tier === "warm" });
    g += Box(420, 108, 155, 62, tier.cost, { sub: "Infrastructure cost" });
    g += T(64, 204, tier.desc, { anchor: "start", size: 13, fill: C.ink2 });
    g += Tag(40, 252, "3-2-1 Rule: 3 copies · 2 media · 1 immutable offsite copy against ransomware", { fill: C.mute });
    return { cap: "Compare Cold, Warm and Hot DR tiers: Warm DR (15m RPO, 2h RTO) + immutable backups fits most Nepali MFIs best.", svg: svg(g, 270) };
  }, {
    noBar: 1, state: { tier: "warm" },
    controls: btns("tier", [["cold", "Cold Backup"], ["warm", "Warm DR (Recommended)"], ["hot", "Hot Active-Active"]], "warm"),
    bind: (el, st) => segBind(el, "tier", st, "tier"),
  });

  S["d3-cbs-payments:p5"] = el => scene(el, 6, (t, st) => {
    const safe = st.flow === "uat";
    const stages = [["1. Dev", "Code + Git"], ["2. UAT", "Ops/Fin test"], ["3. Backup", "Snapshot"], ["4. Prod", "Live CBS"]];
    const k = Math.min(3, Math.floor(t / 1.5));
    let g = Tag(40, 28, safe ? "Safe SDLC Change Pipeline" : "Direct-to-Production Shortcut (Dangerous!)");
    stages.forEach(([n, s], i) => {
      const x = 40 + i * 148, skip = !safe && (i === 1 || i === 2);
      if (i < 3) g += L(x + 128, 120, x + 148, 120, { stroke: skip ? C.line : C.ink, dash: skip ? "4 4" : "", arrow: 1 });
      g += Box(x, 90, 128, 60, n, { sub: s, hl: safe && i === k, dim: skip, bad: !safe && i === 3 && t > 2.5, size: 12 });
      if (skip) g += Cross(x + 64, 120, 12);
    });
    const x = lerp(104, 548, ease(seg(t, 0.2, 5.2)));
    g += Dot(x, 182, { r: 5.5, fill: safe ? C.good : C.bad, halo: 1 });
    g += T(320, 224, safe ? "Bug caught in UAT before touching member accounts!" : "BUG IN PROD: Wrong interest posted to 80,000 live accounts!", { size: 12, mono: true, weight: 700, fill: safe ? C.good : C.bad });
    return { cap: safe ? "Always test in UAT with Finance/Operations sign-off and take a pre-change backup before Production." : "Skipping UAT pushes hidden formula bugs straight onto live member balances.", svg: svg(g, 250) };
  }, {
    state: { flow: "uat" }, controls: btns("flow", [["uat", "Dev → UAT → Prod"], ["skip", "Skip UAT"]], "uat"),
    bind: (el, st, restart) => segBind(el, "flow", st, "flow", restart),
  });

  S["d3-cbs-payments:p6"] = el => scene(el, 1, (t, st) => {
    const sla = +st.sla;
    const hrs = ((100 - sla) / 100) * 8760;
    const mins = Math.round(hrs * 60);
    const txt = hrs >= 1 ? `${hrs.toFixed(1)} hours / year` : `${mins} minutes / year`;
    let g = Tag(40, 28, "Vendor SLA Uptime Calculator");
    g += R(40, 54, 560, 175, { fill: C.soft, stroke: sla >= 99.9 ? C.good : C.acc, sw: 1.5 });
    g += T(64, 96, `SLA Promise: ${sla}%`, { anchor: "start", size: 24, weight: 700, mono: true });
    g += T(64, 134, `Allowed Downtime: ${txt}`, { anchor: "start", size: 20, weight: 700, fill: sla >= 99.9 ? C.good : C.bad });
    g += T(64, 172, sla >= 99.95 ? "Strong banking SLA — insist on P1 response < 15 mins + penalties." : sla >= 99.9 ? "Standard 99.9% = more than 1 full working day lost across a year!" : "Too weak for Core Banking — 43+ hours offline!", { anchor: "start", size: 13, fill: C.ink2 });
    g += T(64, 206, "Always lock in API access + full database ownership (zero lock-in).", { anchor: "start", size: 12, mono: true, fill: C.mute });
    return { cap: "Pick an SLA tier to see how many real hours of branch downtime that 'nines' percentage allows per year.", svg: svg(g, 250) };
  }, {
    noBar: 1, state: { sla: "99.9" },
    controls: btns("sla", [["99.5", "99.5%"], ["99.9", "99.9%"], ["99.95", "99.95%"], ["99.99", "99.99%"]], "99.9"),
    bind: (el, st) => segBind(el, "sla", st, "sla"),
  });

  S["d3-cbs-payments:p7"] = el => scene(el, 6, t => {
    const ph = Math.min(3, Math.floor(t / 1.5));
    const steps = [["8 AM Branch", "Load Centre sheet"], ["11 AM Hill", "Offline SQLite"], ["2 PM 4G", "Idempotent UUID"], ["2:01 PM", "CBS + SMS Receipt"]];
    let g = Tag(40, 28, "Offline-First Field Tablet Sync");
    steps.forEach(([a, b], i) => {
      const x = 40 + i * 148;
      if (i < 3) g += L(x + 128, 122, x + 148, 122, { stroke: C.good, arrow: 1 });
      g += Box(x, 92, 128, 60, a, { sub: b, hl: i === ph, size: 12 });
    });
    const x = lerp(104, 548, ease(seg(t, 0.2, 5.4)));
    g += Dot(x, 182, { r: 5.5, fill: C.good, halo: 1 }) + Pill(x, 210, ph === 1 ? "No signal (saved)" : "UUID: a8f3-91c", { fill: ph === 1 ? C.acc : C.ink });
    return { cap: ["1/4 · Download day sheet over branch Wi-Fi.", "2/4 · Village meeting has zero 4G — saved encrypted locally.", "3/4 · Signal returns — retries safely via unique UUID (no duplicates).", "4/4 · CBS updates & member gets instant SMS proof."][ph], svg: svg(g, 250) };
  });

  S["d3-cbs-payments:p8"] = el => scene(el, 7.5, t => {
    const nodes = [["Tablet App", "KYC + Photo"], ["CIB + AI API", "Risk gate"], ["Maker–Checker", "Mgr approve"], ["CBS + Rail", "QR / Bank"], ["DR + EOD", "Backed up"]];
    const i = Math.min(4, Math.floor(t / 1.5));
    let g = Tag(40, 28, "End-to-End Digital Loan Journey");
    nodes.forEach(([n, s], k) => {
      const x = 35 + k * 118;
      if (k < 4) g += L(x + 104, 125, x + 118, 125, { stroke: k < i ? C.acc : C.line, arrow: 1 });
      g += Box(x, 95, 104, 58, n, { sub: s, hl: k === i, dim: k > i, size: 11.5 });
    });
    g += T(320, 205, ["Step 1: Field capture", "Step 2: Instant CIB & AI score check", "Step 3: Branch Manager Maker–Checker sign-off", "Step 4: Double-entry disbursement via digital rail", "Step 5: Repayments reconciled & replicated to DR"][i], { size: 14, weight: 600, fill: C.acc });
    return { cap: "From hours-long paper files to same-day compliant digital disbursement.", svg: svg(g, 240) };
  });

  /* =================== DAY 4 · CYBERSECURITY & AI =================== */

  S["d4-security-ai:s1"] = el => scene(el, 6, (t, st) => {
    const segm = st.net === "seg";
    let g = Tag(40, 28, segm ? "Segmented Branch VLANs (Contained!)" : "Flat Network (Ransomware Spreads!)");
    g += Box(40, 95, 125, 58, "Branch PC", { sub: "Phishing click!", bad: true });
    g += L(165, 124, 245, 124, { stroke: segm ? C.good : C.bad, arrow: 1 });
    g += Box(245, 95, 140, 58, segm ? "VLAN Firewall" : "Flat Switch", { sub: segm ? "Blocks SMB/RDP" : "Open to all", hl: segm, bad: !segm });
    g += L(385, 124, 460, 124, { stroke: segm ? C.line : C.bad, dash: segm ? "4 4" : "", arrow: 1 });
    g += Box(460, 95, 140, 58, "HO CBS Server", { sub: "150,000 members", hl: segm, bad: !segm && t > 3.5 });
    const x = segm ? lerp(102, 240, ease(seg(t, 0.3, 2.5))) : lerp(102, 530, ease(seg(t, 0.3, 4.2)));
    g += Dot(x, 124, { r: 6, fill: C.bad });
    if (segm && t > 2.4) g += Cross(236, 124, 9) + Check(530, 78) + T(320, 205, "CONTAINED: Branch PC wiped & restored; Head Office 100% safe!", { size: 12.5, mono: true, weight: 700, fill: C.good });
    if (!segm && t > 4.0) g += Cross(530, 124, 14) + T(320, 205, "ENCRYPTED: Whole MFI halted by one phishing click!", { size: 12.5, mono: true, weight: 700, fill: C.bad });
    return { cap: segm ? "VLAN segmentation + firewall rules stop branch ransomware from ever touching Head Office CBS." : "On a flat network, malware from one teller PC spreads straight to Core Banking.", svg: svg(g, 240) };
  }, {
    state: { net: "seg" }, controls: btns("net", [["flat", "Flat Network"], ["seg", "Segmented + MFA"]], "seg"),
    bind: (el, st, restart) => segBind(el, "net", st, "net", restart),
  });

  S["d4-security-ai:s2"] = el => scene(el, 1, (t, st) => {
    const layers = [
      ["1. Identity", "MFA on VPN/Admin · Zero shared logins · Day-1 offboarding"],
      ["2. Endpoint", "EDR antivirus · Auto-patching · USB blocked on tellers"],
      ["3. Network", "Branch VLANs · DMZ · Block RDP 3389 from WAN"],
      ["4. Data", "Encrypted tablets/TLS · 3-2-1 immutable backups"],
      ["5. Monitoring", "Central SIEM logs · Real-time brute-force & export alerts"],
    ];
    const sel = +st.l;
    let g = Tag(40, 26, "Defense-in-Depth: 5 Security Layers");
    layers.forEach(([title, desc], i) => {
      const y = 46 + i * 42, on = i === sel;
      g += `<g data-l="${i}" style="cursor:pointer">${R(40, y, 560, 34, { rx: 7, fill: on ? C.accS : C.soft, stroke: on ? C.acc : C.line, sw: on ? 1.75 : 1 })}
        ${T(58, y + 21, title, { anchor: "start", size: 13, weight: 700, fill: on ? C.acc : C.ink, mono: true })}
        ${T(195, y + 21, desc, { anchor: "start", size: 12.5, fill: C.ink2 })}</g>`;
    });
    return { cap: "Click any layer to highlight it. Independent stacked layers ensure one slip doesn't become a breach.", svg: svg(g, 265) };
  }, {
    noBar: 1, state: { l: "0" },
    controls: btns("l", [["0", "Identity"], ["1", "Endpoint"], ["2", "Network"], ["3", "Data"], ["4", "SIEM"]], "0"),
    bind: (el, st) => {
      segBind(el, "l", st, "l");
      el.querySelector(".viz-stage").addEventListener("click", e => { const g = e.target.closest("[data-l]"); if (g) st.l = g.dataset.l; });
    },
  });

  S["d4-security-ai:s3"] = el => scene(el, 1, (t, st) => {
    const items = {
      vapt: ["Annual VAPT & Remediation", "External pen-test of Mobile App, APIs & Web + verify every critical fix before go-live."],
      access: ["Quarterly Access & Maker–Checker", "Audit who can approve loans/GL; purge ex-staff & transferred roles."],
      bcp: ["Tested BCP / DR Failover Drills", "Actually switch branches to DR in a scheduled drill and verify RPO/RTO."],
      logs: ["Immutable Audit Trails", "Tamper-proof CBS logs showing every view, edit and override with timestamps."],
    }[st.it];
    let g = Tag(40, 28, "NRB IT & Cyber Governance Pillars");
    g += R(40, 52, 560, 170, { fill: C.card, stroke: C.ink, sw: 1.5 });
    g += Check(74, 88) + T(98, 94, items[0], { anchor: "start", size: 20, weight: 700 });
    g += T(64, 138, items[1], { anchor: "start", size: 14, fill: C.ink2 });
    g += Tag(64, 192, "Audit readiness = daily discipline, not last-minute paperwork", { fill: C.acc });
    return { cap: "Click each NRB compliance pillar to review what auditors and the Board look for.", svg: svg(g, 240) };
  }, {
    noBar: 1, state: { it: "vapt" },
    controls: btns("it", [["vapt", "VAPT"], ["access", "Access Review"], ["bcp", "DR Drill"], ["logs", "Audit Logs"]], "vapt"),
    bind: (el, st) => segBind(el, "it", st, "it"),
  });

  S["d4-security-ai:s4"] = el => scene(el, 6, (t, st) => {
    const ml = st.mode === "ml";
    let g = Tag(40, 28, ml ? "Machine Learning: Learns Subtle Patterns" : "Static Rule: Fixed Single Threshold");
    g += Box(40, 86, 150, 64, "CBS Data", { sub: "clean history" });
    g += L(190, 118, 245, 118, { stroke: C.ink, arrow: 1 });
    g += Box(245, 86, 165, 64, ml ? "Trained ML Model" : "IF overdue > 30", { sub: ml ? "20+ weighted signals" : "1 rigid rule", hl: ml });
    g += L(410, 118, 465, 118, { stroke: C.acc, arrow: 1 });
    g += Box(465, 86, 135, 64, ml ? "Risk: 82 / 100" : "Status: OK (day 5)", { sub: ml ? "early warning!" : "missed!", hl: ml, bad: !ml });
    const x = lerp(115, 532, ease(seg(t, 0.2, 4.8)));
    g += Dot(x, 180, { r: 5.5, fill: ml ? C.good : C.acc, halo: 1 });
    g += T(320, 224, ml ? "Catches 3 subtle signals together at Day 5 before default!" : "Rule stays blind until borrower is already 30 days overdue", { size: 12.5, mono: true, weight: 700, fill: ml ? C.good : C.bad });
    return { cap: ml ? "ML combines many small clues from clean CBS data to score risk weeks earlier." : "Simple static rules only fire after damage has already happened.", svg: svg(g, 250) };
  }, {
    state: { mode: "ml" }, controls: btns("mode", [["rule", "Static Rule"], ["ml", "Machine Learning"]], "ml"),
    bind: (el, st, restart) => segBind(el, "mode", st, "mode", restart),
  });

  S["d4-security-ai:s5"] = el => scene(el, 1, (t, st) => {
    const late = +st.late, sav = +st.sav, cib = +st.cib;
    const score = clamp(Math.round(12 + late * 11 + (10 - sav) * 3.5 + cib * 14), 5, 99);
    const tier = score >= 70 ? ["HIGH RISK — Visit Today", C.bad] : score >= 40 ? ["WATCH — Send SMS + Call", C.acc] : ["LOW RISK — Healthy", C.good];
    let g = Tag(40, 28, "Explainable AI Early-Warning Scorer");
    g += R(40, 52, 560, 185, { fill: C.soft, stroke: tier[1], sw: 1.75 });
    g += T(64, 92, `Predicted Risk Score: ${score} / 100`, { anchor: "start", size: 22, weight: 700, fill: tier[1], mono: true });
    g += T(64, 120, tier[0], { anchor: "start", size: 15, weight: 700, fill: tier[1] });
    g += Tag(64, 154, "Explainable Reason Codes (for Human Credit Officer)");
    g += T(64, 178, `• Late cycles in last 90d: ${late}   (+${late * 11} pts)`, { anchor: "start", size: 13, mono: true });
    g += T(64, 200, `• Voluntary savings health: ${sav}/10  (+${Math.round((10 - sav) * 3.5)} pts)`, { anchor: "start", size: 13, mono: true });
    g += T(64, 222, `• Active loans at other MFIs (CIB): ${cib} (+${cib * 14} pts)`, { anchor: "start", size: 13, mono: true });
    return { cap: "Adjust the signals: the model outputs a transparent score + clear reason codes so officers know WHY and act before PAR-30.", svg: svg(g, 255) };
  }, {
    noBar: 1, state: { late: "3", sav: "4", cib: "2" },
    controls: `<span class="ctrl-label">Late cycles</span><input class="viz-range" data-k="late" style="width:90px" type="range" min="0" max="5" value="3">` +
      `<span class="ctrl-label">Savings</span><input class="viz-range" data-k="sav" style="width:90px" type="range" min="1" max="10" value="4">` +
      `<span class="ctrl-label">CIB loans</span><input class="viz-range" data-k="cib" style="width:90px" type="range" min="0" max="4" value="2">`,
    bind: (el, st) => { el.querySelectorAll(".viz-range").forEach(r => (r.oninput = () => (st[r.dataset.k] = r.value))); },
  });

  S["d4-security-ai:s6"] = el => scene(el, 6, t => {
    const events = [
      ["10:12 AM", "Branch 14 · Deposit Rs 4,500", false],
      ["10:14 AM", "Branch 03 · 4× Rs 49,900 split (limit 50k!)", true],
      ["10:15 AM", "Branch 22 · EMI Rs 8,200", false],
      ["11:48 PM", "CBS GL manual edit after hours!", true],
    ];
    const k = Math.min(3, Math.floor(t / 1.4));
    let g = Tag(40, 28, "AI Internal Audit: Scanning 100% of CBS Events");
    events.forEach(([tm, txt, bad], i) => {
      if (i > k) return;
      const y = 52 + i * 48;
      g += R(40, y, 560, 38, { rx: 7, fill: bad ? C.badS : C.paper, stroke: bad ? C.bad : C.line, sw: bad ? 1.5 : 1 });
      g += T(58, y + 23, tm, { anchor: "start", size: 12, mono: true, fill: C.mute });
      g += T(150, y + 23, txt, { anchor: "start", size: 13.5, weight: bad ? 700 : 400, fill: bad ? C.bad : C.ink });
      g += T(580, y + 23, bad ? "FLAGGED" : "OK", { anchor: "end", size: 11.5, mono: true, weight: 700, fill: bad ? C.bad : C.good });
    });
    return { cap: "Instead of sampling 5% of paper files months later, AI inspects 100% of CBS events nightly and alerts Internal Audit.", svg: svg(g, 255) };
  });

  S["d4-security-ai:s7"] = el => scene(el, 1, (t, st) => {
    const atk = st.side === "atk";
    const rows = atk
      ? [["Nepali Phishing", "Flawless localized emails pretending to be NRB or Head Office"], ["Voice Deepfake", "Cloned CEO voice demanding urgent wire or password reset"], ["Fake KYC IDs", "AI-edited citizenship photos & printed selfie spoofing"]]
      : [["Smart Email + SIEM", "AI spots look-alike domains and correlates login anomalies in seconds"], ["Out-of-Band + Maker–Checker", "Callbacks & dual CBS control render voice cloning useless"], ["KYC Liveness Check", "AI camera liveness blocks photos, masks & replay attacks"]];
    let g = Tag(40, 28, atk ? "How Attackers Use AI" : "How Defenders Counter with AI + Process");
    rows.forEach(([a, b], i) => {
      const y = 52 + i * 62;
      g += R(40, y, 560, 50, { rx: 8, fill: atk ? C.badS : C.goodS, stroke: atk ? C.bad : C.good });
      g += T(58, y + 22, a, { anchor: "start", size: 14, weight: 700, fill: atk ? C.bad : C.good });
      g += T(58, y + 40, b, { anchor: "start", size: 12.5, fill: C.ink2 });
    });
    return { cap: "Toggle Attack vs Defence: AI raises phishing realism, so liveness checks, SIEM and out-of-band Maker–Checker are mandatory.", svg: svg(g, 245) };
  }, {
    noBar: 1, state: { side: "def" }, controls: btns("side", [["atk", "AI Attacks"], ["def", "AI + Process Defence"]], "def"),
    bind: (el, st) => segBind(el, "side", st, "side"),
  });

  S["d4-security-ai:s8"] = el => scene(el, 1, (t, st) => {
    const safe = st.mode === "safe";
    let g = Tag(40, 28, safe ? "Compliant MFI AI Practice" : "Dangerous PII Leak!");
    g += Box(40, 86, 155, 64, "Member Data", { sub: safe ? "Anonymized IDs" : "Name + Citizenship + Bal", hl: safe, bad: !safe });
    g += L(195, 118, 250, 118, { stroke: safe ? C.good : C.bad, arrow: 1 });
    g += Box(250, 86, 160, 64, safe ? "Private MFI AI" : "Public Free LLM", { sub: safe ? "Local / NDA cloud" : "Third-party internet", hl: safe, bad: !safe });
    g += L(410, 118, 465, 118, { stroke: safe ? C.good : C.bad, arrow: 1 });
    g += Box(465, 86, 135, 64, safe ? "Officer Review" : "Data Exposed", { sub: safe ? "Human-in-the-loop" : "NRB violation!", hl: safe, bad: !safe });
    g += T(320, 200, safe ? "Explainable codes + Privacy preserved + Human accountability" : "NEVER paste real member PII or CBS exports into public chatbots!", { size: 13, weight: 700, fill: safe ? C.good : C.bad });
    return { cap: safe ? "Keep PII inside approved infrastructure and let human Credit Officers own final decisions." : "Public AI tools can log prompts — leaking customer financial records violates banking law.", svg: svg(g, 240) };
  }, {
    noBar: 1, state: { mode: "safe" }, controls: btns("mode", [["leak", "Public Chatbot (Unsafe)"], ["safe", "Private + Human Review"]], "safe"),
    bind: (el, st) => segBind(el, "mode", st, "mode"),
  });

  /* =================== DAY 5 · NEPAL MFI STRATEGY (COMPULSORY DECK) =================== */

  S["d5-mfi-strategy:st1"] = el => scene(el, 1, (t, st) => {
    const slides = [
      ["1", "Title", "Nepal MFI Challenges & GBLBSL Institutional Strategy (Roll 306)"],
      ["2", "Landscape", "Social impact & reach vs current sector stress"],
      ["3", "Challenges (Ext)", "Over-indebtedness, 15% cap squeeze, rural shocks & protests"],
      ["4", "Challenges (Int)", "Manual paper ops, weak MIS, staff churn & fraud gaps"],
      ["5", "Sector Solutions", "Real-time CIB, quality KPIs, mergers, literacy & digital rails"],
      ["6", "GBLBSL Strengths", "5-bank Grameen heritage, national scale & turnaround focus"],
      ["7", "Pillar 1 & 3", "Asset quality / recovery + low-cost member savings growth"],
      ["8", "Pillar 2 (IT/AI)", "Offline tablets, QR/ConnectIPS, fast EOD & AI early warning"],
      ["9", "Pillar 4 (Gov)", "Cyber resilience, DR/BCP, NRB compliance & talent training"],
      ["10", "Roadmap & KPIs", "0–90 day, 6m, 12m milestones with measurable targets"],
    ];
    const sel = +st.s;
    let g = Tag(40, 26, "Compulsory Presentation · Strictly 10 Slides");
    slides.forEach(([num, ttl], i) => {
      const x = 40 + (i % 5) * 114, y = 44 + Math.floor(i / 5) * 62, on = i === sel;
      g += `<g data-s="${i}" style="cursor:pointer">${R(x, y, 104, 52, { rx: 7, fill: on ? C.ink : C.soft, stroke: on ? C.ink : C.line })}
        ${T(x + 12, y + 20, "S" + num, { anchor: "start", size: 11, mono: true, weight: 700, fill: on ? C.acc : C.mute })}
        ${T(x + 12, y + 39, ttl, { anchor: "start", size: 11, weight: 600, fill: on ? "#fff" : C.ink })}</g>`;
    });
    g += R(40, 178, 560, 58, { fill: C.accS, stroke: C.acc });
    g += Tag(58, 198, `Slide ${slides[sel][0]} · ${slides[sel][1]}`, { fill: C.acc });
    g += T(58, 220, slides[sel][2], { anchor: "start", size: 14, weight: 600 });
    return { cap: "Click any of the 10 slide tiles to preview your exact deck outline.", svg: svg(g, 250) };
  }, {
    noBar: 1, state: { s: "0" },
    bind: (el, st) => {
      el.querySelector(".viz-stage").addEventListener("click", e => { const g = e.target.closest("[data-s]"); if (g) st.s = g.dataset.s; });
    },
  });

  S["d5-mfi-strategy:st2"] = el => scene(el, 6, (t, st) => {
    const cib = st.mode === "cib";
    let g = Tag(40, 28, cib ? "CIB Hard-Stop & Cash-Flow Lending" : "Unchecked Over-Indebtedness Spiral");
    const mfis = ["MFI A", "MFI B", "MFI C", "MFI D"];
    mfis.forEach((m, i) => {
      const y = 50 + i * 44;
      g += Box(40, y, 110, 34, m, { size: 12, hl: i === 0 });
      g += L(150, y + 17, 290, 130, { stroke: cib && i > 1 ? C.line : C.bad, dash: cib && i > 1 ? "4 4" : "", arrow: 1 });
      if (cib && i > 1) g += Cross(220, lerp(y + 17, 130, 0.5), 6);
    });
    g += Box(290, 96, 145, 68, "1 Household", { sub: cib ? "Safe debt ratio" : "4 loans cycling!", hl: cib, bad: !cib });
    g += L(435, 130, 480, 130, { stroke: cib ? C.good : C.bad, arrow: 1 });
    g += Box(480, 96, 120, 68, cib ? "PAR < 3%" : "NPL Surge", { sub: cib ? "Healthy repayment" : "Provisions jump!", hl: cib, bad: !cib });
    return { cap: cib ? "Enforcing real-time CIB limits + cash-flow appraisal stops loan cycling before it starts." : "Borrowing from 4 MFIs to pay each other causes collective default and surging NPL provisions.", svg: svg(g, 240) };
  }, {
    noBar: 1, state: { mode: "bad" }, controls: btns("mode", [["bad", "Loan Cycling"], ["cib", "CIB Hard-Stop"]], "bad"),
    bind: (el, st) => segBind(el, "mode", st, "mode"),
  });

  S["d5-mfi-strategy:st3"] = el => scene(el, 1, (t, st) => {
    const cof = +st.cof, ops = +st.ops, npl = +st.npl, cap = 15;
    const net = +(cap - cof - ops - npl).toFixed(1);
    const ok = net > 0;
    let g = Tag(40, 28, "Nepal 15% Lending Cap Squeeze Simulator");
    g += R(40, 52, 560, 178, { fill: C.soft, stroke: ok ? C.good : C.bad, sw: 1.5 });
    g += T(64, 88, `NRB Rate Cap: 15.0%`, { anchor: "start", size: 17, weight: 700, mono: true });
    g += T(64, 118, `− Cost of Funds (${cof}%)  − Ops (${ops}%)  − NPL (${npl}%)`, { anchor: "start", size: 14, mono: true, fill: C.ink2 });
    g += R(64, 138, 512, 26, { rx: 6, fill: C.paper, stroke: C.line });
    g += R(64, 138, Math.min(512, (cof / 18) * 512), 26, { rx: 4, fill: C.ink, stroke: C.ink });
    g += R(64 + (cof / 18) * 512, 138, Math.min(200, (ops / 18) * 512), 26, { rx: 4, fill: C.acc, stroke: C.acc });
    g += T(64, 198, `Net Margin: ${net >= 0 ? "+" : ""}${net}%   (${ok ? "SUSTAINABLE" : "BLEEDING MONEY"})`, { anchor: "start", size: 17, weight: 700, fill: ok ? C.good : C.bad, mono: true });
    return { cap: "See how growing cheap member savings (lowering Funds) and digitizing ops (lowering Ops) rescue margin inside the 15% cap.", svg: svg(g, 250) };
  }, {
    noBar: 1, state: { cof: "10", ops: "5", npl: "1.5" },
    controls: `<span class="ctrl-label">Funds</span><input class="viz-range" data-k="cof" style="width:100px" type="range" min="6" max="12" step="0.5" value="10">` +
      `<span class="ctrl-label">Ops</span><input class="viz-range" data-k="ops" style="width:100px" type="range" min="2.5" max="7" step="0.5" value="5">` +
      `<span class="ctrl-label">NPL</span><input class="viz-range" data-k="npl" style="width:100px" type="range" min="0.5" max="4" step="0.5" value="1.5">`,
    bind: (el, st) => { el.querySelectorAll(".viz-range").forEach(r => (r.oninput = () => (st[r.dataset.k] = r.value))); },
  });

  S["d5-mfi-strategy:st4"] = el => scene(el, 1, (t, st) => {
    const trust = st.mode === "tr";
    const items = trust
      ? [["Transparent Pricing", "Clear reducing-balance schedule explained in Nepali"], ["Instant SMS Proof", "Member receives real-time SMS on every Rs. paid"], ["Fair Hardship Support", "Pre-loan literacy + respectful restructuring for genuine shocks"]]
      : [["Opaque Paper Records", "Delayed branch entries breed suspicion of hidden charges"], ["Target Pushing", "Loans pushed past household cash flow create debt trap"], ["Harsh Recovery", "Triggers local agitation, group boycotts & political backlash"]];
    let g = Tag(40, 28, trust ? "Rebuilding Grassroots Trust" : "Why Borrower Agitation Happens");
    items.forEach(([a, b], i) => {
      const y = 52 + i * 62;
      g += R(40, y, 560, 50, { rx: 8, fill: trust ? C.goodS : C.badS, stroke: trust ? C.good : C.bad });
      g += T(58, y + 21, a, { anchor: "start", size: 14, weight: 700, fill: trust ? C.good : C.bad });
      g += T(58, y + 40, b, { anchor: "start", size: 12.5, fill: C.ink2 });
    });
    return { cap: "Compare the breakdown cycle with transparency, financial literacy and instant Nepali SMS receipts.", svg: svg(g, 245) };
  }, {
    noBar: 1, state: { mode: "tr" }, controls: btns("mode", [["ag", "Agitation Cycle"], ["tr", "Trust Loop"]], "tr"),
    bind: (el, st) => segBind(el, "mode", st, "mode"),
  });

  S["d5-mfi-strategy:st5"] = el => scene(el, 1, (t, st) => {
    const items = [
      ["Paper Centre Sheets", "High", "2 hrs/day re-entry per FO; skipped lines", C.bad],
      ["Slow Month-End / EOD", "High", "Late MIS; Branch Managers spot defaults too late", C.bad],
      ["Cash Handling at Field", "Medium", "Theft/fraud temptation before branch deposit", C.acc],
      ["Flat Network & Cyber Gaps", "High", "Ransomware & audit exposure across branches", C.bad],
    ];
    let g = Tag(40, 28, "Legacy Operational Friction Heat Map");
    items.forEach(([a, sev, b, col], i) => {
      const y = 52 + i * 50;
      g += R(40, y, 560, 40, { rx: 7, fill: C.soft, stroke: C.line });
      g += T(56, y + 25, a, { anchor: "start", size: 13, weight: 700 });
      g += Pill(270, y + 20, sev, { fill: col });
      g += T(325, y + 25, b, { anchor: "start", size: 12, fill: C.ink2 });
    });
    return { cap: "These 4 legacy bottlenecks explain why IT modernization is central to MFI turnaround.", svg: svg(g, 260) };
  }, { noBar: 1 });

  S["d5-mfi-strategy:st6"] = el => scene(el, 1, (t, st) => {
    const cols = [
      ["CIB Discipline", "Hard debt-ratio limits across all MFIs"],
      ["Quality KPIs", "Reward PAR < 3%, not raw loan volume"],
      ["Consolidation", "Mergers for scale & lower overlap"],
      ["Digital + Literacy", "Nepali SMS, QR rails & member education"],
    ];
    let g = Tag(40, 28, "4 Sector-Wide Stabilization Solutions");
    cols.forEach(([h, s], i) => {
      const x = 40 + (i % 2) * 288, y = 54 + Math.floor(i / 2) * 92;
      g += Box(x, y, 272, 76, h, { sub: s, hl: i === 0 || i === 3 });
    });
    return { cap: "Sector-wide stabilization combines credit discipline, incentives, scale and digital transparency.", svg: svg(g, 245) };
  }, { noBar: 1 });

  S["d5-mfi-strategy:st7"] = el => scene(el, 1, (t, st) => {
    const p = {
      p1: ["Pillar 1 · Asset Quality & Recovery", "Strict CIB + household cash-flow scoring, daily PAR-1/7 early alerts, respectful restructuring & dedicated recovery."],
      p2: ["Pillar 2 · Digital & AI Efficiency", "Offline-first field tablets, QR/ConnectIPS repayments, fast EOD/DR and explainable AI early-warning & audit."],
      p3: ["Pillar 3 · Savings & Member Value", "Grow low-cost voluntary member savings (cut wholesale debt!), agri/value-chain loans & Nepali SMS passbooks."],
      p4: ["Pillar 4 · Governance & Cyber", "Maker–Checker, NRB VAPT compliance, tested DR drills, quality KPIs and staff digital training."],
    }[st.p];
    let g = Tag(40, 28, "GBLBSL Institutional Development Strategy");
    g += Box(40, 48, 560, 48, "Foundation: 5-Bank Grameen Heritage & National Branch Footprint", { hl: true });
    g += R(40, 114, 560, 118, { fill: C.soft, stroke: C.ink, sw: 1.5 });
    g += T(64, 148, p[0], { anchor: "start", size: 19, weight: 700, fill: C.acc });
    g += T(64, 184, p[1].slice(0, 68), { anchor: "start", size: 13.5, fill: C.ink });
    g += T(64, 206, p[1].slice(68), { anchor: "start", size: 13.5, fill: C.ink });
    return { cap: "Click each of GBLBSL's 4 pillars to review how they reinforce each other.", svg: svg(g, 250) };
  }, {
    noBar: 1, state: { p: "p2" },
    controls: btns("p", [["p1", "1. Quality"], ["p2", "2. Digital/AI"], ["p3", "3. Savings"], ["p4", "4. Governance"]], "p2"),
    bind: (el, st) => segBind(el, "p", st, "p"),
  });

  S["d5-mfi-strategy:st8"] = el => scene(el, 10, t => {
    const mins = t;
    const sec = mins < 1 ? "Title & Context" : mins < 4.5 ? "Part A: Nepal MFI Sector Problems & Solutions (Slides 2–5)" : mins < 8.5 ? "Part B: GBLBSL Strategy & IT/AI Engine (Slides 6–9)" : "Slide 10: 12-Month Roadmap & KPIs";
    let g = Tag(40, 28, "10-Minute Executive Pacing Guide");
    const segs = [[0, 1, "Intro", C.ink], [1, 4.5, "Sector Problems + Solutions", C.acc], [4.5, 8.5, "GBLBSL 4-Pillar Strategy", C.good], [8.5, 10, "KPIs", C.ink]];
    segs.forEach(([a, b, lbl, col]) => {
      const x = 40 + (a / 10) * 560, w = ((b - a) / 10) * 560;
      g += R(x, 76, w - 4, 48, { rx: 6, fill: mins >= a && mins < b ? col : C.soft, stroke: col });
      g += T(x + w / 2 - 2, 104, lbl, { size: 11, weight: 700, fill: mins >= a && mins < b ? "#fff" : C.ink });
    });
    g += Dot(40 + (mins / 10) * 560, 146, { r: 6, fill: C.acc, halo: 1 });
    g += T(320, 192, `${mins.toFixed(1)} min — ${sec}`, { size: 16, weight: 700, fill: C.ink });
    g += T(320, 218, "Leave 2+ mins crisp buffer for panel Q&A", { size: 12, mono: true, fill: C.mute });
    return { cap: "Scrub through the 10-minute presentation clock so you never run out of time before Slide 10.", svg: svg(g, 245) };
  });

  /* =================== DAY 5 · IT/AI PITCH & MOCK INTERVIEW =================== */

  S["d5-interview-pitch:ip1"] = el => scene(el, 1, (t, st) => {
    const h = {
      h1: ["Horizon 1 · 0–90 Days", "Stabilize & Quick Wins", "Audit CBS EOD speed · MFA + VLANs · Test DR restore · Daily PAR-1/7 alerts · Nepali SMS receipts"],
      h2: ["Horizon 2 · 3–9 Months", "Digitize & Integrate", "Offline-first Field Tablets (pilot → scale) · Live CIB & KYC OCR APIs · QR/ConnectIPS + 3-way recon"],
      h3: ["Horizon 3 · 9–18 Months", "AI & Scale", "Explainable AI NPL Early Warning · 100% transaction audit anomaly alerts · Executive MIS dashboards"],
    }[st.h];
    let g = Tag(40, 28, "IT/AI Presentation: 3-Horizon Execution Roadmap");
    [["h1", "0–90 Days"], ["h2", "3–9 Months"], ["h3", "9–18 Months"]].forEach(([k, lbl], i) => {
      const x = 40 + i * 192, on = st.h === k;
      g += R(x, 54, 176, 46, { rx: 8, fill: on ? C.ink : C.soft, stroke: on ? C.ink : C.line }) + T(x + 88, 82, lbl, { weight: 700, size: 13, fill: on ? "#fff" : C.ink });
    });
    g += R(40, 118, 560, 112, { fill: C.accS, stroke: C.acc, sw: 1.5 });
    g += T(64, 150, `${h[0]} — ${h[1]}`, { anchor: "start", size: 18, weight: 700, fill: C.acc });
    g += T(64, 186, h[2], { anchor: "start", size: 13, fill: C.ink });
    return { cap: "Click each horizon: fix reliability and security first, digitize workflows second, add AI radar third.", svg: svg(g, 250) };
  }, {
    noBar: 1, state: { h: "h1" },
    controls: btns("h", [["h1", "0–90 Days"], ["h2", "3–9 Months"], ["h3", "9–18 Months"]], "h1"),
    bind: (el, st) => segBind(el, "h", st, "h"),
  });

  S["d5-interview-pitch:ip2"] = el => scene(el, 1, (t, st) => {
    const kpi = {
      tab: ["Field Tablets", "\"Buy Android devices\"", "\"Save 90 min/day per officer, zero re-entry errors, 50% faster TAT\""],
      eod: ["CBS + SSD + DR", "\"Upgrade servers & RAID\"", "\"Cut EOD from 3h to 20m; guarantee RPO ≤ 15m, RTO ≤ 2h\""],
      ai: ["AI Early Warning", "\"Deploy XGBoost ML\"", "\"Flag trouble at Day 7 instead of Day 45, protecting crores in profit\""],
      sec: ["MFA + VAPT", "\"Tighten firewall ports\"", "\"Prevent ransomware outages and pass NRB cyber audits cleanly\""],
    }[st.k];
    let g = Tag(40, 28, "IT-to-Board KPI Translator");
    g += Box(40, 60, 260, 88, "Jargon (Avoid)", { sub: kpi[1], bad: true, size: 13 });
    g += L(300, 104, 340, 104, { stroke: C.good, arrow: 1 });
    g += Box(340, 60, 260, 88, "Banking KPI (Say This)", { sub: kpi[2].slice(0, 36) + "…", hl: true, size: 13 });
    g += R(40, 168, 560, 58, { fill: C.goodS, stroke: C.good });
    g += T(60, 202, kpi[2], { anchor: "start", size: 13.5, weight: 700, fill: C.good });
    return { cap: "Always translate technical upgrades into Cost, Turnaround Time (TAT), PAR reduction or NRB compliance.", svg: svg(g, 245) };
  }, {
    noBar: 1, state: { k: "tab" },
    controls: btns("k", [["tab", "Tablets"], ["eod", "CBS / DR"], ["ai", "AI EWS"], ["sec", "Security"]], "tab"),
    bind: (el, st) => segBind(el, "k", st, "k"),
  });

  S["d5-interview-pitch:ip3"] = el => scene(el, 1, (t, st) => {
    let g = Tag(40, 28, "The Bridge Formula: Your Strengths → Level 9 Leadership");
    g += Box(40, 64, 160, 118, "Your Edge", { sub: "Security · Code · Forensics", hl: true });
    g += L(200, 123, 240, 123, { stroke: C.ink, arrow: 1 });
    g += Box(240, 64, 160, 118, "MFI Fluency", { sub: "CBS · PAR · CIB · Kendra" });
    g += L(400, 123, 440, 123, { stroke: C.good, arrow: 1 });
    g += Box(440, 64, 160, 118, "Sr. Mgr (IT)", { sub: "SLA · UAT · NRB · Vision", hl: true });
    g += T(320, 218, "Never bluff — lead with governance, security rigor and rapid domain execution.", { size: 13.5, weight: 600, fill: C.ink2 });
    return { cap: "Combine technical/cyber mastery + deep MFI operational study + executive vendor/UAT leadership.", svg: svg(g, 245) };
  }, { noBar: 1 });

  S["d5-interview-pitch:ip4"] = el => scene(el, 1, (t, st) => {
    const qa = {
      sla: ["Slow CBS Vendor?", "Track ticket SLAs, reproduce in UAT, enforce AMC escalation & keep APIs/data portable."],
      offline: ["No 4G in Hills?", "Encrypted offline SQLite on tablets + UUID idempotent sync + branch 4G failover."],
      ransom: ["Branch Ransomware?", "VLAN isolation + blocked SMB/RDP + EDR containment + immutable 3-2-1 backup restore."],
      nrb: ["NRB IT Audit?", "Maker–Checker, quarterly access audits, UAT sign-off, annual VAPT & live DR drills."],
    }[st.q];
    let g = Tag(40, 28, "45-Second Panel Answer Drill");
    g += R(40, 54, 560, 155, { fill: C.soft, stroke: C.ink, sw: 1.5 });
    g += T(64, 92, qa[0], { anchor: "start", size: 20, weight: 700, fill: C.acc });
    g += T(64, 134, qa[1], { anchor: "start", size: 14, fill: C.ink });
    g += Tag(64, 182, "Format: Principle → Concrete Action → Business Outcome", { fill: C.mute });
    return { cap: "Pick a tough panel question and rehearse answering out loud in under 45 seconds.", svg: svg(g, 230) };
  }, {
    noBar: 1, state: { q: "sla" },
    controls: btns("q", [["sla", "Vendor SLA"], ["offline", "Hill 4G Out"], ["ransom", "Ransomware"], ["nrb", "NRB Audit"]], "sla"),
    bind: (el, st) => segBind(el, "q", st, "q"),
  });

  S["d5-interview-pitch:ip5"] = el => scene(el, 6, t => {
    const stages = [["1. Shadow", "Visit Centres"], ["2. Pilot", "3–5 branches"], ["3. Champions", "Train super-users"], ["4. Scale", "80+ branches"]];
    const k = Math.min(3, Math.floor(t / 1.5));
    let g = Tag(40, 28, "Change Management: Zero-Friction Rollout");
    stages.forEach(([a, b], i) => {
      const x = 40 + i * 148;
      if (i < 3) g += L(x + 128, 122, x + 148, 122, { stroke: C.good, arrow: 1 });
      g += Box(x, 92, 128, 60, a, { sub: b, hl: i === k });
    });
    g += T(320, 198, "WIIFM for Field Officers: finish at 4 PM instead of re-typing paper sheets until 6 PM!", { size: 13.5, weight: 600, fill: C.good });
    return { cap: "Rollouts succeed when you listen in the field first, pilot in 3–5 branches, and show staff how it saves their evening.", svg: svg(g, 235) };
  });

  S["d5-interview-pitch:ip6"] = el => scene(el, 1, (t, st) => {
    let g = Tag(40, 28, "Unified Narrative Across Both Presentations");
    g += Box(40, 74, 170, 96, "Deck 1 · Compulsory", { sub: "Nepal MFI Stress & GBLBSL Strategy", size: 12 });
    g += L(210, 122, 240, 122, { stroke: C.acc, arrow: 1 });
    g += Box(240, 74, 165, 96, "IT/AI Engine", { sub: "Tablets · CIB · CBS · AI", hl: true, size: 12 });
    g += L(405, 122, 435, 122, { stroke: C.good, arrow: 1 });
    g += Box(435, 74, 165, 96, "Outcome", { sub: "Lower Cost · Low PAR · Trust", hl: true, size: 12 });
    g += T(320, 208, "Strategy defines WHAT GBLBSL must win; IT/AI defines HOW it scales safely.", { size: 14, weight: 600, fill: C.ink2 });
    return { cap: "Connect both presentations into one memorable thesis for the selection panel.", svg: svg(g, 240) };
  }, { noBar: 1 });

  S["d5-interview-pitch:ip7"] = el => scene(el, 1, (t, st) => {
    const checks = [
      "Compulsory deck strictly ≤ 10 PowerPoint slides",
      "Both decks saved as .pptx AND .pdf on USB + Email",
      "Rehearsed out loud (~10 min timing + crisp Q&A)",
      "Roll 306 · Sat 2083/09/04, 1:15 PM · Butwal Head Office",
    ];
    let g = Tag(40, 28, "Final 24-Hour Ready Checklist · Roll 306");
    checks.forEach((c, i) => {
      const y = 52 + i * 48;
      g += R(40, y, 560, 38, { rx: 7, fill: C.goodS, stroke: C.good });
      g += Check(62, y + 19) + T(84, y + 24, c, { anchor: "start", size: 13.5, weight: 600 });
    });
    return { cap: "You have the technical depth, the microfinance economics, and both presentations mapped. Go own the room!", svg: svg(g, 255) };
  }, { noBar: 1 });

  window.Visuals = {
    has: key => !!S[key],
    mount(el, key) { return S[key] ? S[key](el) : () => {}; },
  };
})();
