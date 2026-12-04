(function (root) {
  "use strict";

  var ESPN = "https://site.api.espn.com/apis/site/v2/sports/";
  var REAL_MADRID = "86";
  var FEEDS = {
    rm: ESPN + "soccer/all/teams/" + REAL_MADRID + "/schedule?fixture=true",
    ucl: ESPN + "soccer/uefa.champions/scoreboard",
    copa: ESPN + "soccer/esp.copa_del_rey/scoreboard",
    f1: ESPN + "racing/f1/scoreboard",
    atp: ESPN + "tennis/atp/scoreboard",
    wta: ESPN + "tennis/wta/scoreboard"
  };
  var RM_RESULTS = ESPN + "soccer/all/teams/" + REAL_MADRID + "/schedule";
  var BIG_CLUBS = ["Barcelona", "Manchester City", "Liverpool", "Arsenal", "Bayern Munich", "Paris Saint-Germain", "Inter", "AC Milan", "Juventus", "Chelsea", "Manchester United", "Atlético Madrid", "Borussia Dortmund"];
  var SLAMS = [[/australian open/i, "Australian Open"], [/roland garros|french open/i, "Roland Garros"], [/wimbledon/i, "Wimbledon"], [/us open/i, "US Open"]];
  var LEAGUES = { "esp.1": "LaLiga", "uefa.champions": "Champions League", "esp.copa_del_rey": "Copa del Rey" };
  var HOUR = 3600000;
  var DAY = 24 * HOUR;
  var WEEK = 7 * DAY;
  var RM_AHEAD = 14 * DAY;
  var HOLD_AFTER = 10 * 60000;
  var LIVE_EVERY = 60000;
  var IDLE_EVERY = 15 * 60000;
  var EVENING_HOUR = 17;
  var RM_DWELL = 12000;
  var DWELL = 7000;
  var MAX_CARDS = 5;
  var MAX_UCL = 2;
  var DASH = "–";
  var SUB = "rgba(255,255,255,0.8)";
  var LIVE = "#ff8a80";
  var ENTER = "cubic-bezier(0.22,1,0.36,1)";
  var WORDS = { loading: "Getting the fixtures", empty: "No big games this week", error: "Can't reach the fixtures right now", sample: "Sample fixtures", live: "Live", fullTime: "Full time", tbd: "players to be decided", f1: "Formula 1" };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var FLAG = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/></svg>';
  var TROPHY = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M10 14.66V17a1 1 0 0 1-1 1a2 2 0 0 0-2 2v2m7-7.34V17a1 1 0 0 0 1 1a2 2 0 0 1 2 2v2m.916-12H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/></g></svg>';

  var state = { feeds: {}, at: 0, failed: false, inFlight: false, timer: null, liveId: "", hold: null };

  function getJSON(url) {
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("espn " + r.status);
      return r.json();
    });
  }

  function eventsOf(j) { return j && Array.isArray(j.events) ? j.events : []; }

  function comps(ev) { return ev && ev.competitions && ev.competitions[0] ? ev.competitions[0] : null; }

  function stateOf(c) { return c && c.status && c.status.type ? String(c.status.type.state || "") : ""; }

  function timeOf(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  function crestOf(t) {
    if (!t) return "";
    var href = t.logo || (t.logos && t.logos[0] && t.logos[0].href) || "";
    return /^https:\/\//.test(href) ? href : "";
  }

  function channelOf(c) {
    var b = (c.broadcasts || [])[0] || (c.geoBroadcasts || [])[0] || null;
    if (!b) return "";
    var m = b.media || {};
    return String(m.shortName || (b.names || [])[0] || "").slice(0, 24);
  }

  function teamsOf(c) { return (c && c.competitors || []).map(function (x) { return x.team || {}; }); }

  function isRealMadrid(t) { return String(t.id || "") === REAL_MADRID || t.displayName === "Real Madrid"; }

  function sideOf(c, which, i) {
    var all = c.competitors || [];
    var s = all.filter(function (x) { return x.homeAway === which; })[0] || all[i] || {};
    var t = s.team || {};
    return { name: String(t.shortDisplayName || t.displayName || t.name || "").slice(0, 26), crest: crestOf(t), score: s.score === undefined ? "" : String(s.score) };
  }

  function leagueOf(lg) {
    lg = lg || {};
    return LEAGUES[lg.slug] || String(lg.shortName || lg.name || "");
  }

  function inWindow(at, now, ahead) { return !!at && at.getTime() > now - 3 * HOUR && at.getTime() <= now + ahead; }

  function matchCard(ev, c, key, tier, rank, league) {
    var st = stateOf(c);
    return {
      key: key, kind: "match", tier: tier, rank: rank, at: timeOf(c.date || ev.date), live: st === "in", post: st === "post",
      minute: st === "in" ? String((c.status && c.status.displayClock) || "") : "",
      league: league, channel: channelOf(c), home: sideOf(c, "home", 0), away: sideOf(c, "away", 1), timed: true
    };
  }

  function rmPrimary(feeds, now) {
    if (state.hold && state.hold.until > now) return state.hold.card;
    var evs = eventsOf(feeds.rm).filter(function (ev) { return teamsOf(comps(ev)).some(isRealMadrid); });
    evs = evs.slice().sort(function (a, b) { return (timeOf(a.date) || 0) - (timeOf(b.date) || 0); });
    var pick = evs.filter(function (ev) { return stateOf(comps(ev)) === "in"; })[0] ||
      evs.filter(function (ev) { return stateOf(comps(ev)) !== "post" && inWindow(timeOf(ev.date), now, RM_AHEAD); })[0];
    if (!pick) return null;
    var card = matchCard(pick, comps(pick), "rm-" + pick.id, 0, 0, leagueOf(pick.league));
    card.rm = true;
    return card;
  }

  function upcoming(c, now) {
    var st = stateOf(c);
    return st === "in" || (st !== "post" && inWindow(timeOf(c.date), now, WEEK));
  }

  function uclCards(feeds, now) {
    return eventsOf(feeds.ucl).map(function (ev) {
      var c = comps(ev);
      if (!c || !upcoming(c, now)) return null;
      var teams = teamsOf(c);
      if (teams.length < 2 || teams.some(isRealMadrid)) return null;
      var big = teams.filter(function (t) { return BIG_CLUBS.indexOf(t.displayName) >= 0; }).length;
      if (!big) return null;
      var slug = String(ev.season && ev.season.slug || "");
      var knockout = !!slug && slug !== "league-phase" && !/qualif/.test(slug);
      return matchCard(ev, c, "ucl-" + ev.id, 1, (knockout ? 0 : 2) + (big === 2 ? 0 : 1), LEAGUES["uefa.champions"]);
    }).filter(Boolean).sort(byRank).slice(0, MAX_UCL);
  }

  function f1Cards(feeds, now) {
    var out = [];
    eventsOf(feeds.f1).forEach(function (ev) {
      (ev.competitions || []).forEach(function (c) {
        if (!c.type || c.type.abbreviation !== "Race" || !upcoming(c, now)) return;
        var circ = ev.circuit || {};
        var place = String(circ.fullName || "").replace(/\s+Circuit$/i, "");
        var country = circ.address && circ.address.country ? String(circ.address.country) : "";
        var where = [place, country].filter(Boolean).join(", ");
        out.push({ key: "f1-" + ev.id, kind: "event", icon: "flag", tier: 2, rank: 0, at: timeOf(c.date), live: stateOf(c) === "in", post: false, minute: "",
          league: WORDS.f1 + (where ? " · " + where : ""), channel: channelOf(c), title: String(ev.name || ""), timed: true });
      });
    });
    return out;
  }

  function slamOf(name) {
    for (var i = 0; i < SLAMS.length; i++) if (SLAMS[i][0].test(name)) return SLAMS[i][1];
    return "";
  }

  function roundOf(name) {
    if (/^quarter/i.test(name)) return { word: "quarter-final", rank: 2 };
    if (/^semi/i.test(name)) return { word: "semi-final", rank: 1 };
    if (/^final$/i.test(name)) return { word: "final", rank: 0 };
    return null;
  }

  function playerOf(x) {
    var a = x && (x.athlete || x.roster) || {};
    var n = String(a.displayName || "");
    return /^tbd$/i.test(n) ? "" : n.slice(0, 26);
  }

  function tennisCards(feeds, now) {
    var out = [];
    [["atp", "Men's"], ["wta", "Women's"]].forEach(function (tour) {
      eventsOf(feeds[tour[0]]).forEach(function (ev) {
        var slam = slamOf(String(ev.name || ""));
        if (!slam) return;
        var rounded = false;
        (ev.groupings || []).forEach(function (g) {
          var slug = String(g.grouping && g.grouping.slug || "");
          if (slug !== "mens-singles" && slug !== "womens-singles") return;
          var who = slug === "mens-singles" ? "Men's" : "Women's";
          (g.competitions || []).forEach(function (c) {
            var rn = c.round && c.round.displayName ? String(c.round.displayName) : "";
            if (rn) rounded = true;
            var r = roundOf(rn);
            if (!r || !upcoming(c, now)) return;
            var label = who + " " + r.word;
            var a = playerOf((c.competitors || [])[0]), b = playerOf((c.competitors || [])[1]);
            var base = { key: "ten-" + c.id, tier: 3, rank: r.rank, at: timeOf(c.date), live: stateOf(c) === "in", post: false, minute: "", channel: channelOf(c), timed: true };
            if (a && b) {
              base.kind = "duel"; base.league = slam + " · " + label; base.home = { name: a, crest: "", score: "" }; base.away = { name: b, crest: "", score: "" };
            } else {
              base.kind = "event"; base.icon = "trophy"; base.league = slam; base.title = label + ", " + WORDS.tbd;
            }
            out.push(base);
          });
        });
        var end = timeOf(ev.endDate);
        if (!rounded && end && end.getTime() >= now && end.getTime() - now <= WEEK) {
          out.push({ key: "ten-final-" + tour[0] + "-" + ev.id, kind: "event", icon: "trophy", tier: 3, rank: 0, at: end, live: false, post: false, minute: "",
            league: slam, channel: "", title: tour[1] + " final, " + WORDS.tbd, timed: false });
        }
      });
    });
    var seen = {};
    return out.filter(function (x) { if (seen[x.key]) return false; seen[x.key] = true; return true; });
  }

  function otherCards(feeds, now, skip) {
    var out = [];
    eventsOf(feeds.copa).forEach(function (ev) {
      var c = comps(ev);
      if (!c || String(ev.season && ev.season.slug || "") !== "final" || !upcoming(c, now)) return;
      out.push(matchCard(ev, c, "copa-" + ev.id, 4, 0, LEAGUES["esp.copa_del_rey"] + " · Final"));
    });
    eventsOf(feeds.rm).forEach(function (ev) {
      var c = comps(ev);
      if (!c || !upcoming(c, now)) return;
      var teams = teamsOf(c);
      if (!teams.some(isRealMadrid) || !teams.some(function (t) { return t.displayName === "Barcelona"; })) return;
      out.push(matchCard(ev, c, "clasico-" + ev.id, 4, 1, leagueOf(ev.league)));
    });
    return out.filter(function (x) { return skip.indexOf(x.key.replace(/^[a-z]+-/, "")) < 0; });
  }

  function byRank(a, b) { return a.tier - b.tier || a.rank - b.rank || (a.at || 0) - (b.at || 0); }

  function pick(feeds, now) {
    var rm = rmPrimary(feeds, now);
    var skip = rm ? [rm.key.replace(/^rm-/, "")] : [];
    var rest = uclCards(feeds, now).concat(f1Cards(feeds, now), tennisCards(feeds, now), otherCards(feeds, now, skip)).sort(byRank);
    return (rm ? [rm] : []).concat(rest).slice(0, MAX_CARDS);
  }

  function anyLive() {
    return pick(state.feeds, Date.now()).some(function (c) { return c.live; });
  }

  function schedule() {
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () {
      state.at = 0;
      load();
    }, anyLive() ? LIVE_EVERY : IDLE_EVERY);
  }

  function notify() { root.dispatchEvent(new Event("couchday")); }

  function holdFinished(now) {
    var was = state.liveId;
    var rm = rmPrimary(state.feeds, now);
    state.liveId = rm && rm.live ? rm.key : state.liveId;
    if (!was || (rm && rm.key === was && rm.live)) return Promise.resolve();
    state.liveId = rm && rm.live ? rm.key : "";
    var id = was.replace(/^rm-/, "");
    var find = function (j) { return eventsOf(j).filter(function (ev) { return String(ev.id) === id && stateOf(comps(ev)) === "post"; })[0]; };
    var done = function (ev) {
      if (!ev) return;
      var card = matchCard(ev, comps(ev), was, 0, 0, leagueOf(ev.league));
      card.rm = true;
      state.hold = { card: card, until: Date.now() + HOLD_AFTER };
    };
    var here = find(state.feeds.rm);
    if (here) { done(here); return Promise.resolve(); }
    return getJSON(RM_RESULTS).then(function (j) { done(find(j)); }, function () {});
  }

  function load() {
    if (state.inFlight) return;
    if (state.at && Date.now() - state.at < (anyLive() ? LIVE_EVERY : IDLE_EVERY)) return;
    state.inFlight = true;
    var keys = Object.keys(FEEDS);
    Promise.all(keys.map(function (k) {
      return getJSON(FEEDS[k]).then(function (j) { return j; }, function () { return null; });
    })).then(function (got) {
      var any = false;
      keys.forEach(function (k, i) { if (got[i]) { state.feeds[k] = got[i]; any = true; } });
      state.failed = !any;
      state.at = Date.now();
      return holdFinished(Date.now());
    }).then(function () {
      state.inFlight = false;
      schedule();
      notify();
    }, function () {
      state.inFlight = false;
      state.failed = true;
      state.at = Date.now();
      schedule();
      notify();
    });
  }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function ymd(d) { return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); }

  function dayWord(at, now) {
    if (!at) return "";
    var today = new Date(now), tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12);
    if (ymd(at) === ymd(today)) return at.getHours() >= EVENING_HOUR ? "Tonight" : "Today";
    if (ymd(at) === ymd(tomorrow)) return "Tomorrow";
    return WEEKDAYS[at.getDay()] + ", " + MONTHS[at.getMonth()] + " " + at.getDate();
  }

  function clock(at) {
    if (!at) return "";
    var h = at.getHours(), m = at.getMinutes();
    return ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
  }

  function bigOf(card) {
    if (card.kind === "match" && (card.live || card.post)) return (card.home.score || "0") + " " + DASH + " " + (card.away.score || "0");
    return card.timed ? clock(card.at) : "";
  }

  function spoken(card, now) {
    var who = card.kind === "event" ? card.title : card.home.name + " vs " + card.away.name;
    if (card.live) return who + ", " + WORDS.live + " " + bigOf(card) + (card.minute ? " " + card.minute : "");
    if (card.post) return who + ", " + WORDS.fullTime + " " + bigOf(card);
    return who + ", " + [dayWord(card.at, now), bigOf(card)].filter(Boolean).join(" ");
  }

  var CLIP = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;";
  var NUM = "font-variant-numeric:tabular-nums;";

  function header(card, now) {
    var row = el("div", "display:flex;justify-content:space-between;align-items:center;height:26px;font-size:22px;line-height:26px;font-weight:600;color:" + SUB);
    row.appendChild(el("span", CLIP, card.league));
    var right = el("span", "margin-left:24px;flex:none;display:flex;align-items:center;white-space:nowrap;" + NUM);
    if (card.live) {
      var tag = el("span", "color:" + LIVE + ";font-weight:700;display:flex;align-items:center");
      tag.appendChild(el("span", "width:10px;height:10px;border-radius:5px;background:" + LIVE + ";margin-right:8px;flex:none"));
      tag.appendChild(document.createTextNode(WORDS.live + (card.minute ? " " + card.minute : "")));
      right.appendChild(tag);
      if (card.channel) right.appendChild(el("span", "white-space:pre", " · " + card.channel));
    } else {
      right.textContent = [card.post ? WORDS.fullTime : dayWord(card.at, now), card.channel].filter(Boolean).join(" · ");
    }
    row.appendChild(right);
    return row;
  }

  function crestNode(side, at) {
    var box = el("div", "width:68px;height:68px;flex:none;" + at);
    if (side.crest) {
      var img = document.createElement("img");
      img.src = side.crest;
      img.alt = "";
      img.style.cssText = "width:68px;height:68px;object-fit:contain;filter:drop-shadow(0 3px 8px rgba(0,0,0,.35))";
      box.appendChild(img);
    }
    return box;
  }

  var NAME = "font-size:31px;line-height:38px;font-weight:700;color:#ffffff;";
  var BIG = "font-size:36px;line-height:44px;font-weight:750;letter-spacing:-0.01em;color:#ffffff;" + NUM;

  function mainRow(card) {
    var row = el("div", "margin-top:8px;height:68px;display:flex;align-items:center");
    if (card.kind === "event") {
      var ev = el("div", "flex:1 1 0;min-width:0;display:flex;align-items:center");
      var mark = el("div", "width:68px;height:68px;flex:none;border-radius:16px;background:rgba(255,255,255,0.10);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,0.10);display:flex;align-items:center;justify-content:center;margin-right:18px;color:#ffffff");
      mark.innerHTML = card.icon === "trophy" ? TROPHY : FLAG;
      ev.appendChild(mark);
      ev.appendChild(el("div", CLIP + NAME, card.title));
      row.appendChild(ev);
      row.appendChild(el("div", "flex:none;text-align:right;margin-left:24px;white-space:nowrap;" + BIG, bigOf(card)));
      return row;
    }
    var crests = card.kind === "match";
    var home = el("div", "flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:flex-end");
    home.appendChild(el("span", CLIP + NAME, card.home.name));
    if (crests) home.appendChild(crestNode(card.home, "margin-left:18px"));
    var away = el("div", "flex:1 1 0;min-width:0;display:flex;align-items:center");
    if (crests) away.appendChild(crestNode(card.away, "margin-right:18px"));
    away.appendChild(el("span", CLIP + NAME, card.away.name));
    row.appendChild(home);
    row.appendChild(el("div", "flex:none;width:220px;text-align:center;white-space:nowrap;" + BIG, bigOf(card)));
    row.appendChild(away);
    return row;
  }

  function calm() { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }

  function slideLook(on, solo) {
    var pos = "position:absolute;left:28px;right:28px;top:" + (solo ? 14 : 22) + "px;bottom:14px;display:flex;flex-direction:column;justify-content:center;";
    if (calm()) return pos + "opacity:" + (on ? 1 : 0) + ";transition:opacity 300ms linear";
    return pos + (on ? "opacity:1;transform:none;transition:opacity 400ms " + ENTER + " 120ms,transform 400ms " + ENTER + " 120ms"
      : "opacity:0;transform:translateY(8px);transition:opacity 200ms ease-in,transform 200ms ease-in");
  }

  function dwellOf(card) { return card.rm ? RM_DWELL : DWELL; }

  function glass(node) {
    node.style.cssText = "position:relative;box-sizing:border-box;width:100%;height:100%;border-radius:20px;overflow:hidden;background:rgba(14,14,20,0.62);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,0.14),0 10px 26px rgba(0,0,0,0.28);text-align:left";
  }

  function noteCard(node, text) {
    var n = el("div", "position:absolute;left:28px;right:28px;top:0;bottom:0;display:flex;align-items:center;justify-content:center;text-align:center;font-size:24px;line-height:30px;font-weight:500;color:" + SUB, text);
    n.setAttribute("role", "status");
    node.appendChild(n);
  }

  function show(rotor, animate) {
    rotor.slides.forEach(function (s, j) {
      s.style.cssText = slideLook(j === rotor.at, rotor.solo);
      s.setAttribute("aria-hidden", j === rotor.at ? "false" : "true");
    });
    if (!rotor.segs) return;
    var left = rotor.paused ? 0 : Math.max(0, rotor.dwell[rotor.at] - rotor.done);
    for (var j = 0; j < rotor.segs.length; j++) {
      var fill = rotor.segs[j];
      fill.style.transition = "none";
      fill.style.transform = j < rotor.at ? "scaleX(1)" : j === rotor.at && !rotor.paused ? "scaleX(" + (rotor.done / rotor.dwell[j]) + ")" : "scaleX(0)";
      if (j === rotor.at && !rotor.paused && animate) {
        void fill.offsetWidth;
        fill.style.transition = "transform " + Math.round(left) + "ms linear";
        fill.style.transform = "scaleX(1)";
      }
    }
  }

  function stopTimer(rotor) {
    if (rotor.timer) clearTimeout(rotor.timer);
    rotor.timer = null;
  }

  function run(host, rotor, tries) {
    stopTimer(rotor);
    if (!host.isConnected) {
      tries = tries || 0;
      if (tries < 200) rotor.timer = setTimeout(function () { run(host, rotor, tries + 1); }, 50);
      else if (rotor.watch) rotor.watch.disconnect();
      return;
    }
    if (rotor.slides.length < 2 || rotor.paused) { show(rotor, false); return; }
    rotor.startedAt = Date.now() - rotor.done;
    show(rotor, true);
    rotor.timer = setTimeout(function () {
      rotor.timer = null;
      if (!host.isConnected) { if (rotor.watch) rotor.watch.disconnect(); return; }
      rotor.at = (rotor.at + 1) % rotor.slides.length;
      rotor.done = 0;
      run(host, rotor);
    }, Math.max(0, rotor.dwell[rotor.at] - rotor.done));
  }

  function focusWatch(host, rotor) {
    if (typeof MutationObserver === "undefined") return null;
    var obs = new MutationObserver(function () {
      var r = host.__fxRotor;
      if (!r) return;
      var focused = host.classList.contains("cw-focus");
      if (focused === r.paused) return;
      r.paused = focused;
      r.done = 0;
      if (focused) { stopTimer(r); show(r, false); } else run(host, r);
    });
    obs.observe(host, { attributes: true, attributeFilter: ["class"] });
    return obs;
  }

  function slideFor(card, now) {
    var s = el("div", "");
    s.setAttribute("role", "group");
    s.setAttribute("aria-label", spoken(card, now));
    s.appendChild(header(card, now));
    s.appendChild(mainRow(card));
    return s;
  }

  function signature(cards, now) {
    return cards.map(function (c) { return c.key + "|" + spoken(c, now) + "|" + c.channel + "|" + c.league; }).join("\n");
  }

  function rotate(host, node, cards, now) {
    var old = host.__fxRotor;
    var hold = cards[0] && cards[0].rm && (cards[0].live || cards[0].post);
    var shown = hold ? [cards[0]] : cards;
    var rotor = { slides: [], segs: null, dwell: shown.map(dwellOf), keys: shown.map(function (c) { return c.key; }), at: 0, done: 0, solo: shown.length < 2, paused: host.classList.contains("cw-focus"), timer: null, watch: null };
    if (old) {
      stopTimer(old);
      rotor.watch = old.watch;
      var was = old.keys[old.at], k = rotor.keys.indexOf(was);
      if (k >= 0) { rotor.at = k; rotor.done = old.paused || !old.startedAt ? 0 : Math.min(rotor.dwell[k], Math.max(0, Date.now() - old.startedAt)); }
    }
    if (!rotor.watch) rotor.watch = focusWatch(host, rotor);
    host.__fxRotor = rotor;
    if (!rotor.solo) {
      var bar = el("div", "position:absolute;left:28px;right:28px;top:14px;height:4px;display:flex");
      bar.setAttribute("aria-hidden", "true");
      rotor.segs = shown.map(function (c, i) {
        var b = el("b", "position:relative;display:block;height:4px;border-radius:2px;background:rgba(255,255,255,0.24);overflow:hidden;flex:" + rotor.dwell[i] + " 1 0px;min-width:0" + (i ? ";margin-left:8px" : ""));
        var fill = el("i", "position:absolute;left:0;top:0;bottom:0;width:100%;background:#ffffff;-webkit-transform-origin:0 50%;transform-origin:0 50%;transform:scaleX(0)");
        b.appendChild(fill);
        bar.appendChild(b);
        return fill;
      });
      node.appendChild(bar);
    }
    rotor.slides = shown.map(function (c) { var s = slideFor(c, now); node.appendChild(s); return s; });
    run(host, rotor);
  }

  function render(host, o, b, env) {
    var CD = root.CouchDay;
    host.setAttribute("data-act", "menu");
    host.setAttribute("data-name", "Home menu");
    var now = Date.now();
    var cards = env.demo ? [] : pick(state.feeds, now);
    var word = env.demo ? WORDS.sample : !cards.length ? (state.failed && !Object.keys(state.feeds).length ? WORDS.error : state.at ? WORDS.empty : WORDS.loading) : "";
    if (!env.demo) load();
    var sig = word || signature(cards, now);
    if (host.__fxSig === sig && host.__cdNode && host.__cdNode.parentNode === host) return;
    host.__fxSig = sig;
    var node = CD.mount(host, "cd-fixtures");
    glass(node);
    if (word) {
      if (host.__fxRotor) { stopTimer(host.__fxRotor); host.__fxRotor.keys = []; }
      node.setAttribute("aria-label", word);
      return noteCard(node, word);
    }
    node.setAttribute("aria-roledescription", "carousel");
    node.setAttribute("aria-label", "Coming up");
    rotate(host, node, cards, now);
  }

  root.CouchFixtures = { pick: pick, dayWord: dayWord, FEEDS: FEEDS, BIG_CLUBS: BIG_CLUBS };

  if (root.CouchWidgets) root.CouchWidgets.define("fixtures", function (rootEl, o, b, env) {
    render(rootEl, o, b, env);
    root.CouchDay.bind(rootEl, render, [o, b, env]);
    return rootEl;
  });
})(typeof window !== "undefined" ? window : this);
