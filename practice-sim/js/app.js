/* GRE Practice Sim: timed Quant sets and untimed Verbal practice.
   Data: data/quant.js, data/verbal.js, data/notes.js. Progress: localStorage. */
(function () {
  "use strict";
  const QUANT = window.QUANT || [];
  const VERBAL = window.VERBAL || { tc: [], se: [], rc: [] };
  const NOTES = (window.NOTES && window.NOTES.items) || {};
  const GLOSS = (window.NOTES && window.NOTES.glossary) || {};
  const STORE = "grePracticeSim.v1";
  const L = "ABCDEFGHIJKL";
  const QC_LABELS = ["Quantity A is greater", "Quantity B is greater", "The two are equal", "Cannot be determined"];
  const TYPES = {
    tc: { name: "Text Completion", short: "TC" },
    se: { name: "Sentence Equivalence", short: "SE" },
    rc: { name: "Reading Comprehension", short: "RC" },
  };
  const app = document.getElementById("app");

  /* ---------- saved progress ---------- */
  let DB = load();
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE));
      if (d && d.v && d.q) return d;
    } catch (e) { /* start fresh */ }
    return { v: {}, q: {}, last: {} };
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(DB)); }
    catch (e) { alert("Progress could not be saved: browser storage is full or blocked."); }
  }

  /* ---------- helpers ---------- */
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const mmss = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
  const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && b.every(x => a.includes(x));
  const num = s => {
    const m = String(s).replace(/[,\s$%]/g, "").replace(/[−–]/g, "-").match(/^(-?\d*\.?\d+)(?:\/(-?\d*\.?\d+))?$/);
    return m ? Number(m[1]) / (m[2] === undefined ? 1 : Number(m[2])) : NaN;
  };
  function isRight(q, sel) {
    if (sel === undefined || sel === null || sel === "") return false;
    switch (q.type) {
      case "ne": case "nef": return Math.abs(num(sel) - num(q.answer)) < 1e-9;
      case "mcm": case "rcm": case "se": return sameSet(sel, q.answer);
      case "tc1": case "tc2": case "tc3": return q.answer.every((a, i) => sel[i] === a);
      default: return sel === q.answer;
    }
  }
  const answered = (q, sel) => {
    if (sel === undefined || sel === null || sel === "") return false;
    if (q.type === "se") return sel.length === 2;
    if (q.type.startsWith("tc")) return q.answer.every((_, i) => sel[i]);
    if (q.type === "nef") return /^-?[\d.]+\/-?[\d.]+$/.test(String(sel).replace(/[−–]/g, "-"));
    return Array.isArray(sel) ? sel.length > 0 : true;
  };
  const answerText = q => {
    if (q.type === "qc") return `${q.answer}. ${QC_LABELS[L.indexOf(q.answer)] || ""}`;
    if (q.type === "rcs") return `Sentence ${q.answer + 1}`;
    return Array.isArray(q.answer) ? q.answer.join(", ") : q.answer;
  };
  function meaning(word) {
    const k = word.toLowerCase().trim();
    return GLOSS[k] || GLOSS[k.replace(/^(?:a|an|the|to|be) /, "")] || "";
  }
  const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };

  /* ---------- screens with clickable marks ---------- */
  function markHits(marks, sel, answer, done, square) {
    const chosen = Array.isArray(sel) ? sel : sel ? [sel] : [];
    const key = Array.isArray(answer) ? answer : [answer];
    return marks.map(([x, y], i) => {
      const letter = L[i];
      const sameRow = marks.filter(([a, b]) => Math.abs(b - y) < 0.03 && a > x + 0.02).map(m => m[0]);
      const otherRows = marks.map(m => Math.abs(m[1] - y)).filter(d => d >= 0.03);
      const w = Math.min(sameRow.length ? Math.min(...sameRow) - x - 0.01 : 1 - x, 0.62);
      const h = Math.min(otherRows.length ? Math.min(...otherRows) : 0.09, 0.11);
      let cls = chosen.includes(letter) ? "sel" : "";
      if (done) cls = key.includes(letter) ? "right" : chosen.includes(letter) ? "wrong" : "";
      return `<div class="hit" data-act="pick" data-v="${letter}" title="${letter}" style="left:${(x - 0.018) * 100}%;top:${(y - h / 2) * 100}%;width:${(w + 0.018) * 100}%;height:${h * 100}%"></div>
        <span class="mark ${square ? "square" : ""} ${cls}" style="left:${x * 100}%;top:${y * 100}%"></span>`;
    }).join("");
  }
  function pickInto(q, current, letter) {
    if (q.type === "mcm" || q.type === "rcm") {
      const set = new Set(current || []);
      set.has(letter) ? set.delete(letter) : set.add(letter);
      return [...set].sort();
    }
    return letter;
  }

  /* ---------- home ---------- */
  const rcQuestions = () => VERBAL.rc.flatMap(p => p.questions);
  const pool = t => (t === "rc" ? rcQuestions() : VERBAL[t]);
  function stats(t) {
    const all = pool(t), done = all.filter(q => DB.v[q.id]);
    return { total: all.length, done: done.length, right: done.filter(q => DB.v[q.id].ok).length };
  }
  function topBar(extra = "") {
    return `<div class="top"><span class="brand">GRE Practice Sim</span>${extra}</div>`;
  }
  function viewHome() {
    const verbal = Object.keys(TYPES).map(t => {
      const s = stats(t);
      return `<div class="card"><h3>${TYPES[t].name}</h3>
        <div class="muted">${s.done} of ${s.total} solved${s.done ? ` · ${Math.round(100 * s.right / s.done)}% correct` : ""}</div>
        <div class="meter"><i style="width:${s.total ? 100 * s.done / s.total : 0}%"></i></div>
        <div class="row">
          <button class="btn primary" data-act="go" data-v="#v/${t}">${s.done ? "Continue" : "Start"}</button>
          <button class="btn light" data-act="go" data-v="#list/${t}">All questions</button>
        </div></div>`;
    }).join("");
    const sets = QUANT.map(s => {
      const rec = DB.q[s.set] || {}, cur = rec.cur, hist = rec.history || [];
      const last = hist[hist.length - 1];
      const status = cur ? `In progress · Section ${cur.sec + 1}, ${mmss(cur.left[cur.sec])} left`
        : last ? `Last score ${last.score[0] + last.score[1]} / 27` : "Not started";
      return `<div class="card"><h3>Quant Set ${s.set}</h3>
        <div class="muted">Sections ${s.sections[0].section} (Medium) + ${s.sections[1].section} (Hard)</div>
        <div class="muted">${status}</div>
        <div class="row">
          <button class="btn primary" data-act="start" data-v="${s.set}">${cur ? "Resume" : last ? "Retake" : "Start"}</button>
          ${cur ? `<button class="btn light" data-act="discard" data-v="${s.set}">Discard attempt</button>` : ""}
          ${last ? `<button class="btn light" data-act="go" data-v="#result/${s.set}/${hist.length - 1}">Scores &amp; explanations</button>` : ""}
        </div></div>`;
    }).join("");
    app.innerHTML = topBar(`<button class="btn" data-act="export">Back up progress</button><button class="btn" data-act="import">Restore</button>`) +
      `<div class="wrap">
        <h1>Verbal practice</h1><div class="muted">Untimed. One question at a time, with answer, reason and word meanings.</div>
        <div class="cards">${verbal}</div>
        <h2>Quantitative sets (timed)</h2><div class="muted">12 Medium questions in 21 minutes, then 15 Hard questions in 26 minutes. Scores and explanations after both.</div>
        <div class="cards">${sets}</div>
      </div>`;
  }

  /* ---------- Quant runner ---------- */
  let tick = null, lastTick = 0, Q = null;   // Q = {set, att, review}
  function stopClock() { clearInterval(tick); tick = null; window.GRECalc.hide(); }
  function startSet(n) {
    const rec = DB.q[n] || (DB.q[n] = { history: [] });
    if (!rec.cur) {
      rec.cur = { sec: 0, idx: 0, phase: "run", answers: [{}, {}], flags: [{}, {}], spent: [{}, {}],
        left: QUANT[n - 1].sections.map(s => s.minutes * 60), started: Date.now() };
      window.GRECalc.reset();
      save();
    }
    go(`#quant/${n}`);
  }
  const section = () => QUANT[Q.set - 1].sections[Q.att.sec];
  const question = () => section().questions[Q.att.idx];
  function discardAttempt(n) {
    const rec = DB.q[n];
    if (!rec || !rec.cur) return;
    if (!confirm(`Discard your current attempt of Quant Set ${n}? Its answers and time will be erased and the set will start fresh next time. Past scores are kept.`)) return;
    delete rec.cur;
    save();
    if (location.hash === "#home" || location.hash === "") route(); else go("#home");
  }
  function pauseQuant() {
    Q.paused = true;
    window.GRECalc.hide();
    openModal(`<h2 style="margin-top:0">Paused</h2>
      <p>The clock is stopped at <b>${mmss(Q.att.left[Q.att.sec])}</b> for section ${Q.att.sec + 1}. Your answers are saved.</p>
      <div class="nav wrapnav"><button class="btn primary" data-act="resume">Resume</button>
        <button class="btn light" data-act="go" data-v="#home">Save &amp; exit</button><span class="grow"></span>
        <button class="btn danger" data-act="discard" data-v="${Q.set}">Discard attempt</button></div>`);
    document.querySelector(".modal").classList.add("paused");
  }
  function viewQuant(n) {
    const rec = DB.q[n];
    if (!rec || !rec.cur) return go("#home");
    Q = { set: n, att: rec.cur, showTime: true, paused: false };
    lastTick = Date.now();
    tick = setInterval(onTick, 500);
    drawQuant();
  }
  function onTick() {
    const a = Q.att, now = Date.now();
    // The clock pauses while the page is hidden or the device is asleep: cap each tick at 2 s.
    const d = document.hidden ? 0 : Math.min((now - lastTick) / 1000, 2);
    lastTick = now;
    if (a.phase !== "run" || !d || Q.paused) return;
    a.left[a.sec] -= d;
    const n = question().n;
    a.spent[a.sec][n] = (a.spent[a.sec][n] || 0) + d;
    save();
    if (a.left[a.sec] <= 0) { a.left[a.sec] = 0; closeModal(); endSection(true); return; }
    const t = document.getElementById("timer");
    if (t) { t.textContent = Q.showTime || a.left[a.sec] <= 300 ? mmss(a.left[a.sec]) : "--:--"; t.classList.toggle("low", a.left[a.sec] <= 300); }
  }
  function drawQuant() {
    const a = Q.att, sec = section();
    if (a.phase === "between") {
      window.GRECalc.hide();
      app.innerHTML = topBar(`<button class="btn" data-act="go" data-v="#home">Save &amp; exit</button><button class="btn" data-act="discard" data-v="${Q.set}">Discard attempt</button>`) +
        `<div class="wrap narrow"><div class="card"><h3>Section 1 finished</h3>
        <p>Next: ${esc(`Section ${sec.section} (Hard)`)} · 15 questions · 26 minutes. The clock starts when you press the button. Scores appear after this section.</p>
        <button class="btn primary" data-act="begin2">Start section 2</button></div></div>`;
      return;
    }
    const q = question(), sel = a.answers[a.sec][q.n], flagged = a.flags[a.sec][q.n];
    app.innerHTML = `<div class="top"><span class="brand">GRE Practice Sim · Quant Set ${Q.set}</span>
        <button class="btn" data-act="pause">Pause</button>
        <button class="btn ${flagged ? "on" : ""}" data-act="flag">${flagged ? "Marked" : "Mark"}</button>
        <button class="btn" data-act="review">Review</button>
        <button class="btn" data-act="calc">Calculator</button>
        <button class="btn primary" data-act="prev" ${a.idx ? "" : "disabled"}>Back</button>
        <button class="btn primary" data-act="next">${a.idx === sec.questions.length - 1 ? "Finish section" : "Next"}</button>
      </div>
      <div class="strip"><span class="where"><b>Section ${sec.section} ${sec.level}</b> | Question ${a.idx + 1} Of ${sec.questions.length}</span>
        <span class="right"><button class="btn light" data-act="hidetime">${Q.showTime ? "Hide time" : "Show time"}</button><span class="timer ${a.left[a.sec] <= 300 ? "low" : ""}" id="timer">${Q.showTime || a.left[a.sec] <= 300 ? mmss(a.left[a.sec]) : "--:--"}</span></span></div>
      <div class="wrap narrow"><div class="sideways">Turn your phone sideways to read Quant questions comfortably.</div>${quantScreen(q, sel, false)}</div>`;
    setTransfer();
  }
  function quantScreen(q, sel, done) {
    let overlay = "", below = "";
    if (q.type === "ne" || q.type === "nef") {
      const parts = q.type === "nef" ? String(sel || "/").split("/") : [sel || ""];
      const input = (i, style, cls) => `<input class="${cls}" data-box="${i}" inputmode="text" autocapitalize="off" spellcheck="false" autocomplete="off" value="${esc(parts[i] || "")}" ${done ? "disabled" : ""} style="${style}" aria-label="${q.type === "nef" ? (i ? "denominator" : "numerator") : "answer"}">`;
      if (q.boxes.length) {
        overlay = q.boxes.map(([x, y, w, h], i) => input(i, `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`, "numbox")).join("");
      } else {
        below = `<div class="numrow">Your answer: ${input(0, "", "")}</div>`;
      }
    } else if (q.marks.length) {
      overlay = markHits(q.marks, sel, q.answer, done, q.type === "mcm");
    }
    const hint = { qc: "Select one answer choice.", mc1: "Select one answer choice.", mcm: "Select one or more answer choices.",
      ne: "Enter your answer as an integer or a decimal in the answer box.", nef: "Enter your answer as a fraction in the two boxes." }[q.type];
    return `<div class="paper"><div class="screen ${done ? "done" : ""}"><img src="${q.img}" alt="Question ${q.n}">${overlay}</div>${below}</div>
      ${done ? "" : `<div class="hintbar">${hint}</div>`}`;
  }
  function setTransfer() {
    const box = app.querySelector("[data-box]");
    const q = question();
    window.GRECalc.setTransfer(q.type === "ne" && box ? v => { box.value = v; box.dispatchEvent(new Event("input", { bubbles: true })); } : null);
  }
  function onNumberInput() {
    const a = Q.att, q = question();
    const vals = [...app.querySelectorAll("[data-box]")].map(i => i.value.trim());
    const v = q.type === "nef" ? (vals.some(Boolean) ? vals.join("/") : "") : vals[0];
    if (v) a.answers[a.sec][q.n] = v; else delete a.answers[a.sec][q.n];
    save();
  }
  function reviewModal() {
    const a = Q.att, sec = section();
    const squares = sec.questions.map((q, i) => {
      const ok = answered(q, a.answers[a.sec][q.n]);
      return `<button class="sq ${ok ? "ans" : ""} ${i === a.idx ? "cur" : ""} ${a.flags[a.sec][q.n] ? "flag" : ""}" data-act="jump" data-v="${i}">${i + 1}</button>`;
    }).join("");
    const left = sec.questions.filter(q => !answered(q, a.answers[a.sec][q.n])).length;
    openModal(`<h2 style="margin-top:0">Review</h2><p class="muted">Blue = answered, ⚑ = marked. ${left} not answered.</p><div class="grid">${squares}</div>
      <div class="nav"><button class="btn light" data-act="close">Return</button><span class="grow"></span><button class="btn danger" data-act="endsection">Finish section</button></div>`);
  }
  function confirmEnd() {
    const a = Q.att, left = section().questions.filter(q => !answered(q, a.answers[a.sec][q.n])).length;
    openModal(`<h2 style="margin-top:0">Finish section ${a.sec + 1}?</h2><p>${left ? `${left} question(s) not answered. ` : ""}You cannot return to this section afterwards.</p>
      <div class="nav"><button class="btn light" data-act="close">Go back</button><span class="grow"></span><button class="btn primary" data-act="endsection">Finish</button></div>`);
  }
  function endSection(timeUp) {
    const a = Q.att;
    closeModal();
    if (a.sec === 0) {
      a.sec = 1; a.idx = 0; a.phase = "between";
      save(); drawQuant();
      if (timeUp) openModal(`<p>Time is up for section 1.</p><button class="btn primary" data-act="close">OK</button>`);
      return;
    }
    const sets = QUANT[Q.set - 1].sections;
    const score = sets.map((s, i) => s.questions.filter(q => isRight(q, a.answers[i][q.n])).length);
    const rec = DB.q[Q.set];
    rec.history.push({ answers: a.answers, spent: a.spent, score, left: a.left, at: Date.now(), timeUp: !!timeUp });
    delete rec.cur;
    save(); stopClock();
    go(`#result/${Q.set}/${rec.history.length - 1}`);
  }

  /* ---------- Quant results ---------- */
  function viewResult(n, h) {
    const att = DB.q[n] && DB.q[n].history[h];
    if (!att) return go("#home");
    const set = QUANT[n - 1];
    const rows = set.sections.map((s, i) => `<tr><td>Section ${s.section} (${s.level})</td><td>${att.score[i]} / ${s.questions.length}</td><td>${mmss(s.minutes * 60 - att.left[i])} of ${s.minutes}:00</td></tr>`).join("");
    const grids = set.sections.map((s, i) => `<h2>Section ${s.section} ${s.level}</h2><div class="grid">${s.questions.map((q, j) => {
      const sel = att.answers[i][q.n];
      return `<button class="sq ${isRight(q, sel) ? "ok" : sel === undefined ? "empty" : "bad"}" data-act="go" data-v="#explain/${n}/${h}/${i}/${j}">${j + 1}</button>`;
    }).join("")}</div>`).join("");
    app.innerHTML = topBar(`<button class="btn" data-act="go" data-v="#home">Home</button>`) +
      `<div class="wrap narrow"><h1>Quant Set ${n} results</h1><div class="muted">${new Date(att.at).toLocaleString()}</div>${att.timeUp ? `<div class="note">Time ran out in section 2.</div>` : ""}
      <div class="bigscore">${att.score[0] + att.score[1]} / 27</div>
      <table class="score"><tr><th>Section</th><th>Correct</th><th>Time used</th></tr>${rows}</table>
      <p class="muted">Open any question below for its answer and explanation. Green = correct, red = wrong, grey = skipped.</p>${grids}
      <div class="nav"><button class="btn primary" data-act="go" data-v="#explain/${n}/${h}/0/0">Go through all questions</button></div></div>`;
  }
  function viewExplain(n, h, i, j) {
    const att = DB.q[n] && DB.q[n].history[h];
    if (!att) return go("#home");
    const sec = QUANT[n - 1].sections[i], q = sec && sec.questions[j];
    if (!sec || !q) return go(`#result/${n}/${h}`);
    const sel = att.answers[i][q.n];
    const ok = isRight(q, sel);
    const prev = j > 0 ? [i, j - 1] : i > 0 ? [0, 11] : null;
    const next = j < sec.questions.length - 1 ? [i, j + 1] : i === 0 ? [1, 0] : null;
    const link = p => p ? `data-act="go" data-v="#explain/${n}/${h}/${p[0]}/${p[1]}"` : "disabled";
    app.innerHTML = topBar(`<button class="btn" data-act="go" data-v="#result/${n}/${h}">Results</button><button class="btn" data-act="go" data-v="#home">Home</button>
        <button class="btn primary" ${link(prev)}>Back</button><button class="btn primary" ${link(next)}>Next</button>`) +
      `<div class="strip"><span class="where"><b>Section ${sec.section} ${sec.level}</b> | Question ${j + 1} Of ${sec.questions.length}</span>
        <span class="right"><span class="muted">${mmss(att.spent[i][q.n] || 0)} spent</span></span></div>
      <div class="wrap narrow"><div class="sideways">Turn your phone sideways to read Quant questions comfortably.</div>${quantScreen(q, sel, true)}
        <div class="answer ${ok ? "" : "bad"}"><div class="verdict ${ok ? "ok" : "bad"}">${ok ? "Correct" : sel === undefined ? "Not answered" : "Incorrect"}</div>
          <div>Correct answer: <b>${esc(answerText(q))}</b>${sel !== undefined && !ok ? ` · Your answer: ${esc(Array.isArray(sel) ? sel.join(", ") : sel)}` : ""}</div>
          ${q.explain ? `<h4>Explanation</h4><div>${q.explain}</div>` : ""}
          ${q.hint ? `<h4>${q.explain ? "Answer key hint" : "Explanation (answer key hint)"}</h4><div>${esc(q.hint).replace(/\n/g, "<br>")}</div>` : ""}
          ${q.explain || q.hint ? "" : `<h4>Explanation</h4><div class="muted">The answer key gives no explanation for this question.</div>`}
          ${q.note ? `<div class="note">${esc(q.note)}</div>` : ""}
        </div></div>`;
  }

  /* ---------- Verbal ---------- */
  let V = null;   // {type, index, qi, sel:{id:value}}
  const DRAFT = {};   // unsubmitted picks by question id, in memory only
  const items = t => (t === "rc" ? VERBAL.rc : VERBAL[t]);
  const qsOf = (t, it) => (t === "rc" ? it.questions : [it]);
  const solved = (t, it) => qsOf(t, it).every(q => DB.v[q.id]);
  function nextIndex(t) {
    const all = items(t);
    const i = all.findIndex(it => !solved(t, it));
    return i < 0 ? 0 : i;
  }
  function viewVerbal(t, index) {
    if (!TYPES[t]) return go("#home");
    if (index === undefined) return location.replace(`#v/${t}/${nextIndex(t)}`);
    const it = items(t)[index];
    if (!it) return go(`#list/${t}`);
    const sel = {};
    qsOf(t, it).forEach(q => { if (DB.v[q.id]) sel[q.id] = DB.v[q.id].sel; else if (DRAFT[q.id] !== undefined) sel[q.id] = DRAFT[q.id]; });
    V = { type: t, index, qi: 0, sel, done: solved(t, it), orig: false };
    drawVerbal();
    scrollTo(0, 0);
  }
  const vItem = () => items(V.type)[V.index];
  function wordsTable(words, keys) {
    const seen = new Set();
    const rows = words.map(w => {
      const k = w.toLowerCase();
      if (seen.has(k)) return "";
      seen.add(k);
      const m = meaning(w);
      return `<tr class="${keys && keys.has(k) ? "key" : ""}"><td>${esc(w)}</td><td>${m ? esc(m) : "<span class='muted'>—</span>"}</td></tr>`;
    }).join("");
    return rows ? `<table class="words">${rows}</table>` : "";
  }
  function reasonBlock(q) {
    const n = NOTES[q.id] || {};
    return (n.r ? `<h4>Why</h4><div>${esc(n.r)}</div>` : "") + (n.note ? `<div class="note">${esc(n.note)}</div>` : "");
  }
  function vNav(t, extra) {
    const total = items(t).length;
    return `<div class="nav">
      <button class="btn light" data-act="go" data-v="#v/${t}/${V.index - 1}" ${V.index ? "" : "disabled"}>Previous ${t === "rc" ? "passage" : ""}</button>
      <button class="btn light" data-act="go" data-v="#v/${t}/${V.index + 1}" ${V.index < total - 1 ? "" : "disabled"}>${V.done ? "Next" : "Skip"}</button>
      <span class="grow"></span>${extra}</div>`;
  }
  function vTop(t) {
    return topBar(`<button class="btn" data-act="go" data-v="#list/${t}">All ${TYPES[t].short} questions</button>
      <button class="btn" data-act="go" data-v="#v/${t}">Next unsolved</button><button class="btn" data-act="go" data-v="#home">Home</button>`);
  }
  function drawVerbal() { (V.type === "rc" ? drawRC : drawTCSE)(); }

  function drawTCSE() {
    const t = V.type, q = vItem(), sel = V.sel[q.id], done = V.done, s = stats(t);
    const stem = esc(q.stem).replace(/______/g, '<span class="blank">&nbsp;</span>');
    let body, directions;
    if (t === "se") {
      directions = "Select the two answer choices that, when used to complete the sentence, fit the meaning of the sentence as a whole and produce completed sentences that are alike in meaning.";
      body = `<div class="checks">${q.choices.map((c, i) => {
        const letter = L[i], on = (sel || []).includes(letter);
        const cls = done ? (q.answer.includes(letter) ? "right" : on ? "wrong" : "") : on ? "sel" : "";
        return `<button class="check ${cls}" data-act="se" data-v="${letter}" ${done ? "disabled" : ""}><span class="box"></span>${esc(c)}</button>`;
      }).join("")}</div>`;
    } else {
      directions = q.blanks.length === 1 ? "Select one entry for the blank. Fill the blank in the way that best completes the text."
        : "For each blank select one entry from the corresponding column of choices. Fill all blanks in the way that best completes the text.";
      body = `<div class="cols">${q.blanks.map((col, b) => `<div class="col">${q.blanks.length > 1 ? `<div class="head">Blank (${"i".repeat(b + 1)})</div>` : ""}${col.map((c, i) => {
        const letter = L[i], on = sel && sel[b] === letter;
        const cls = done ? (q.answer[b] === letter ? "right" : on ? "wrong" : "") : on ? "sel" : "";
        return `<button class="cell ${cls}" data-act="tc" data-b="${b}" data-v="${letter}" ${done ? "disabled" : ""}>${esc(c)}</button>`;
      }).join("")}</div>`).join("")}</div>`;
    }
    let result = "";
    if (done) {
      const ok = isRight(q, sel);
      const cols = t === "se" ? [q.choices] : q.blanks;
      const correct = t === "se" ? q.answer.map(a => q.choices[L.indexOf(a)]) : q.answer.map((a, b) => q.blanks[b][L.indexOf(a)]);
      const keys = new Set(correct.map(c => c.toLowerCase()));
      const tables = cols.map((col, b) => `${cols.length > 1 ? `<h4>Blank (${"i".repeat(b + 1)})</h4>` : "<h4>Meaning of the choices</h4>"}${wordsTable(col, keys)}`).join("");
      const extra = ((NOTES[q.id] || {}).w || []);
      result = `<div class="answer ${ok ? "" : "bad"}"><div class="verdict ${ok ? "ok" : "bad"}">${ok ? "Correct" : "Incorrect"}</div>
        <div>Correct answer: <b>${correct.map(esc).join(t === "se" ? " &amp; " : " · ")}</b></div>
        ${reasonBlock(q)}${tables}${extra.length ? `<h4>Hard words in the sentence</h4>${wordsTable(extra)}` : ""}</div>`;
    }
    const buttons = `<button class="btn light" data-act="orig">${V.orig ? "Hide" : "View"} original page</button>` + (done
      ? `<button class="btn light" data-act="retry">Try again</button><button class="btn primary" data-act="go" data-v="#v/${t}/${V.index + 1}" ${V.index < items(t).length - 1 ? "" : "disabled"}>Next question</button>`
      : `<button class="btn primary" data-act="submit" ${answered(q, sel) ? "" : "disabled"}>Check answer</button>`);
    app.innerHTML = vTop(t) +
      `<div class="strip"><span class="where"><b>${TYPES[t].name} · ${q.diff}</b> | Question ${V.index + 1} Of ${items(t).length}</span>
        <span class="right"><span class="tag ${q.diff}">${q.diff}</span><span class="muted">${s.done}/${s.total} solved</span></span></div>
      <div class="wrap narrow"><div class="paper qbody"><div class="dir">${directions}</div><div class="stem">${stem}</div>${body}</div>
        ${vNav(t, buttons)}${V.orig ? `<img class="orig" src="${q.orig}" alt="Original page">` : ""}${result}
        <p class="muted">${esc(q.src)}</p></div>`;
  }

  function drawRC() {
    const p = vItem(), q = p.questions[V.qi], sel = V.sel[q.id], done = V.done, n = p.questions.length, s = stats("rc");
    let pOverlay = "", qOverlay = "";
    if (q.type === "rcs") {
      pOverlay = q.sentences.map((rects, i) => {
        let cls = sel === i ? "sel" : "";
        if (done) cls = i === q.answer ? "right" : sel === i ? "wrong" : "";
        return rects.map(([x, y, w, h]) => `<div class="sent ${cls}" data-act="sent" data-v="${i}" style="left:${x * 100}%;top:${y * 100}%;width:${w * 100 + 1}%;height:${h * 100}%"></div>`).join("");
      }).join("");
    } else {
      qOverlay = markHits(q.marks, sel, q.answer, done, false);
    }
    const hint = { rc1: "Select one answer choice.", rcm: "Select one or more answer choices.", rcs: "Select a sentence by clicking or tapping it in the passage." }[q.type];
    const tabs = p.questions.map((x, i) => {
      const state = done ? (isRight(x, V.sel[x.id]) ? "ok" : "bad") : answered(x, V.sel[x.id]) ? "ans" : "";
      return `<button class="sq ${state} ${i === V.qi ? "cur" : ""}" data-act="qi" data-v="${i}">Q${i + 1}</button>`;
    }).join("");
    const all = p.questions.every(x => answered(x, V.sel[x.id]));
    let result = "";
    if (done) {
      const ok = isRight(q, sel);
      const words = [...new Set(p.questions.flatMap(x => (NOTES[x.id] || {}).w || []))];
      result = `<div class="answer ${ok ? "" : "bad"}"><div class="verdict ${ok ? "ok" : "bad"}">Question ${V.qi + 1}: ${ok ? "Correct" : "Incorrect"}</div>
        <div>Correct answer: <b>${esc(answerText(q))}</b>${q.type === "rcs" ? ` — “${esc(q.sentenceText[q.answer])}”` : ""}</div>
        ${reasonBlock(q)}${words.length ? `<h4>Hard words in this passage and its questions</h4>${wordsTable(words)}` : ""}</div>`;
    }
    const buttons = done
      ? `<button class="btn light" data-act="retry">Try passage again</button>
         ${V.qi < n - 1 ? `<button class="btn primary" data-act="qi" data-v="${V.qi + 1}">Next answer</button>`
          : `<button class="btn primary" data-act="go" data-v="#v/rc/${V.index + 1}" ${V.index < items("rc").length - 1 ? "" : "disabled"}>Next passage</button>`}`
      : `${V.qi < n - 1 ? `<button class="btn primary" data-act="qi" data-v="${V.qi + 1}">Next question</button>` : ""}
         <button class="btn primary" data-act="submit" ${all ? "" : "disabled"}>Check answers</button>`;
    app.innerHTML = vTop("rc") +
      `<div class="strip"><span class="where"><b>Passage ${p.src.split("Passage ")[1]} ${p.diff}</b> | Question ${V.qi + 1} Of ${n}</span>
        <span class="right"><span class="tag ${p.diff}">${p.diff}</span><span class="muted">Passage ${V.index + 1} of ${items("rc").length} · ${s.done}/${s.total} solved</span></span></div>
      <div class="wrap"><div class="panes">
          <div class="paper"><div class="screen ${done ? "done" : ""}"><img src="${q.pimg}" alt="Passage">${pOverlay}</div></div>
          <div class="paper"><div class="screen ${done ? "done" : ""}"><img src="${q.qimg}" alt="Question ${V.qi + 1}">${qOverlay}</div></div>
        </div>
        ${done ? "" : `<div class="hintbar">${hint}</div>`}
        <div class="nav"><div class="grid">${tabs}</div></div>
        ${vNav("rc", buttons)}${result}<p class="muted">${esc(p.src)}</p></div>`;
  }

  function submitVerbal() {
    qsOf(V.type, vItem()).forEach(q => { delete DRAFT[q.id]; DB.v[q.id] = { sel: V.sel[q.id], ok: isRight(q, V.sel[q.id]), at: Date.now() }; });
    V.done = true; V.qi = 0;
    save(); drawVerbal();
  }
  function retryVerbal() {
    qsOf(V.type, vItem()).forEach(q => { delete DB.v[q.id]; delete DRAFT[q.id]; });
    V.sel = {}; V.done = false; V.qi = 0;
    save(); drawVerbal();
  }

  function viewList(t, filter = "all", diff = "any") {
    if (!TYPES[t]) return go("#home");
    const all = items(t);
    const state = it => {
      const qs = qsOf(t, it), done = qs.filter(q => DB.v[q.id]);
      if (done.length < qs.length) return "open";
      return done.every(q => DB.v[q.id].ok) ? "ok" : "bad";
    };
    const shown = all.map((it, i) => ({ it, i })).filter(({ it }) =>
      (diff === "any" || it.diff === diff) && (filter === "all" || (filter === "unsolved" ? state(it) === "open" : filter === "wrong" ? state(it) === "bad" : state(it) !== "open")));
    const groups = ["Easy", "Base", "Medium"].map(level => {
      const g = shown.filter(({ it }) => it.diff === level);
      if (!g.length) return "";
      return `<h2>${level}</h2><div class="grid">${g.map(({ it, i }) => {
        const st = state(it);
        return `<button class="sq ${st === "open" ? "" : st}" data-act="go" data-v="#v/${t}/${i}" title="${esc(it.src)}">${i + 1}</button>`;
      }).join("")}</div>`;
    }).join("");
    const chip = (label, f, d) => `<button class="btn light ${f === filter && d === diff ? "on" : ""}" data-act="go" data-v="#list/${t}/${f}/${d}">${label}</button>`;
    const levels = ["any", "Easy", "Base", "Medium"].filter(d => d === "any" || all.some(it => it.diff === d));
    const s = stats(t);
    app.innerHTML = vTop(t) + `<div class="wrap narrow"><h1>${TYPES[t].name}</h1>
      <div class="muted">${s.done} of ${s.total} questions solved, ${s.right} correct. ${t === "rc" ? "Each number is one passage. " : ""}Green = all correct, red = something wrong, white = unsolved.</div>
      <div class="nav">${[["All", "all"], ["Unsolved", "unsolved"], ["Solved", "solved"], ["Wrong", "wrong"]].map(([l, f]) => chip(l, f, diff)).join("")}
        <span class="grow"></span>${levels.map(d => chip(d === "any" ? "Any level" : d, filter, d)).join("")}</div>
      ${groups || "<p>Nothing here yet.</p>"}
      <div class="nav"><button class="btn light" data-act="reset" data-v="${t}">Reset ${TYPES[t].short} progress</button></div></div>`;
  }

  /* ---------- modal ---------- */
  function openModal(html) {
    closeModal();
    const m = document.createElement("div");
    m.className = "modal"; m.innerHTML = `<div class="box">${html}</div>`;
    document.body.appendChild(m);
  }
  function closeModal() { const m = document.querySelector(".modal"); if (m) m.remove(); }

  /* ---------- backup ---------- */
  function exportData() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(DB)], { type: "application/json" }));
    a.download = `gre-practice-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }
  document.getElementById("importFile").addEventListener("change", e => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then(text => {
      const d = JSON.parse(text);
      if (!d.v || !d.q) throw new Error("bad file");
      if (confirm("Replace the current progress with this backup?")) { DB = d; save(); route(); }
    }).catch(() => alert("That file is not a progress backup."));
    e.target.value = "";
  });

  /* ---------- events ---------- */
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const v = el.dataset.v;
    switch (el.dataset.act) {
      case "go": go(v); break;
      case "start": startSet(Number(v)); break;
      case "export": exportData(); break;
      case "import": document.getElementById("importFile").click(); break;
      case "close": closeModal(); break;
      case "pause": pauseQuant(); break;
      case "resume": Q.paused = false; lastTick = Date.now(); closeModal(); break;
      case "discard": discardAttempt(Number(v)); break;
      case "flag": { const a = Q.att, n = question().n; a.flags[a.sec][n] = !a.flags[a.sec][n]; save(); drawQuant(); break; }
      case "review": reviewModal(); break;
      case "calc": window.GRECalc.isOpen() ? window.GRECalc.hide() : (window.GRECalc.show(), setTransfer()); break;
      case "prev": Q.att.idx--; save(); drawQuant(); break;
      case "next": if (Q.att.idx < section().questions.length - 1) { Q.att.idx++; save(); drawQuant(); scrollTo(0, 0); } else confirmEnd(); break;
      case "jump": Q.att.idx = Number(v); closeModal(); save(); drawQuant(); break;
      case "endsection": endSection(false); break;
      case "begin2": Q.att.phase = "run"; lastTick = Date.now(); save(); drawQuant(); break;
      case "hidetime": Q.showTime = !Q.showTime; drawQuant(); break;
      case "pick": {
        if (location.hash.startsWith("#quant/")) {
          const a = Q.att, q = question();
          const val = pickInto(q, a.answers[a.sec][q.n], v);
          if (Array.isArray(val) && !val.length) delete a.answers[a.sec][q.n]; else a.answers[a.sec][q.n] = val;
          save(); drawQuant();
        } else if (V && !V.done) {
          const q = vItem().questions[V.qi];
          V.sel[q.id] = DRAFT[q.id] = pickInto(q, V.sel[q.id], v);
          drawVerbal();
        }
        break;
      }
      case "sent": if (!V.done) { const id = vItem().questions[V.qi].id; V.sel[id] = DRAFT[id] = Number(v); drawVerbal(); } break;
      case "tc": {
        const q = vItem(), cur = (V.sel[q.id] || []).slice();
        cur[Number(el.dataset.b)] = v; V.sel[q.id] = DRAFT[q.id] = cur; drawVerbal(); break;
      }
      case "se": {
        const q = vItem(), set = (V.sel[q.id] || []).slice(), i = set.indexOf(v);
        if (i >= 0) set.splice(i, 1); else { set.push(v); if (set.length > 2) set.shift(); }
        V.sel[q.id] = DRAFT[q.id] = set.sort(); drawVerbal(); break;
      }
      case "qi": {
        V.qi = Number(v); drawVerbal();
        if (matchMedia("(max-width: 780px)").matches) {   // one column: bring the question pane under the sticky strip
          const pane = document.querySelector(".panes > .paper:nth-child(2)"), strip = document.querySelector(".strip");
          if (pane) scrollTo(0, pane.getBoundingClientRect().top + scrollY - (strip ? strip.offsetHeight : 0));
        }
        break;
      }
      case "submit": submitVerbal(); break;
      case "retry": retryVerbal(); break;
      case "orig": V.orig = !V.orig; drawVerbal(); break;
      case "reset":
        if (confirm(`Erase all saved ${TYPES[v].short} answers? This cannot be undone.`)) { pool(v).forEach(q => delete DB.v[q.id]); save(); route(); }
        break;
    }
  });
  document.addEventListener("input", e => { if (e.target.matches("[data-box]") && location.hash.startsWith("#quant/")) onNumberInput(); });
  document.addEventListener("mouseover", e => {
    const el = e.target.closest(".sent");
    document.querySelectorAll(".sent.hover").forEach(x => x.classList.remove("hover"));
    if (el) document.querySelectorAll(`.sent[data-v="${el.dataset.v}"]`).forEach(x => x.classList.add("hover"));
  });

  /* ---------- router ---------- */
  function route() {
    stopClock(); closeModal();
    const [page, a, b, c, d] = location.hash.slice(1).split("/");
    if (page === "quant") viewQuant(Number(a));
    else if (page === "result") viewResult(Number(a), Number(b));
    else if (page === "explain") viewExplain(Number(a), Number(b), Number(c), Number(d));
    else if (page === "v") viewVerbal(a, b === undefined ? undefined : Number(b));
    else if (page === "list") viewList(a, b, c);
    else viewHome();
  }
  addEventListener("hashchange", () => { route(); scrollTo(0, 0); });
  route();
})();
