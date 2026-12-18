/* Narrated explainer player: animated scenes synced to voice-over clips (audio/<track>-NN.mp3, made with Kokoro TTS).
   Content: content/explainers.json. Falls back to the browser's speech engine if a clip is missing. */
(function () {
  let data = null;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const I = {
    play: `<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`,
    pause: `<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>`,
    prev: `<svg viewBox="0 0 16 16" width="15" height="15"><path d="M3 2.5h2v11H3zM14 2.5v11L6 8z" fill="currentColor"/></svg>`,
    next: `<svg viewBox="0 0 16 16" width="15" height="15"><path d="M11 2.5h2v11h-2zM2 2.5v11L10 8z" fill="currentColor"/></svg>`,
    cc: `<svg viewBox="0 0 16 16" width="16" height="16"><rect x="1.5" y="3" width="13" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7 6.6a2 2 0 1 0 0 2.8M12 6.6a2 2 0 1 0 0 2.8" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>`,
  };

  function mount(root, tid, manifest) {
    let alive = true, i = 0, playing = false, raf = 0, ttsTimer = 0, ttsStart = 0, ttsDur = 0, usingTTS = false, spokenWord = -1, speakToken = 0, voiceChoice = "studio";
    const rate = () => parseFloat(root.querySelector("#xrate")?.value || "1");
    const audio = new Audio(); audio.preload = "auto";
    const track = manifest.tracks.find(t => t.id === tid);
    root.innerHTML = `<a href="#/t/${tid}" class="back">← ${esc(track.title.toUpperCase())}</a>
      <div class="label" style="margin-top:28px">Explainer · ${esc(track.title)}</div><h1 id="xtitle">Loading…</h1>
      <div class="xstage" id="xstage" tabindex="0"><div class="xscene" id="xscene"></div>
        <button class="xbig" id="xbig" aria-label="Play">${I.play}</button></div>
      <div class="xsegs" id="xsegs"></div>
      <div class="xbar"><button class="iconbtn" id="xprev" aria-label="Previous scene">${I.prev}</button>
        <button class="iconbtn xplay" id="xplay" aria-label="Play or pause">${I.play}</button>
        <button class="iconbtn" id="xnext" aria-label="Next scene">${I.next}</button>
        <span class="xcount" id="xcount"></span><span style="flex:1"></span>
        <label class="xsel"><span>Voice</span><select id="xvoice"></select></label>
        <label class="xsel"><span>Speed</span><select id="xrate"><option value="0.9">0.9×</option><option value="1">1×</option><option value="1.1">1.1×</option><option value="1.25">1.25×</option></select></label>
        <button class="iconbtn on" id="xcc" aria-label="Captions">${I.cc}</button></div>
      <p class="xcap" id="xcap"></p>
      <div class="row"><a class="btn" href="#/t/${tid}">Go to the ${esc(track.title)} modules</a></div>`;
    const $ = id => root.querySelector("#" + id);

    const ready = data ? Promise.resolve(data) : fetch("content/explainers.json").then(r => r.json()).then(d => (data = d));
    ready.then(d => {
      if (!alive) return;
      const X = d[tid]; $("xtitle").textContent = X.title;
      $("xsegs").innerHTML = X.scenes.map((_, k) => `<button data-k="${k}" aria-label="Scene ${k + 1}"><i></i></button>`).join("");
      $("xsegs").querySelectorAll("button").forEach(b => b.onclick = () => go(+b.dataset.k, true));
      const S = X.scenes;

      function render() {
        const s = S[i];
        $("xscene").innerHTML = `<div class="xtext"><div class="xkick">${pad(i + 1)} · ${esc(s.kicker)}</div>
            <h2 class="xh">${s.title.split(" ").map((w, k) => `<span style="animation-delay:${120 + k * 55}ms">${esc(w)}</span>`).join(" ")}</h2>
            <ul class="xpts">${s.points.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div>
          <div class="xart"><div class="xblob"></div><svg class="xring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/></svg>
            <img src="img/${s.img}.webp" alt=""></div>`;
        $("xcap").innerHTML = s.say.split(" ").map(w => `<span>${esc(w)}</span>`).join(" ");
        $("xcount").textContent = `${pad(i + 1)} / ${pad(S.length)}`;
        $("xsegs").querySelectorAll("button").forEach((b, k) => { b.classList.toggle("done", k < i); b.querySelector("i").style.width = k < i ? "100%" : "0"; });
      }
      function progress() {
        if (!alive) return;
        const nw = $("xcap").children.length || 1;
        const t = usingTTS ? (performance.now() - ttsStart) / 1000 * rate() : audio.currentTime;
        const dur = usingTTS ? ttsDur : (audio.duration || 1);
        // with a browser voice, follow its word-boundary events when it sends them; otherwise estimate from time
        const f = usingTTS && spokenWord >= 0 ? Math.min((spokenWord + 0.5) / nw, 1) : Math.min(t / dur, 1);
        const seg = $("xsegs").children[i]; if (seg) seg.querySelector("i").style.width = (f * 100) + "%";
        // reveal points through the scene, highlight the caption word being spoken
        $("xscene").querySelectorAll(".xpts li").forEach((li, k, all) => li.classList.toggle("on", f >= 0.12 + k * (0.62 / all.length)));
        const words = $("xcap").children, w = Math.floor(f * words.length);
        for (let k = 0; k < words.length; k++) words[k].className = k < w ? "said" : k === w ? "now" : "";
        if (playing) raf = requestAnimationFrame(progress);
      }
      function setPlaying(p) {
        playing = p; $("xplay").innerHTML = p ? I.pause : I.play; $("xstage").classList.toggle("paused", !p);
        cancelAnimationFrame(raf); if (p) raf = requestAnimationFrame(progress);
      }
      function speakFallback() { // browser voice, one sentence at a time (long utterances get cut off in Chrome)
        if (!window.speechSynthesis) return;
        usingTTS = true; spokenWord = -1; speechSynthesis.cancel();
        const text = S[i].say, starts = []; text.replace(/\S+/g, (m, o) => { starts.push(o); return m; });
        const sentences = []; text.replace(/[^.!?]+[.!?]*\s*/g, (m, o) => { sentences.push([m, o]); return m; });
        ttsDur = starts.length / 2.6; ttsStart = performance.now();
        const v = speechSynthesis.getVoices().find(x => x.voiceURI === voiceChoice);
        const token = ++speakToken;
        sentences.forEach(([sent, off], k) => {
          const u = new SpeechSynthesisUtterance(sent.trim()); u.rate = rate();
          if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-IN";
          u.onboundary = e => { if (e.name && e.name !== "word") return; const g = off + e.charIndex; let w = 0; while (w + 1 < starts.length && starts[w + 1] <= g) w++; spokenWord = w; };
          if (k === sentences.length - 1) u.onend = () => { if (alive && playing && token === speakToken) { if (i === S.length - 1) $("xstage").dataset.done = 1; next(); } };
          speechSynthesis.speak(u);
        });
        setPlaying(true);
      }
      function start() {
        usingTTS = false; window.speechSynthesis?.cancel(); clearTimeout(ttsTimer); speakToken++;
        if (voiceChoice !== "studio") { audio.removeAttribute("src"); speakFallback(); return; }
        audio.src = `audio/${tid}-${pad(i + 1)}.mp3`;
        audio.play().then(() => setPlaying(true)).catch(err => {
          if (err && err.name === "NotAllowedError") { setPlaying(false); return; }
          if (window.speechSynthesis) speakFallback();
        });
      }
      function go(k, autoplay) {
        if (k < 0 || k >= S.length) return;
        i = k; audio.pause(); window.speechSynthesis?.cancel(); render();
        if (autoplay) start(); else { setPlaying(false); progress(); }
      }
      function next() { if (i < S.length - 1) setTimeout(() => alive && go(i + 1, true), 700); else { setPlaying(false); $("xsegs").children[i].classList.add("done"); $("xstage").classList.add("ended"); } }
      function toggle() {
        $("xstage").classList.remove("ended");
        if (playing) { audio.pause(); window.speechSynthesis?.pause(); setPlaying(false); }
        else if (usingTTS && speechSynthesis.paused) { speechSynthesis.resume(); ttsStart = performance.now() - (performance.now() - ttsStart); setPlaying(true); }
        else if (audio.src && !audio.ended && audio.currentTime > 0) audio.play().then(() => setPlaying(true));
        else if (i === S.length - 1 && $("xstage").dataset.done) go(0, true);
        else start();
      }
      audio.onended = () => { if (i === S.length - 1) $("xstage").dataset.done = 1; next(); };
      audio.onerror = () => { if (alive && voiceChoice === "studio" && audio.getAttribute("src")) speakFallback(); };
      // voice picker: recorded clips (if present) + this browser's English voices, natural / Indian-English first
      const VKEY = "explainer-voice", RKEY = "explainer-rate";
      $("xrate").value = localStorage.getItem(RKEY) || "1";
      $("xrate").onchange = () => { localStorage.setItem(RKEY, $("xrate").value); if (playing) start(); };
      function score(v) {
        let s = 0; const n = v.name.toLowerCase();
        if (/natural|neural|online|premium|enhanced/.test(n)) s += 40;
        if (/^en-in/i.test(v.lang)) s += 20; else if (/^en-gb/i.test(v.lang)) s += 10; else if (/^en-us/i.test(v.lang)) s += 6;
        if (/google/.test(n)) s += 8;
        return s;
      }
      let studio = false;
      function fillVoices() {
        const vs = (window.speechSynthesis?.getVoices() || []).filter(v => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a));
        const nice = v => v.name.replace(/^Microsoft\s+/, "").replace(/\s+Online \(Natural\)/, " (natural)").replace(/\s+-\s+English.*$/, "") + " · " + v.lang.replace(/^en-/i, "");
        $("xvoice").innerHTML = (studio ? `<option value="studio">Recorded (Kokoro)</option>` : "") + vs.map(v => `<option value="${esc(v.voiceURI)}">${esc(nice(v))}</option>`).join("");
        const saved = localStorage.getItem(VKEY), opts = [...$("xvoice").options].map(o => o.value);
        voiceChoice = opts.includes(saved) ? saved : (opts[0] || "studio");
        $("xvoice").value = voiceChoice;
      }
      $("xvoice").onchange = () => { voiceChoice = $("xvoice").value; localStorage.setItem(VKEY, voiceChoice); start(); };
      fillVoices();
      if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { const was = voiceChoice; fillVoices(); if (was !== voiceChoice && playing) start(); };
      fetch(`audio/${tid}-01.mp3`, { method: "HEAD" }).then(r => { if (r.ok) { studio = true; fillVoices(); } }).catch(() => {});
      $("xplay").onclick = toggle; $("xbig").onclick = toggle;
      $("xprev").onclick = () => go(i - 1, true); $("xnext").onclick = () => go(i + 1, true);
      $("xcc").onclick = () => { $("xcc").classList.toggle("on"); $("xcap").classList.toggle("hide"); };
      const onKey = e => {
        if (e.target.closest("input,textarea")) return;
        if (e.code === "Space") { e.preventDefault(); toggle(); }
        if (e.code === "ArrowRight") go(i + 1, true);
        if (e.code === "ArrowLeft") go(i - 1, true);
      };
      document.addEventListener("keydown", onKey);
      cleanup.push(() => document.removeEventListener("keydown", onKey));
      render(); progress(); start();
    });
    const cleanup = [];
    return () => { alive = false; if (window.speechSynthesis) speechSynthesis.onvoiceschanged = null; audio.pause(); audio.src = ""; window.speechSynthesis?.cancel(); cancelAnimationFrame(raf); cleanup.forEach(f => f()); };
  }
  window.Explainer = { mount };
})();
