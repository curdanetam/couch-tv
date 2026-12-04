(function (root) {
  "use strict";

  var MIN = 60000;
  var REFRESH_EVERY = 10 * MIN;
  var TICK_EVERY = 30000;
  var BRIEF_PATH = "/api/brief";
  var DAY_END_FALLBACK = 18 * 60;
  var EVENING_NOTE = "Tomorrow's plan arrives at 8 PM";
  var NO_BRIEF = "No brief yet today";
  var DASH = "–";

  var days = {};
  var pending = null;
  var lastRefreshAt = 0;
  var lastDate = "";
  var timers = [];

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function ymdOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  function plusDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); }

  function minutesOf(v) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(v || ""));
    if (!m) return NaN;
    var h = +m[1], mi = +m[2];
    return h < 24 && mi < 60 ? h * 60 + mi : NaN;
  }

  function clip(v, n) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : ""; }

  function list(v, n, f) {
    return Array.isArray(v) ? v.slice(0, n).map(f).filter(Boolean) : [];
  }

  function normalize(j, date) {
    if (!j || typeof j !== "object") return null;
    var day = list(j.day, 12, function (e) {
      var s = minutesOf(e && e.start), en = minutesOf(e && e.end);
      if (!isFinite(s) || !isFinite(en) || en <= s) return null;
      return { start: e.start, end: e.end, label: clip(e.label, 80) };
    }).sort(function (a, b) { return minutesOf(a.start) - minutesOf(b.start); });
    return {
      for_date: clip(j.for_date, 10) || date,
      edition: j.edition === "evening" ? "evening" : "morning",
      summary: clip(j.summary, 1200),
      meetings: list(j.meetings, 3, function (m) {
        var label = clip(m && m.label, 80);
        return label ? { time: clip(m.time, 12), label: label } : null;
      }),
      day: day,
      todos: list(j.todos, 5, function (t) { var s = clip(t && t.text, 160); return s ? { text: s } : null; }),
      generated_at: clip(j.generated_at, 40)
    };
  }

  function fetchDay(date) {
    return fetch(BRIEF_PATH + "?date=" + encodeURIComponent(date), { credentials: "same-origin", cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error("brief " + r.status);
        return r.json().then(function (j) { return normalize(j, date); });
      });
  }

  function notify() {
    try { root.dispatchEvent(new Event("couchday")); } catch (e) {}
  }

  function refresh() {
    if (pending) return pending;
    var now = new Date();
    var today = ymdOf(now), tomorrow = ymdOf(plusDays(now, 1));
    lastDate = today;
    lastRefreshAt = now.getTime();
    pending = Promise.all([today, tomorrow].map(function (d) {
      return fetchDay(d).then(function (b) { days[d] = { at: Date.now(), brief: b, ok: true }; },
        function () { days[d] = { at: Date.now(), brief: days[d] ? days[d].brief : null, ok: false }; });
    })).then(function () { pending = null; notify(); }, function () { pending = null; notify(); });
    return pending;
  }

  function briefOn(date) { return days[date] ? days[date].brief : null; }

  function todayRange(now) {
    var b = briefOn(ymdOf(now));
    return b && b.day.length ? b.day : null;
  }

  function dayEndMinutes(now) {
    var d = todayRange(now);
    if (!d) return DAY_END_FALLBACK;
    var ends = d.map(function (e) { return minutesOf(e.end); }).filter(isFinite);
    return ends.length ? Math.max.apply(null, ends) : DAY_END_FALLBACK;
  }

  function isEvening(now) {
    return now.getHours() * 60 + now.getMinutes() >= dayEndMinutes(now);
  }

  function view(now) {
    now = now || new Date();
    var today = ymdOf(now), tomorrow = ymdOf(plusDays(now, 1));
    var evening = isEvening(now);
    var tb = briefOn(today), mb = briefOn(tomorrow);
    if (!evening) {
      var morning = !!tb && tb.edition === "morning" && tb.for_date === today;
      return {
        evening: false, date: today, label: "Today", brief: tb, morning: morning,
        summary: morning ? tb.summary : NO_BRIEF, todos: tb ? tb.todos : [], meetings: tb ? tb.meetings : [],
        day: tb ? tb.day : [], missing: false, loaded: !!days[today]
      };
    }
    return {
      evening: true, date: tomorrow, label: "Tomorrow", brief: mb, morning: !!mb && mb.edition === "morning",
      summary: mb ? mb.summary : EVENING_NOTE, todos: mb ? mb.todos : [], meetings: mb ? mb.meetings : [],
      day: mb ? mb.day : [], missing: !mb, loaded: !!days[tomorrow]
    };
  }

  function hm(v) {
    var m = minutesOf(v);
    if (!isFinite(m)) return "";
    var h = Math.floor(m / 60), mi = m % 60;
    return ((h % 12) || 12) + (mi ? ":" + pad(mi) : "") + " " + (h < 12 ? "AM" : "PM");
  }

  function short(v) {
    var m = minutesOf(v);
    if (!isFinite(m)) return "";
    var h = Math.floor(m / 60), mi = m % 60;
    return ((h % 12) || 12) + (mi ? ":" + pad(mi) : "");
  }

  function range(start, end) {
    var a = minutesOf(start), b = minutesOf(end);
    if (!isFinite(a) || !isFinite(b)) return "";
    var sa = a < 720 ? "AM" : "PM", sb = b < 720 ? "AM" : "PM";
    var left = short(start) + (sa === sb ? "" : " " + sa);
    return left + " " + DASH + " " + short(end) + " " + sb;
  }

  function sample(now) {
    now = now || new Date();
    return {
      for_date: ymdOf(now), edition: "morning",
      summary: "Five meetings today, from 8:30. Your clearest stretch is 9:15 to 11, good for the board deck.",
      meetings: [{ time: "8:30", label: "Board prep call" }, { time: "11:00", label: "Product review" }, { time: "12:30", label: "Lunch with the CFO" }],
      day: [
        { start: "08:30", end: "09:15", label: "Board prep call" },
        { start: "11:00", end: "12:00", label: "Product review" },
        { start: "12:30", end: "13:30", label: "Lunch with the CFO" },
        { start: "15:00", end: "16:00", label: "Investor update" },
        { start: "17:30", end: "18:00", label: "Call with the regional office" }
      ],
      todos: [{ text: "Sign board minutes" }, { text: "Share deck with CFO" }, { text: "Call the architect" }, { text: "Book flights" }, { text: "Renew gym pass" }],
      generated_at: ""
    };
  }

  function mount(root, cls) {
    if (root.__cdNode && root.__cdNode.parentNode === root) root.removeChild(root.__cdNode);
    var node = document.createElement("div");
    node.className = cls;
    root.__cdNode = node;
    root.appendChild(node);
    return node;
  }

  var mounted = [];

  var hugged = [];

  function contentBottom(node) {
    var last = node.lastElementChild;
    while (last && last.lastElementChild && getComputedStyle(last).flexGrow !== "0") last = last.lastElementChild;
    if (!last) return 0;
    var pad = parseFloat(getComputedStyle(node).paddingBottom) || 0;
    var box = node.getBoundingClientRect();
    return (last.getBoundingClientRect().bottom - box.top) / scaleOf(node, box) + pad;
  }

  function scaleOf(node, box) {
    var r = box || node.getBoundingClientRect();
    return node.offsetHeight > 0 && r.height > 0 ? r.height / node.offsetHeight : 1;
  }

  function whenShown(root) {
    if (root.__hugWait) return;
    root.__hugWait = true;
    var tries = 0;
    (function wait() {
      if (root.isConnected && root.offsetParent !== null) {
        root.__hugWait = false;
        if (root.__cdRender) root.__cdRender.apply(null, [root].concat(root.__cdArgs));
      } else if (++tries < 200) setTimeout(wait, 50);
      else root.__hugWait = false;
    })();
  }

  function hug(root, node, b, min) {
    if (!root.isConnected || root.offsetParent === null) return whenShown(root);
    root.__hug = { need: Math.ceil(contentBottom(node)), min: min, max: b.h };
    hugged = hugged.filter(function (x) { return x.isConnected; });
    if (hugged.indexOf(root) < 0) hugged.push(root);
    var shown = hugged.filter(function (x) { return x.offsetParent !== null; });
    var need = Math.max.apply(null, shown.map(function (x) { return x.__hug.need; }).concat([0]));
    shown.forEach(function (x) { x.style.height = Math.round(Math.min(x.__hug.max, Math.max(x.__hug.min, need))) + "px"; });
  }

  function bind(root, render, args) {
    root.__cdRender = render;
    root.__cdArgs = args;
    if (mounted.indexOf(root) < 0) mounted.push(root);
  }

  function redrawAll() {
    mounted = mounted.filter(function (r) { return r.isConnected; });
    mounted.forEach(function (r) { r.__cdRender.apply(null, [r].concat(r.__cdArgs)); });
  }

  function check() {
    var now = new Date();
    if (ymdOf(now) !== lastDate || now.getTime() - lastRefreshAt >= REFRESH_EVERY) refresh();
    notify();
  }

  function start() {
    if (timers.length) return;
    refresh();
    timers.push(setInterval(check, TICK_EVERY));
  }

  root.addEventListener("couchday", redrawAll);

  root.CouchDay = { scaleOf: scaleOf,
    start: start,
    mount: mount,
    hug: hug,
    bind: bind,
    refresh: refresh,
    view: view,
    sample: sample,
    hm: hm,
    short: short,
    range: range,
    minutesOf: minutesOf,
    ymdOf: ymdOf,
    plusDays: plusDays,
    normalize: normalize,
    NO_BRIEF: NO_BRIEF,
    EVENING_NOTE: EVENING_NOTE,
    DASH: DASH
  };

  if (typeof document !== "undefined" && document.readyState !== "loading") start();
  else if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", start);
})(typeof window !== "undefined" ? window : this);
