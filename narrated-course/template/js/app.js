// Narrated course runtime. Reads window.Course (course.json), window.CourseAudio (timings from tts.py)
// and window.CourseLabs (lab plugins). Routes: #welcome, #<lesson id>, #finale.
(() => {
  "use strict";
  const C = window.Course, lessons = C.lessons, audioInfo = window.CourseAudio || {}, labKinds = window.CourseLabs || {};
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const view = $("view"), rail = $("rail");
  const units = C.units.map(u => u.name), blurb = name => C.units.find(u => u.name === name)?.blurb || "";
  const KEY = "course-progress-" + (C.id || C.title);
  document.title = C.title; $("brand-name").textContent = C.title; $("mark").textContent = C.mark || C.title.slice(0, 2).toUpperCase();

  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { state = {}; }
  state.records ??= {}; state.pos ??= {}; state.heard ??= {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked: session-only */ } };
  const rec = id => state.records[id] ??= {};
  const hasLab = l => Boolean(l.lab && labKinds[l.lab.kind]);
  const complete = id => { const l = lessons.find(x => x.id === id), r = rec(id); return (!hasLab(l) || r.lab) && (!l.quiz?.length || r.quiz); };
  const doneCount = () => lessons.filter(l => complete(l.id)).length;

  function renderNav(route) {
    const item = (href, n, t, s, ok) => `<a class="nav-item" href="#${href}"${route === href ? ' aria-current="page"' : ""}><span class="n">${n}</span><span><strong>${esc(t)}</strong><small>${esc(s)}</small></span><span class="ok">${ok ? "✓" : ""}</span></a>`;
    let html = item("welcome", "00", "Welcome", "Start here · how the course works");
    for (const u of units) {
      html += `<p class="unit">${esc(u)}</p>`;
      for (const l of lessons.filter(x => x.unit === u)) html += item(l.id, String(lessons.indexOf(l) + 1).padStart(2, "0"), l.title, l.short, complete(l.id));
    }
    html += `<p class="unit">Finish</p>` + item("finale", String(lessons.length + 1).padStart(2, "0"), "Course wrap-up", "What you learned · next steps");
    rail.innerHTML = html;
    const n = doneCount();
    $("overall-label").textContent = `${n} of ${lessons.length} lessons`;
    $("overall-bar").style.width = `${100 * n / lessons.length}%`;
  }
  $("menu").addEventListener("click", () => { const o = rail.classList.toggle("open"); $("menu").setAttribute("aria-expanded", String(o)); });

  // ---------- narrated player ----------
  const PLAY = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" fill="currentColor"/></svg>';
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  let audios = [];
  const stopAll = except => audios.forEach(a => { if (a !== except) a.pause(); });

  function playerHTML(track, segs) {
    const info = audioInfo[track];
    return `<div class="player">
      <div class="stage"><span class="start-hint">${info ? `${fmt(info.duration)} · press play` : ""}</span>
        <p class="k"></p><h3></h3><div><p class="note"></p><div class="lines"></div></div></div>
      <div class="caption" aria-live="polite"></div>
      <div class="controls">
        <button class="play" type="button" aria-label="Play narration">${PLAY}</button>
        <input class="scrub" type="range" min="0" max="${info ? info.duration : 0}" step="0.1" value="0" aria-label="Seek narration">
        <span class="time">0:00 / ${info ? fmt(info.duration) : "–"}</span>
        <label class="time">Speed <select aria-label="Playback speed"><option value="0.85">0.85×</option><option value="1" selected>1×</option><option value="1.15">1.15×</option><option value="1.3">1.3×</option></select></label>
      </div>
      <nav class="chapters" aria-label="Chapters">${segs.map((s, i) => `<button type="button" data-ch="${i}">${esc(s.chip || s.title)}</button>`).join("")}</nav>
      <details class="transcript"><summary>Read the transcript</summary><div>${segs.map(s => `<h4>${esc(s.title)}</h4><p>${esc(s.text)}</p>`).join("")}</div></details>
    </div>`;
  }

  function mountPlayer(el, track, segs) {
    const info = audioInfo[track];
    const stage = el.querySelector(".stage"), cap = el.querySelector(".caption"), btn = el.querySelector(".play");
    const scrub = el.querySelector(".scrub"), time = el.querySelector(".time"), speed = el.querySelector("select");
    const chips = [...el.querySelectorAll("[data-ch]")], heard = new Set(state.heard[track] || []);
    const audio = info ? new Audio(`audio/${track}.mp3`) : null;
    let shownSeg = -1, shownSent = "";
    if (audio) { audio.preload = "metadata"; audios.push(audio); } else { btn.disabled = true; cap.textContent = "Narration audio isn't available here. The transcript below has the full explanation."; }
    speed.value = state.speed || "1";
    const segAt = t => { if (!info) return 0; const i = info.segments.findIndex(s => t < s.end); return i < 0 ? info.segments.length - 1 : i; };
    function paint(t) {
      const si = segAt(t), seg = segs[si], timing = info?.segments[si];
      if (si !== shownSeg) {
        shownSeg = si;
        stage.querySelector(".k").textContent = seg.kicker || "";
        stage.querySelector("h3").textContent = seg.title;
        stage.querySelector(".note").textContent = seg.note || "";
        stage.querySelector(".lines").innerHTML = (seg.lines || []).map(x => `<div>${esc(x)}</div>`).join("");
        chips.forEach((c, i) => c.setAttribute("aria-current", String(i === si)));
      }
      const sents = timing?.sentences || [];
      let k = sents.findIndex(s => t < s[1]); if (k < 0) k = sents.length - 1; if (t < (sents[0]?.[0] ?? 0)) k = -1;
      const lines = [...stage.querySelectorAll(".lines div")], nS = Math.max(1, sents.length);
      // Lines appear in step with the sentences; at rest (t = 0, paused) everything shows.
      lines.forEach((d, j) => {
        const on = (audio && !audio.paused) || t > 0 ? k >= Math.floor(j * nS / lines.length) : true;
        d.classList.toggle("on", on);
        d.classList.toggle("now", on && (j === lines.length - 1 || k < Math.floor((j + 1) * nS / lines.length)));
      });
      const text = k >= 0 ? sents[k][2] : "";
      if (info && text !== shownSent) { shownSent = text; cap.innerHTML = text ? `${k > 0 ? `<span class="prev">${esc(sents[k - 1][2])}</span> ` : ""}${esc(text)}` : ""; }
      scrub.value = t; if (info) time.textContent = `${fmt(t)} / ${fmt(info.duration)}`;
      if (timing && t >= timing.end - 0.5 && !heard.has(si)) { heard.add(si); state.heard[track] = [...heard]; save(); chips[si].classList.add("heard"); }
    }
    chips.forEach((c, i) => { if (heard.has(i)) c.classList.add("heard"); });
    paint(state.pos[track] || 0);
    if (!audio) return;
    const start = state.pos[track] || 0;
    audio.addEventListener("loadedmetadata", () => { if (start && start < audio.duration - 1) audio.currentTime = start; }, {once: true});
    let lastSave = 0;
    audio.addEventListener("timeupdate", () => { paint(audio.currentTime); if (Math.abs(audio.currentTime - lastSave) > 2) { lastSave = audio.currentTime; state.pos[track] = lastSave; save(); } });
    const icon = () => { btn.innerHTML = audio.paused ? PLAY : PAUSE; btn.setAttribute("aria-label", audio.paused ? "Play narration" : "Pause narration"); };
    audio.addEventListener("play", () => { stopAll(audio); icon(); stage.querySelector(".start-hint").textContent = ""; });
    audio.addEventListener("pause", icon);
    audio.addEventListener("ended", () => { state.pos[track] = 0; save(); icon(); });
    btn.addEventListener("click", () => { audio.playbackRate = Number(speed.value); audio.paused ? audio.play().catch(() => { cap.textContent = "Playback was blocked. Press play again."; }) : audio.pause(); });
    scrub.addEventListener("input", () => { audio.currentTime = Number(scrub.value); paint(audio.currentTime); });
    speed.addEventListener("change", () => { audio.playbackRate = Number(speed.value); state.speed = speed.value; save(); });
    chips.forEach((c, i) => c.addEventListener("click", () => { audio.currentTime = info.segments[i].start + 0.01; paint(audio.currentTime); if (audio.paused) btn.click(); }));
  }

  function miniHTML(track) {
    const info = audioInfo[track];
    return `<div class="mini" data-mini><button class="play" type="button" aria-label="Play lesson summary"${info ? "" : " disabled"}>${PLAY}</button><p>Listen to the lesson summary${info ? ` <span class="time">${fmt(info.duration)}</span>` : ""}</p></div>`;
  }
  function mountMini(el, track) {
    if (!audioInfo[track]) return;
    const audio = new Audio(`audio/${track}.mp3`), btn = el.querySelector(".play"); audios.push(audio);
    const icon = () => { btn.innerHTML = audio.paused ? PLAY : PAUSE; };
    audio.addEventListener("play", () => { stopAll(audio); icon(); }); audio.addEventListener("pause", icon); audio.addEventListener("ended", icon);
    btn.addEventListener("click", () => { audio.playbackRate = Number(state.speed || 1); audio.paused ? audio.play().catch(() => {}) : audio.pause(); });
  }

  // ---------- welcome ----------
  function welcome() {
    const resume = lessons.find(l => l.id === state.last), first = lessons[0], segs = C.welcome.segments.map(s => ({...s, kicker: s.kicker || s.title}));
    view.innerHTML = `
      <header class="hero"><p class="eyebrow">${esc(C.eyebrow || `A guided course · ${lessons.length} lessons`)}</p>
        <h1>${esc(C.headline || C.title)}</h1><p class="lede">${esc(C.tagline)}</p>
        <div class="row">${resume ? `<a class="btn primary big" href="#${resume.id}">Continue: ${esc(resume.title)} →</a><a class="btn big" href="#${first.id}">Start from Lesson 1</a>`
          : `<a class="btn primary big" href="#${first.id}">Start Lesson 1 →</a><span class="muted">or listen to the short welcome first</span>`}</div></header>
      <section class="sec">${playerHTML("welcome", segs)}</section>
      ${C.capstone ? `<section class="sec"><div class="sec-head"><p class="eyebrow">The destination</p><h2>${esc(C.capstone.title)}</h2><p class="muted">${esc(C.capstone.summary)}</p></div></section>` : ""}
      <section class="sec"><div class="sec-head"><p class="eyebrow">The route</p><h2>Course map</h2></div>
        <div class="roadmap">${units.map(u => `<div class="ru"><div><h3>${esc(u)}</h3></div><div><p>${esc(blurb(u))}</p><ol>${
          lessons.filter(l => l.unit === u).map(l => `<li><a href="#${l.id}"><span class="n">${lessons.indexOf(l) + 1}</span><span><strong>${esc(l.title)}</strong> <span class="s">· ${esc(l.short)}</span></span></a></li>`).join("")}</ol></div></div>`).join("")}</div></section>
      <section class="sec"><div class="sec-head"><p class="eyebrow">Every lesson</p><h2>How each lesson works</h2></div>
        <div class="rhythm">${[["Recap", "where we are and the goal"], ["Listen", "a narrated walkthrough"], ["Try", "a worked example you predict"], ["Do", "a hands-on activity"], ["Check", "a few quick questions"], ["Wrap up", "takeaways and what's next"]].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join("")}</div></section>
      ${C.requirements ? `<section class="cards2">${C.requirements.map(([h, items]) => `<div class="box"><h3>${esc(h)}</h3><ul class="checks">${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}</section>` : ""}
      <div class="next"><div><p class="eyebrow">Lesson 1 · ${esc(first.unit)}</p><h3>${esc(first.title)}</h3><p class="muted">${esc(first.recap)}</p></div>
        <div class="row"><a class="btn primary big" href="#${first.id}">Start Lesson 1 →</a></div></div>`;
    mountPlayer(view.querySelector(".player"), "welcome", segs);
  }

  // ---------- lesson ----------
  let active = null;
  function lesson(l) {
    active = l; state.last = l.id; save();
    const idx = lessons.indexOf(l), r = rec(l.id), next = lessons[idx + 1], chosen = r.answers || {};
    const firstOfUnit = lessons.findIndex(x => x.unit === l.unit) === idx;
    const segs = [
      {chip: "Opening", kicker: `Lesson ${idx + 1} · Opening`, title: l.title, note: l.recap, lines: l.objectives.map(o => "✓ " + o), text: l.opening},
      ...l.scenes.map((s, i) => ({chip: s.title, kicker: `Chapter ${i + 1} of ${l.scenes.length}`, ...s})),
    ];
    let step = 0; const sec = (id, title, body, done) => `<section class="sec" id="${id}"><div class="sec-head"><span class="step"><b>${++step}</b><h2>${title}</h2>${done ? '<span class="done-tag">✓ Passed</span>' : ""}</span></div>${body}</section>`;
    view.innerHTML = `
      <header class="hero"><p class="eyebrow">Lesson ${idx + 1} of ${lessons.length} · ${esc(l.unit)}</p><h1>${esc(l.title)}</h1><p class="lede">${esc(l.recap)}</p>
        <div class="meta"><span class="pill">About ${l.minutes || 20} min</span><span class="pill">${l.scenes.length}-chapter walkthrough</span>${hasLab(l) ? '<span class="pill">Hands-on activity</span>' : ""}${l.quiz?.length ? `<span class="pill">${l.quiz.length}-question check</span>` : ""}</div></header>
      ${firstOfUnit ? `<div class="unit-banner"><p class="eyebrow">New unit · ${esc(l.unit)}</p><p>${esc(blurb(l.unit))}</p></div>` : ""}
      <div class="box"><h3>By the end of this lesson you'll be able to</h3><ul class="checks">${l.objectives.map(o => `<li>${esc(o)}</li>`).join("")}</ul></div>
      ${sec("listen", "Listen: guided walkthrough", `<p class="muted">Press play and follow along. Pause whenever you want to think.</p>${playerHTML(l.id, segs)}
        ${l.glossary?.length ? `<div class="terms">${l.glossary.map(([t, d]) => `<div><strong>${esc(t)}</strong><p>${esc(d)}</p></div>`).join("")}</div>` : ""}
        ${l.reading?.length ? `<details class="more"><summary>More detail</summary><div class="reading">${l.reading.map(([t, b]) => `<div><h3>${esc(t)}</h3><p>${esc(b)}</p></div>`).join("")}</div></details>` : ""}`)}
      ${l.example ? sec("try", "Try: worked example", `<div class="example"><p class="ex-q">${esc(l.example.question)}</p><p class="think" id="think"></p>
        <div class="ex-steps">${l.example.steps.map(([t, tr, ex], i) => `<div class="ex-step hiddenstep" data-ex><span class="num">${i + 1}</span><div><h3>${esc(t)}</h3><pre><code>${esc(tr)}</code></pre><p>${esc(ex)}</p></div></div>`).join("")}</div>
        <div class="row"><button class="btn primary" type="button" id="ex-next"></button><button class="btn" type="button" id="ex-reset" hidden>Start over</button></div></div>`) : ""}
      ${hasLab(l) ? sec("do", `Do: ${esc(l.lab.title)}`, `<p>${esc(l.lab.prompt)}</p><div class="lab"><div class="lab-top">${l.lab.firstMove ? `<p class="first-move"><strong>Your first move:</strong> ${esc(l.lab.firstMove)}</p>` : ""}</div>
        <div id="lab-body" style="padding:14px 18px;display:grid;gap:12px"></div>
        <div class="lab-foot"><p class="status" id="lab-status" aria-live="polite"></p>${l.lab.hint ? `<details class="hint"><summary>Stuck? Show a hint</summary><p class="muted">${esc(l.lab.hint)}</p></details>` : ""}</div></div>`, r.lab) : ""}
      ${l.quiz?.length ? sec("check-sec", "Check your understanding", `<form class="quiz" id="quiz">${l.quiz.map(([q, opts], i) => `<fieldset class="q"><legend>${i + 1}. ${esc(q)}</legend>
        ${opts.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"${chosen[i] === j ? " checked" : ""}><span>${esc(o)}</span></label>`).join("")}<p class="fb" id="fb${i}" hidden></p></fieldset>`).join("")}
        <div class="row"><button class="btn primary" type="submit">Check answers</button><span id="quiz-note" class="muted" role="status"></span></div></form>`, r.quiz) : ""}
      ${sec("wrap", "Wrap up", `${miniHTML(l.id + "-outro")}<ol class="take">${l.takeaways.map(t => `<li><span>${esc(t)}</span></li>`).join("")}</ol>
        <div class="next"><div><p class="eyebrow">${next ? `Up next · Lesson ${idx + 2}` : "Up next"}</p><h3>${esc(next ? next.title : "Course wrap-up")}</h3><p class="muted">${esc(l.next || "")}</p><p class="gate" id="gate"></p></div>
          <div class="row"><a class="btn primary big" href="#${next ? next.id : "finale"}">${next ? "Next lesson →" : "Finish the course →"}</a></div></div>`)}`;
    mountPlayer(view.querySelector(".player"), l.id, segs);
    mountMini(view.querySelector("[data-mini]"), l.id + "-outro");
    if (l.example) setupExample();
    if (hasLab(l)) labKinds[l.lab.kind].mount($("lab-body"), l.lab, r, {
      save, status: (m, k = "") => { $("lab-status").textContent = m; $("lab-status").className = "status " + k; },
      pass: () => { if (!r.lab) { r.lab = true; save(); view.querySelector("#do .step").insertAdjacentHTML("beforeend", '<span class="done-tag">✓ Passed</span>'); renderNav(l.id); gate(); } },
    });
    $("quiz")?.addEventListener("submit", gradeQuiz);
    gate();
  }

  function gate() {
    const l = active, r = rec(l.id), el = $("gate"); if (!el) return;
    const todo = [hasLab(l) && !r.lab && "finish the activity", l.quiz?.length && !r.quiz && "answer every question correctly"].filter(Boolean);
    el.textContent = todo.length ? `To complete this lesson: ${todo.join(" and ")}. You can move on anyway.` : "You've completed this lesson.";
  }

  function setupExample() {
    let shown = 0; const steps = [...view.querySelectorAll("[data-ex]")], next = $("ex-next"), reset = $("ex-reset");
    const paint = () => {
      steps.forEach((s, i) => s.classList.toggle("hiddenstep", i >= shown));
      next.hidden = shown >= steps.length; reset.hidden = shown === 0; next.textContent = `Reveal step ${shown + 1}`;
      $("think").textContent = shown >= steps.length ? "That's the whole example. Did it match your prediction?" : "Make a prediction first. Then reveal the steps one at a time.";
    };
    next.addEventListener("click", () => { shown++; paint(); }); reset.addEventListener("click", () => { shown = 0; paint(); }); paint();
  }

  function gradeQuiz(e) {
    e.preventDefault();
    const r = rec(active.id), data = new FormData(e.currentTarget); r.answers = {}; let score = 0;
    active.quiz.forEach(([, , correct, why], i) => {
      const v = data.get(`q${i}`), fb = $(`fb${i}`), ok = v !== null && Number(v) === correct;
      if (ok) score++; if (v !== null) r.answers[i] = Number(v);
      fb.hidden = false; fb.className = "fb " + (ok ? "good" : "bad");
      fb.textContent = v === null ? "Choose an answer." : `${ok ? "Correct. " : "Not quite. "}${why}`;
    });
    const first = !r.quiz; if (score === active.quiz.length) r.quiz = true;
    $("quiz-note").textContent = r.quiz && score === active.quiz.length ? "All correct. Head to the wrap-up." : `${score} of ${active.quiz.length} correct. Read the feedback and try again.`;
    if (r.quiz && first) view.querySelector("#check-sec .step").insertAdjacentHTML("beforeend", '<span class="done-tag">✓ Passed</span>');
    save(); renderNav(active.id); gate();
  }

  // ---------- finale ----------
  function finale() {
    const n = doneCount(), all = n === lessons.length, segs = C.finale.segments.map(s => ({...s, kicker: s.kicker || s.title}));
    view.innerHTML = `
      <header class="hero"><p class="eyebrow">Course wrap-up</p><h1>${all ? "You finished the course" : "Almost there"}</h1>
        <p class="lede">${all ? "Here's the journey you've taken, and where to go next." : `You've completed ${n} of ${lessons.length} lessons. Unfinished ones are marked below.`}</p></header>
      <section class="sec">${playerHTML("finale", segs)}</section>
      <section class="sec"><div class="sec-head"><p class="eyebrow">Your journey</p><h2>What you can do now</h2></div>
        <ol class="journey">${lessons.map(l => `<li class="${complete(l.id) ? "y" : ""}"><b>${esc(l.title)}</b><span class="muted">${esc(l.takeaways[0])}</span>${complete(l.id) ? "" : ` <a href="#${l.id}">Finish →</a>`}</li>`).join("")}</ol></section>
      ${C.finale.nextSteps ? `<section class="box"><h3>Where to go next</h3><ul class="checks">${C.finale.nextSteps.map(s => `<li>${esc(s)}</li>`).join("")}</ul></section>` : ""}
      <div class="row"><a class="btn" href="#welcome">Back to the course map</a></div>`;
    mountPlayer(view.querySelector(".player"), "finale", segs);
  }

  function route() {
    stopAll(); audios = [];
    const id = location.hash.slice(1) || "welcome", l = lessons.find(x => x.id === id);
    if (l) lesson(l); else if (id === "finale") finale(); else welcome();
    renderNav(l ? l.id : id === "finale" ? "finale" : "welcome");
    rail.classList.remove("open"); $("menu").setAttribute("aria-expanded", "false");
    window.scrollTo(0, 0); $("main").focus({preventScroll: true});
  }
  window.addEventListener("hashchange", route);
  route();
})();
