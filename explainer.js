/* Narrated explainer player. Content: content/explainers.json, keyed by track id (overview) or module id (deep dive).
   Scene types: points, stats, flow, timeline, compare, bars, grid, quote. Elements with .rv reveal in step with the narration.
   Voice: recorded clips in audio/<key>-NN.mp3 if present, otherwise the browser's voices (natural / Indian English first). */
(function () {
  let data = null;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const I = {
    play: `<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`,
    pause: `<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>`,
    prev: `<svg viewBox="0 0 16 16" width="15" height="15"><path d="M3 2.5h2v11H3zM14 2.5v11L6 8z" fill="currentColor"/></svg>`,
    next: `<svg viewBox="0 0 16 16" width="15" height="15"><path d="M11 2.5h2v11h-2zM2 2.5v11L10 8z" fill="currentColor"/></svg>`,
    cc: `<svg viewBox="0 0 16 16" width="16" height="16"><rect x="1.5" y="3" width="13" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7 6.6a2 2 0 1 0 0 2.8M12 6.6a2 2 0 1 0 0 2.8" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
    arrow: `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  };
  const load = () => data ? Promise.resolve(data) : fetch("content/explainers.json").then(r => r.json()).then(d => (data = d));
  const words = s => s.split(/\s+/).filter(Boolean).length;
  const minutes = ex => Math.max(1, Math.round(ex.scenes.reduce((a, s) => a + words(s.say), 0) / 2.5 / 60));

  /* ---------- scene visuals ---------- */
  function visual(s) {
    const t = s.t || "points";
    if (t === "points") return `<div class="xsplit"><ul class="xpts">${s.points.map(p => `<li class="rv">${esc(p)}</li>`).join("")}</ul>
      ${s.img ? `<div class="xart"><div class="xblob"></div><svg class="xring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/></svg><img src="img/${s.img}.webp" alt=""></div>` : ""}</div>`;
    if (t === "stats") return `<div class="xstats n${s.stats.length}">${s.stats.map(([v, l]) => `<div class="rv"><b data-v="${esc(v)}">${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div>`;
    if (t === "flow") return `<div class="xflow ${s.steps.length > 4 ? "long" : ""}">${s.steps.map((x, k) => `<div class="rv"><i>${pad(k + 1)}</i><span>${esc(x)}</span></div>`).join(`<em class="rv">${I.arrow}</em>`)}</div>`;
    if (t === "timeline") return `<div class="xtl n${s.items.length}">${s.items.map(([w, x]) => `<div class="rv"><i></i><b>${esc(w)}</b><span>${esc(x)}</span></div>`).join("")}</div>`;
    if (t === "compare") return `<div class="xcmp">${s.cols.map((c, k) => `<div class="c${k}"><h4 class="rv">${esc(c.h)}</h4><ul>${c.items.map(x => `<li class="rv">${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div>`;
    if (t === "bars") { const max = Math.max(...s.bars.map(b => b[1])); return `<div class="xbars">${s.bars.map(([l, v, sh]) => `<div class="rv"><span>${esc(l)}</span><div><i style="--w:${(v / max * 100).toFixed(1)}%"></i></div><b>${esc(sh)}</b></div>`).join("")}</div>`; }
    if (t === "grid") return `<div class="xgrid n${s.cells.length}">${s.cells.map(([h, x]) => `<div class="rv"><b>${esc(h)}</b><span>${esc(x)}</span></div>`).join("")}</div>`;
    if (t === "quote") return `<div class="xquote">${s.sub ? `<p class="rv">${esc(s.sub)}</p>` : ""}</div>`;
    return "";
  }
  function countUp(el) {   // animate "225,646" / "11.89%" style numbers when revealed
    const raw = el.dataset.v, m = raw.match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/); if (!m || el.dataset.done) return;
    el.dataset.done = 1;
    const target = parseFloat(m[2].replace(/,/g, "")), dec = (m[2].split(".")[1] || "").length, comma = m[2].includes(","), t0 = performance.now();
    const step = now => { const f = Math.min((now - t0) / 900, 1), e = 1 - Math.pow(1 - f, 3);
      let n = (target * e).toFixed(dec); if (comma) n = Number(n).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      el.textContent = m[1] + n + m[3]; if (f < 1 && el.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------- player ---------- */
  function mount(root, key, manifest, opts = {}) {
    let alive = true, i = 0, playing = false, raf = 0, ttsStart = 0, ttsDur = 0, usingTTS = false, spokenWord = -1, speakToken = 0, voiceChoice = "studio", studio = false;
    const cleanup = [], audio = new Audio(); audio.preload = "auto";
    const $ = id => root.querySelector("#" + id);
    const rate = () => parseFloat($("xrate")?.value || "1");
    const track = manifest.tracks.find(t => t.id === key);
    const back = opts.embedded ? "" : `<a href="#/t/${key}" class="back">← ${esc((track?.title || "").toUpperCase())}</a>
      <div class="label" style="margin-top:28px">Overview · ${esc(track?.title || "")}</div><h1 id="xtitle">Loading…</h1>`;
    root.innerHTML = `${back}
      <div class="xstage paused" id="xstage" tabindex="0"><div class="xscene" id="xscene"></div>
        <button class="xbig" id="xbig" aria-label="Play">${I.play}</button></div>
      <div class="xsegs" id="xsegs"></div>
      <div class="xbar"><button class="iconbtn" id="xprev" aria-label="Previous scene">${I.prev}</button>
        <button class="iconbtn xplay" id="xplay" aria-label="Play or pause">${I.play}</button>
        <button class="iconbtn" id="xnext" aria-label="Next scene">${I.next}</button>
        <span class="xcount" id="xcount"></span><span style="flex:1"></span>
        <label class="xsel"><span>Voice</span><select id="xvoice"></select></label>
        <label class="xsel"><span>Speed</span><select id="xrate"><option value="0.9">0.9×</option><option value="1">1×</option><option value="1.1">1.1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select></label>
        <button class="iconbtn on" id="xcc" aria-label="Captions">${I.cc}</button></div>
      <p class="xcap" id="xcap"></p>
      <div class="label" style="margin-top:8px">Chapters</div><ol class="xchap" id="xchap"></ol>
      ${opts.embedded ? "" : `<div class="row"><a class="btn" href="#/t/${key}">Go to the ${esc(track?.title || "")} modules</a></div>`}`;

    load().then(async d => {
      if (!alive) return;
      const X = d[key]; if (!X) { $("xscene").innerHTML = `<div class="xpad"><h2 class="xh">No video for this module yet.</h2></div>`; return; }
      const S = X.scenes;
      if ($("xtitle")) $("xtitle").textContent = X.title;
      $("xsegs").innerHTML = S.map((_, k) => `<button data-k="${k}" aria-label="Scene ${k + 1}"><i></i></button>`).join("");
      $("xchap").innerHTML = S.map((s, k) => `<li data-k="${k}"><span>${pad(k + 1)}</span><b>${esc(s.title)}</b><em>${esc(s.kicker)}</em></li>`).join("");
      root.querySelectorAll("[data-k]").forEach(b => b.onclick = () => go(+b.dataset.k, true));

      function render() {
        const s = S[i], t = s.t || "points";
        $("xscene").className = "xscene t-" + t;
        $("xscene").innerHTML = `<div class="xpad"><div class="xkick">${pad(i + 1)} · ${esc(s.kicker)}</div>
            <h2 class="xh">${s.title.split(" ").map((w, k) => `<span style="animation-delay:${100 + k * 45}ms">${esc(w)}</span>`).join(" ")}</h2>${visual(s)}</div>`;
        $("xcap").innerHTML = s.say.split(" ").map(w => `<span>${esc(w)}</span>`).join(" ");
        $("xcount").textContent = `${pad(i + 1)} / ${pad(S.length)} · ~${minutes(X)} min`;
        $("xsegs").querySelectorAll("button").forEach((b, k) => { b.classList.toggle("done", k < i); b.querySelector("i").style.width = k < i ? "100%" : "0"; });
        $("xchap").querySelectorAll("li").forEach((li, k) => { li.classList.toggle("on", k === i); li.classList.toggle("seen", k < i); });
      }
      function frac() {
        const nw = $("xcap").children.length || 1;
        if (usingTTS) return spokenWord >= 0 ? Math.min((spokenWord + 0.5) / nw, 1) : Math.min((performance.now() - ttsStart) / 1000 * rate() / ttsDur, 1);
        return Math.min(audio.currentTime / (audio.duration || 1e9), 1);
      }
      function progress() {
        if (!alive) return;
        const f = frac();
        const seg = $("xsegs").children[i]; if (seg) seg.querySelector("i").style.width = (f * 100) + "%";
        const rv = $("xscene").querySelectorAll(".rv"), n = rv.length;
        rv.forEach((el, k) => {   // reveal items in order over the first ~80% of the narration
          const on = f >= 0.04 + k * (0.76 / Math.max(n, 1));
          if (on && !el.classList.contains("on")) { el.classList.add("on"); el.querySelectorAll("b[data-v]").forEach(countUp); }
        });
        const ws = $("xcap").children, w = Math.floor(f * ws.length);
        for (let k = 0; k < ws.length; k++) ws[k].className = k < w ? "said" : k === w ? "now" : "";
        if (playing) raf = requestAnimationFrame(progress);
      }
      function setPlaying(p) {
        playing = p; $("xplay").innerHTML = p ? I.pause : I.play; $("xstage").classList.toggle("paused", !p);
        cancelAnimationFrame(raf); if (p) raf = requestAnimationFrame(progress);
      }
      function speak() { // browser voice, one sentence at a time (Chrome cuts long utterances)
        if (!window.speechSynthesis) { setPlaying(false); return; }
        usingTTS = true; spokenWord = -1; speechSynthesis.cancel();
        const text = S[i].say, starts = []; text.replace(/\S+/g, (m, o) => { starts.push(o); return m; });
        const sentences = []; text.replace(/[^.!?]+[.!?]*\s*/g, (m, o) => { sentences.push([m, o]); return m; });
        ttsDur = starts.length / 2.6; ttsStart = performance.now();
        const v = speechSynthesis.getVoices().find(x => x.voiceURI === voiceChoice), token = ++speakToken;
        sentences.forEach(([sent, off], k) => {
          const u = new SpeechSynthesisUtterance(sent.trim()); u.rate = rate();
          if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-IN";
          u.onboundary = e => { if (e.name && e.name !== "word") return; const g = off + e.charIndex; let w = 0; while (w + 1 < starts.length && starts[w + 1] <= g) w++; spokenWord = w; };
          if (k === sentences.length - 1) u.onend = () => { if (alive && playing && token === speakToken) next(); };
          speechSynthesis.speak(u);
        });
        setPlaying(true);
      }
      function start() {
        usingTTS = false; window.speechSynthesis?.cancel(); speakToken++;
        if (voiceChoice !== "studio") { audio.removeAttribute("src"); speak(); return; }
        audio.src = `audio/${key}-${pad(i + 1)}.mp3`; audio.playbackRate = rate();
        audio.play().then(() => setPlaying(true)).catch(err => { if (err?.name === "NotAllowedError") setPlaying(false); else speak(); });
      }
      function go(k, autoplay) {
        if (k < 0 || k >= S.length) return;
        i = k; audio.pause(); window.speechSynthesis?.cancel(); speakToken++; $("xstage").classList.remove("ended"); render();
        if (autoplay) start(); else { setPlaying(false); progress(); }
      }
      function next() {
        if (i < S.length - 1) setTimeout(() => alive && playing && go(i + 1, true), 600);
        else { setPlaying(false); $("xsegs").children[i].querySelector("i").style.width = "100%"; $("xstage").classList.add("ended"); }
      }
      function toggle() {
        if (playing) { audio.pause(); window.speechSynthesis?.pause(); setPlaying(false); return; }
        if ($("xstage").classList.contains("ended")) return go(0, true);
        if (usingTTS && window.speechSynthesis?.paused) { speechSynthesis.resume(); setPlaying(true); return; }
        if (!usingTTS && audio.getAttribute("src") && audio.currentTime > 0 && !audio.ended) { audio.play().then(() => setPlaying(true)); return; }
        start();
      }
      audio.onended = () => next();
      audio.onerror = () => { if (alive && voiceChoice === "studio" && audio.getAttribute("src")) speak(); };
      $("xplay").onclick = toggle; $("xbig").onclick = toggle;
      $("xprev").onclick = () => go(i - 1, true); $("xnext").onclick = () => go(i + 1, true);
      $("xcc").onclick = () => { $("xcc").classList.toggle("on"); $("xcap").classList.toggle("hide"); };

      // voices: recorded clips if present, then this browser's English voices, natural / Indian English first
      const VKEY = "explainer-voice-v2", RKEY = "explainer-rate";
      $("xrate").value = localStorage.getItem(RKEY) || "1";
      $("xrate").onchange = () => { localStorage.setItem(RKEY, $("xrate").value); audio.playbackRate = rate(); if (playing && usingTTS) start(); };
      const score = v => { const n = v.name.toLowerCase(); let s = 0;
        if (/natural|neural|online|premium|enhanced/.test(n)) s += 40;
        if (/^en-in/i.test(v.lang)) s += 20; else if (/^en-gb/i.test(v.lang)) s += 10; else if (/^en-us/i.test(v.lang)) s += 6;
        if (/google/.test(n)) s += 8; return s; };
      const nice = v => v.name.replace(/^Microsoft\s+/, "").replace(/\s+Online \(Natural\)/, " (natural)").replace(/\s+-\s+English.*$/, "") + " · " + v.lang.replace(/^en-/i, "");
      function fillVoices() {
        const vs = (window.speechSynthesis?.getVoices() || []).filter(v => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a));
        $("xvoice").innerHTML = (studio ? `<option value="studio">Recorded voice</option>` : "") + vs.map(v => `<option value="${esc(v.voiceURI)}">${esc(nice(v))}</option>`).join("");
        const saved = localStorage.getItem(VKEY), list = [...$("xvoice").options].map(o => o.value);
        voiceChoice = list.includes(saved) ? saved : (list[0] || "studio"); $("xvoice").value = voiceChoice;
      }
      $("xvoice").onchange = () => { voiceChoice = $("xvoice").value; localStorage.setItem(VKEY, voiceChoice); if (playing) start(); };
      fillVoices();
      if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { const was = voiceChoice; fillVoices(); if (was !== voiceChoice && playing) start(); };

      const onKey = e => {
        if (e.target.closest("input,textarea,select")) return;
        if (e.code === "Space") { e.preventDefault(); toggle(); }
        if (e.code === "ArrowRight") go(i + 1, true);
        if (e.code === "ArrowLeft") go(i - 1, true);
      };
      document.addEventListener("keydown", onKey);
      cleanup.push(() => document.removeEventListener("keydown", onKey));
      i = Math.min(Math.max(opts.start || 0, 0), S.length - 1);
      render(); progress();
      // recorded narration (Kokoro, voice af_heart) is the default whenever the clips exist
      const head = await fetch(`audio/${key}-01.mp3`, { method: "HEAD" }).then(r => r.ok).catch(() => false);
      if (!alive) return;
      if (head) { studio = true; fillVoices(); if (!localStorage.getItem(VKEY)) { voiceChoice = "studio"; $("xvoice").value = "studio"; } }
      if (document.body.classList.contains("static")) { $("xscene").querySelectorAll(".rv").forEach(el => el.classList.add("on")); return; } // screenshot mode
      if (opts.autoplay !== false) start();
    });
    return () => { alive = false; if (window.speechSynthesis) speechSynthesis.onvoiceschanged = null; audio.pause(); audio.removeAttribute("src");
      window.speechSynthesis?.cancel(); cancelAnimationFrame(raf); cleanup.forEach(f => f()); };
  }
  window.Explainer = { mount, minutes, load, get: k => data?.[k] };
})();
