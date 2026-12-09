/* On-screen calculator modeled on the ETS GRE calculator guidelines:
   - order of operations (1 + 2 x 4 = 9), one level of parentheses
   - sqrt and +/- act on the number in the display (postfix)
   - 8-digit display; |result| > 99,999,999 gives ERROR; 0 < |result| < 1e-7 shows 0
   - one memory register (MR, MC, M+) with an "M" indicator
   - ERROR stays until C is pressed
   - Transfer Display copies the display into a single-box Numeric Entry answer */
(function () {
  const MAXD = 8;
  const S = { tokens: [], cur: "0", fresh: true, err: false, mem: null, open: 0 };
  let el, dispEl, memEl, transferBtn, onTransfer = null;

  function fmt(v) {
    if (!isFinite(v)) return null;
    if (Math.abs(v) > 99999999) return null;
    if (v !== 0 && Math.abs(v) < 1e-7) return "0";
    const neg = v < 0; v = Math.abs(v);
    const intDigits = Math.max(1, Math.floor(v).toString().length);
    const dec = Math.max(0, MAXD - intDigits);
    let s = v.toFixed(dec);
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    if (parseFloat(s) === 0) return "0";
    // rounding may push to 9 digits (e.g. 99999999.6): recheck
    if (s.replace(".", "").length > MAXD + 1 && Math.abs(parseFloat(s)) > 99999999) return null;
    return (neg ? "-" : "") + s;
  }
  function group(s) {
    if (s === "ERROR") return s;
    const neg = s.startsWith("-"); if (neg) s = s.slice(1);
    let [a, b] = s.split(".");
    a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + a + (b !== undefined ? "." + b : "");
  }
  function show() {
    if (!dispEl) return;
    dispEl.textContent = S.err ? "ERROR" : group(S.cur);
    memEl.textContent = S.mem !== null ? "M" : "";
  }
  function error() { S.err = true; S.tokens = []; S.open = 0; show(); }
  function evalTokens(t) {
    // t: numbers and operators (+ - * /) without parentheses
    const out = [], ops = [];
    const prec = { "+": 1, "-": 1, "*": 2, "/": 2 };
    const apply = () => {
      const o = ops.pop(), b = out.pop(), a = out.pop();
      if (o === "/" && b === 0) throw new Error("div0");
      out.push(o === "+" ? a + b : o === "-" ? a - b : o === "*" ? a * b : a / b);
    };
    for (const x of t) {
      if (typeof x === "number") out.push(x);
      else { while (ops.length && prec[ops[ops.length - 1]] >= prec[x]) apply(); ops.push(x); }
    }
    while (ops.length) apply();
    if (out.length !== 1) throw new Error("syntax");
    return out[0];
  }
  function evalAll(t) {
    // resolve parenthesis groups (single level) then evaluate
    const flat = []; let buf = null;
    for (const x of t) {
      if (x === "(") buf = [];
      else if (x === ")") { if (buf) { flat.push(evalTokens(buf)); buf = null; } }
      else (buf || flat).push(x);
    }
    if (buf) flat.push(evalTokens(buf));
    return evalTokens(flat);
  }
  function last() { return S.tokens[S.tokens.length - 1]; }
  function curVal() { return parseFloat(S.cur); }
  function setResult(v) {
    const f = fmt(v);
    if (f === null) return error();
    S.cur = f; S.fresh = true; show();
  }

  function press(k) {
    if (S.err && k !== "C") return;
    if (/^[0-9]$/.test(k)) {
      if (S.fresh) { S.cur = k; S.fresh = false; }
      else {
        const digits = S.cur.replace(/[-.]/g, "").length;
        if (digits >= MAXD) return;
        S.cur = S.cur === "0" ? k : S.cur === "-0" ? "-" + k : S.cur + k;
      }
      S.pendingNum = true; show(); return;
    }
    switch (k) {
      case ".":
        if (S.fresh) { S.cur = "0."; S.fresh = false; }
        else if (S.cur.indexOf(".") < 0) S.cur += ".";
        S.pendingNum = true; show(); return;
      case "+": case "-": case "*": case "/": {
        const l = last();
        if (!S.pendingNum && (l === "+" || l === "-" || l === "*" || l === "/")) { S.tokens[S.tokens.length - 1] = k; return; }
        if (l !== ")") S.tokens.push(curVal());
        // show running value of the completed part (respecting precedence) like the ETS calculator
        try {
          if (S.open === 0) {
            const lowPrec = k === "+" || k === "-";
            if (lowPrec) { const v = evalAll(S.tokens); const f = fmt(v); if (f === null) return error(); S.cur = f; }
          }
        } catch (e) { return error(); }
        S.tokens.push(k); S.fresh = true; S.pendingNum = false; show(); return;
      }
      case "(":
        if (S.open > 0) return; // nesting not supported
        { const l = last(); if (S.tokens.length && typeof l === "number") return; }
        if (S.tokens.length && last() === ")") return;
        S.tokens.push("("); S.open = 1; S.cur = "0"; S.fresh = true; S.pendingNum = false; show(); return;
      case ")": {
        if (S.open === 0) return;
        if (last() !== ")") S.tokens.push(curVal());
        const i = S.tokens.lastIndexOf("(");
        try {
          const v = evalTokens(S.tokens.slice(i + 1));
          const f = fmt(v); if (f === null) return error();
          S.tokens.push(")"); S.open = 0; S.cur = f; S.fresh = true; S.pendingNum = false; show();
        } catch (e) { error(); }
        return;
      }
      case "=": {
        if (last() !== ")") S.tokens.push(curVal());
        if (S.open) { S.tokens.push(")"); S.open = 0; }
        try { const v = evalAll(S.tokens); S.tokens = []; S.pendingNum = false; setResult(v); }
        catch (e) { error(); }
        return;
      }
      case "sqrt": {
        const v = curVal();
        if (v < 0) return error();
        const f = fmt(Math.sqrt(v)); if (f === null) return error();
        S.cur = f; S.fresh = true; S.pendingNum = true; show(); return;
      }
      case "neg":
        if (S.cur === "0" || S.cur === "0.") return;
        S.cur = S.cur.startsWith("-") ? S.cur.slice(1) : "-" + S.cur;
        S.pendingNum = true; show(); return;
      case "C":
        S.tokens = []; S.cur = "0"; S.fresh = true; S.err = false; S.open = 0; S.pendingNum = false; show(); return;
      case "CE":
        S.cur = "0"; S.fresh = true; show(); return;
      case "M+": {
        const v = (S.mem || 0) + curVal(); const f = fmt(v);
        if (f === null) return error();
        S.mem = parseFloat(f); S.fresh = true; show(); return;
      }
      case "MR":
        if (S.mem === null) return;
        S.cur = fmt(S.mem); S.fresh = true; S.pendingNum = true; show(); return;
      case "MC": S.mem = null; show(); return;
      case "T":
        if (onTransfer && !S.err) onTransfer(S.cur);
        return;
    }
  }

  const KEYS = [
    ["MR", "MR", "fn"], ["MC", "MC", "fn"], ["M+", "M+", "fn"], ["(", "(", "op"], [")", ")", "op"],
    ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "/", "op"], ["C", "C", "fn"],
    ["4", "4"], ["5", "5"], ["6", "6"], ["×", "*", "op"], ["CE", "CE", "fn"],
    ["1", "1"], ["2", "2"], ["3", "3"], ["−", "-", "op"], ["√", "sqrt", "op"],
    ["±", "neg", "op"], ["0", "0"], [".", "."], ["+", "+", "op"], ["=", "=", "op"],
  ];

  function build() {
    el = document.createElement("div");
    el.className = "calc hidden"; el.tabIndex = -1;
    el.innerHTML = '<div class="ch"><span>Calculator</span><button class="x" title="Close">✕</button></div>' +
      '<div class="disp"><span class="m"></span><span class="v">0</span></div><div class="keys"></div>';
    const keys = el.querySelector(".keys");
    for (const [lbl, k, cls] of KEYS) {
      const b = document.createElement("button");
      b.className = "k " + (cls || ""); b.textContent = lbl; b.dataset.k = k; b.type = "button";
      keys.appendChild(b);
    }
    transferBtn = document.createElement("button");
    transferBtn.className = "k wide"; transferBtn.textContent = "Transfer Display"; transferBtn.dataset.k = "T"; transferBtn.type = "button";
    keys.appendChild(transferBtn);
    dispEl = el.querySelector(".v"); memEl = el.querySelector(".m");
    keys.addEventListener("mousedown", e => e.preventDefault());
    keys.addEventListener("click", e => { const b = e.target.closest(".k"); if (b && !b.disabled) { press(b.dataset.k); el.focus(); } });
    el.querySelector(".x").addEventListener("click", () => GRECalc.hide(true));
    // drag by title bar
    const head = el.querySelector(".ch");
    head.addEventListener("pointerdown", e => {
      if (e.target.closest(".x")) return;
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = ev => { el.style.left = Math.max(0, Math.min(innerWidth - 60, ev.clientX - dx)) + "px"; el.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + "px"; };
      const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up); e.preventDefault();
    });
    el.addEventListener("keydown", e => {
      const map = { Enter: "=", "=": "=", "*": "*", "/": "/", "+": "+", "-": "-", ".": ".", "(": "(", ")": ")", Escape: "C" };
      if (/^[0-9]$/.test(e.key)) { press(e.key); e.preventDefault(); }
      else if (map[e.key]) { press(map[e.key]); e.preventDefault(); }
    });
    document.body.appendChild(el);
    el.style.left = Math.max(4, innerWidth - 330) + "px";
    el.style.top = "120px";
    show();
  }

  window.GRECalc = {
    press,
    show() { if (!el) build(); el.classList.remove("hidden");
      // keep it on screen after a phone is turned
      el.style.left = Math.max(0, Math.min(parseFloat(el.style.left), innerWidth - el.offsetWidth - 4)) + "px";
      el.style.top = Math.max(0, Math.min(parseFloat(el.style.top), innerHeight - el.offsetHeight)) + "px";
      el.focus(); GRECalc.onToggle && GRECalc.onToggle(true); },
    hide(user) { if (el) el.classList.add("hidden"); if (user) GRECalc.onToggle && GRECalc.onToggle(false); },
    isOpen() { return !!el && !el.classList.contains("hidden"); },
    setTransfer(fn) { if (!el) build(); onTransfer = fn; transferBtn.disabled = !fn; },
    reset() { Object.assign(S, { tokens: [], cur: "0", fresh: true, err: false, mem: null, open: 0, pendingNum: false }); show(); },
    display() { return S.err ? "ERROR" : S.cur; },
    onToggle: null,
  };
})();
