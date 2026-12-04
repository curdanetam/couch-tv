(function (root) {
  "use strict";

  var ESPN = "https://site.api.espn.com/apis/site/v2/sports/";
  var REAL_MADRID = "86";
  var RM_SCHEDULE = ESPN + "soccer/esp.1/teams/" + REAL_MADRID + "/schedule";
  var BOARDS = [
    { url: ESPN + "soccer/uefa.champions/scoreboard", league: "UCL", rank: 0 },
    { url: ESPN + "soccer/esp.copa_del_rey/scoreboard", league: "Copa", rank: 1 },
    { url: ESPN + "soccer/esp.1/scoreboard", league: "LaLiga", rank: 2 },
    { url: ESPN + "basketball/nba/scoreboard", league: "NBA", rank: 3 }
  ];
  var LIVE_EVERY = 60000;
  var IDLE_EVERY = 15 * 60000;
  var EVENING_HOUR = 17;
  var DASH = "–";
  var MAX_CARDS = 2;
  var SUB = "rgba(255,255,255,0.8)";

  var state = { date: "", at: 0, rm: null, boards: [], inFlight: false, timer: null };

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function dashed(date) { return date.replace(/-/g, ""); }

  function getJSON(url) {
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("espn " + r.status);
      return r.json();
    });
  }

  function comps(ev) { return ev && ev.competitions && ev.competitions[0] ? ev.competitions[0] : null; }

  function isLive(ev) {
    var c = comps(ev);
    return !!c && c.status && c.status.type && c.status.type.state === "in";
  }

  function anyLive() {
    var rmLive = (state.rm && state.rm.events || []).some(isLive);
    return rmLive || state.boards.some(function (b) { return (b.events || []).some(isLive); });
  }

  function schedule() {
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () {
      state.at = 0;
      load(state.date);
    }, anyLive() ? LIVE_EVERY : IDLE_EVERY);
  }

  function load(date) {
    if (state.inFlight) return;
    var lifetime = anyLive() ? LIVE_EVERY : IDLE_EVERY;
    if (state.date === date && Date.now() - state.at < lifetime) return;
    state.inFlight = true;
    state.date = date;
    var ds = dashed(date);
    var asks = BOARDS.map(function (b) {
      return getJSON(b.url + "?dates=" + ds).then(function (j) { return { league: b.league, rank: b.rank, events: j.events || [] }; }, function () { return null; });
    });
    Promise.all([getJSON(RM_SCHEDULE).then(function (j) { return j.events || []; }, function () { return null; }), Promise.all(asks)]).then(function (r) {
      state.rm = r[0];
      state.boards = r[1].filter(Boolean);
      state.at = Date.now();
      state.inFlight = false;
      schedule();
      root.dispatchEvent(new Event("couchday"));
    }, function () {
      state.inFlight = false;
      root.dispatchEvent(new Event("couchday"));
    });
  }

  function crestOf(t) {
    if (!t) return "";
    var href = t.logo || (t.logos && t.logos[0] && t.logos[0].href) || "";
    return /^https:\/\//.test(href) ? href : "";
  }

  function sideOf(c, which) {
    var s = (c.competitors || []).filter(function (x) { return x.homeAway === which; })[0] || {};
    var t = s.team || {};
    return { name: String(t.shortDisplayName || t.displayName || t.name || "").slice(0, 26), crest: crestOf(t), score: s.score, id: String(t.id || ""), winner: s.winner === true };
  }

  function channelOf(c) {
    var b = (c.broadcasts || [])[0] || (c.geoBroadcasts || [])[0] || null;
    if (!b) return "";
    var m = b.media || {};
    return String(m.shortName || (b.names || [])[0] || "").slice(0, 24);
  }

  function clockTime(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  function toCard(ev, league, dayMode, now) {
    var c = comps(ev);
    if (!c) return null;
    var when = clockTime(ev.date || c.date);
    var live = isLive(ev), post = c.status && c.status.type && c.status.type.state === "post";
    var tomorrow = root.CouchDay.ymdOf(root.CouchDay.plusDays(new Date(now), 1));
    var label = dayMode === "tomorrow" || (when && root.CouchDay.ymdOf(when) === tomorrow) ? "Tomorrow" : when && when.getHours() >= EVENING_HOUR ? "Tonight" : "Today";
    var detail = c.status && c.status.type ? String(c.status.type.shortDetail || "") : "";
    return {
      id: String(ev.id || ""), league: league, channel: channelOf(c), when: when, live: live, post: post,
      minute: live ? String((c.status && c.status.displayClock) || "") : "",
      label: live ? "Live" : post ? "Full time" : label,
      home: sideOf(c, "home"), away: sideOf(c, "away"), detail: detail, rm: false
    };
  }

  function rmCard(dayMode, date) {
    var evs = (state.rm || []).filter(function (ev) {
      var c = comps(ev);
      return c && (c.competitors || []).some(function (x) { return x.team && String(x.team.id) === REAL_MADRID; });
    });
    var now = Date.now();
    var pick = evs.filter(function (ev) { return isLive(ev); })[0];
    if (!pick) {
      pick = evs.filter(function (ev) {
        var w = clockTime(ev.date);
        if (!w) return false;
        var c = comps(ev);
        if (c && c.status && c.status.type && c.status.type.state === "post") return false;
        if (dayMode === "tomorrow") return root.CouchDay.ymdOf(w) === date;
        return w.getTime() > now - 3 * 3600000;
      })[0];
    }
    if (!pick) return null;
    var card = toCard(pick, leagueName(pick), dayMode, now);
    if (card) card.rm = true;
    return card;
  }

  function leagueName(ev) {
    var lg = ev.league || {};
    var slug = String(lg.slug || "");
    if (/copa/.test(slug)) return "Copa";
    if (/esp\.1|laliga/i.test(slug + " " + (lg.name || ""))) return "LaLiga";
    if (/champions/.test(slug)) return "UCL";
    return String(lg.shortName || lg.name || "");
  }

  function bigCards(dayMode, date, skipId) {
    var out = [];
    state.boards.forEach(function (b) {
      (b.events || []).forEach(function (ev) {
        var w = clockTime(ev.date);
        if (!w || root.CouchDay.ymdOf(w) !== date) return;
        if (String(ev.id || "") === skipId) return;
        var card = toCard(ev, b.league, dayMode, Date.now());
        if (card) out.push({ card: card, rank: b.rank, at: w.getTime() });
      });
    });
    return out.sort(function (a, b) { return a.rank - b.rank || a.at - b.at; }).map(function (x) { return x.card; });
  }

  function cardsFor(view) {
    var rm = rmCard(view.evening ? "tomorrow" : "today", view.date);
    var big = bigCards(view.evening ? "tomorrow" : "today", view.date, rm ? rm.id : "");
    return (rm ? [rm] : []).concat(big).slice(0, MAX_CARDS);
  }

  function timeOf(card) {
    if (!card.when) return "";
    var h = card.when.getHours(), m = card.when.getMinutes();
    return ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
  }

  function middleOf(card) {
    if (card.live || card.post) {
      var score = (card.home.score || "0") + " " + DASH + " " + (card.away.score || "0");
      return { big: score, small: card.live ? "Live " + card.minute : card.detail };
    }
    return { big: timeOf(card), small: card.label };
  }

  var TEXT = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0";

  function crestNode(side) {
    var box = el("div", "width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center");
    if (side.crest) {
      var img = document.createElement("img");
      img.src = side.crest;
      img.alt = "";
      img.style.cssText = "width:44px;height:44px;object-fit:contain;filter:drop-shadow(0 2px 6px rgba(0,0,0,.35))";
      box.appendChild(img);
    }
    return box;
  }

  function rowCells(card, n) {
    var at = "grid-row:" + n + ";position:relative;min-width:0;display:flex;align-items:center;";
    var mid = middleOf(card);
    var back = el("div", "grid-row:" + n + ";grid-column:1 / -1;border-radius:14px;background:rgba(14,14,20,0.62);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,0.14),0 10px 26px rgba(0,0,0,0.28)");
    var league = el("div", at + "grid-column:1;padding:0 4px 0 18px");
    league.appendChild(el("span", TEXT + ";color:" + SUB + ";font-size:23px;font-weight:600", card.league));
    var home = el("div", at + "grid-column:2;justify-content:flex-end;gap:8px");
    home.appendChild(el("span", TEXT + ";color:#ffffff;font-size:24px;font-weight:600", card.home.name));
    home.appendChild(crestNode(card.home));
    var centre = el("div", at + "grid-column:3;justify-content:center;gap:6px;white-space:nowrap;padding:0 8px");
    centre.appendChild(el("span", "color:#ffffff;font-size:27px;font-weight:700", mid.big));
    centre.appendChild(el("span", "color:" + (card.live ? "#ff8a80" : SUB) + ";font-size:20px;font-weight:" + (card.live ? 700 : 500), mid.small));
    var away = el("div", at + "grid-column:4;gap:8px");
    away.appendChild(crestNode(card.away));
    away.appendChild(el("span", TEXT + ";color:#ffffff;font-size:24px;font-weight:600", card.away.name));
    var channel = el("div", at + "grid-column:5;justify-content:flex-end;max-width:200px;box-sizing:border-box;padding:0 18px 0 6px");
    channel.appendChild(el("span", TEXT + ";color:" + SUB + ";font-size:23px;font-weight:600", card.channel));
    return [back, league, home, centre, away, channel];
  }

  function render(root_, o, b, env) {
    var CD = root.CouchDay;
    var node = CD.mount(root_, "cd-fixtures");
    node.style.cssText = "box-sizing:border-box;width:100%;height:100%;padding:0;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;text-align:left";
    var view = env.demo ? { evening: false, date: CD.ymdOf(new Date()) } : CD.view();
    var note = function (t) { node.appendChild(el("div", "flex:none;color:" + SUB + ";font-size:24px;line-height:44px;text-shadow:0 2px 18px rgba(0,0,0,.42)", t)); };
    if (env.demo) return note("Sample fixtures");
    load(view.date);
    if (!state.at) return note("Getting the fixtures");
    var cards = cardsFor(view);
    if (!cards.length) return note(view.evening ? "No fixtures tomorrow" : "No fixtures coming up");
    var grid = el("div", "flex:none;display:grid;grid-template-columns:auto minmax(0,1fr) auto minmax(0,1fr) auto;grid-auto-rows:54px;row-gap:8px");
    cards.forEach(function (c, i) { rowCells(c, i + 1).forEach(function (x) { grid.appendChild(x); }); });
    node.appendChild(grid);
  }

  if (root.CouchWidgets) root.CouchWidgets.define("fixtures", function (rootEl, o, b, env) {
    render(rootEl, o, b, env);
    root.CouchDay.bind(rootEl, render, [o, b, env]);
    return rootEl;
  });
})(typeof window !== "undefined" ? window : this);
