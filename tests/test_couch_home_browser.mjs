import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN_FILE = process.env.COUCHTV_HOME_DESIGN || path.join(ROOT, "..", "couch-tv-home-config", "design.json");
const SHOTS = path.join(os.homedir(), ".agents", "scratch", "2026-12-04-couch-tv", "build", "shots");
const TZ = "America/New_York";
const FRAME = { width: 1920, height: 1080 };
let chromium;
try {
  const req = createRequire(path.join(process.env.COUCHTV_PLAYWRIGHT || path.join(os.homedir(), ".agents", "scratch", "2026-12-04-couch-tv", "build", "pw"), "package.json"));
  chromium = req("playwright").chromium;
} catch (e) {
  console.log("SKIP: Playwright is not installed (set COUCHTV_PLAYWRIGHT to a folder that has it)");
  process.exit(0);
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".mp4": "video/mp4" };
const CREST_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><path d="M30 3 54 11v18c0 15-10 24-24 28C16 53 6 44 6 29V11z" fill="#f4f4f6" stroke="#c9a227" stroke-width="3"/><path d="M30 13 44 18v11c0 9-6 15-14 18-8-3-14-9-14-18V18z" fill="#1f4fa8"/><circle cx="30" cy="30" r="6" fill="#c9a227"/></svg>';

const state = { brief: "morning", espn: "pre" };

const BRIEFS = {
  "2026-12-04": { for_date: "2026-12-04", edition: "morning", summary: "Five meetings today, from 8:30. Your clearest stretch is 9:15 to 11, good for the board deck.",
    meetings: [{ time: "08:30", label: "Board prep call" }, { time: "11:00", label: "Product review" }, { time: "12:30", label: "Lunch with the CFO" }],
    day: [{ start: "08:30", end: "09:15", label: "Board prep call" }, { start: "11:00", end: "12:00", label: "Product review" }, { start: "12:30", end: "13:30", label: "Lunch with the CFO" },
      { start: "15:00", end: "16:00", label: "Investor update" }, { start: "17:30", end: "18:00", label: "Call with the regional office" }],
    todos: [{ text: "Sign board minutes" }, { text: "Share deck with CFO" }, { text: "Call the architect" }, { text: "Book flights" }, { text: "Renew gym pass" }],
    generated_at: "2026-12-04T07:00:00-05:00" },
  "2026-12-05": { for_date: "2026-12-05", edition: "evening", summary: "Tomorrow starts at nine. Keep the morning clear for the board follow-up.",
    meetings: [{ time: "09:00", label: "Team stand-up" }], day: [{ start: "09:00", end: "10:00", label: "Team stand-up" }, { start: "14:00", end: "15:00", label: "Supplier call" }],
    todos: [{ text: "Review supplier terms" }, { text: "Send the agenda" }, { text: "Pay the card" }], generated_at: "2026-12-04T20:00:00-05:00" }
};

const LONG_BRIEF = { for_date: "2026-12-04", edition: "morning",
  summary: "Busy day with a full evening ahead. The morning starts with a strategy call at 10, then a clear afternoon, and a concert at 7 tonight with dinner still to book. The bachelor weekend needs locking today, the December invoice still needs sending, and the locker parcel is waiting for pickup. Free from 11 to 7, a good window for the invoice and the locker run.",
  meetings: [{ time: "10:00 AM", label: "Strategy call" }, { time: "7:00 PM", label: "Concert" }],
  day: [{ start: "10:00", end: "11:00", label: "Strategy call" }, { start: "19:00", end: "23:30", label: "Concert" }],
  todos: [{ text: "Lock in the bachelor weekend" }, { text: "Send the December invoice" }, { text: "Confirm the concert ticket transfers" }, { text: "Pick up the locker parcel" }, { text: "Reply to the alumni volunteer email" }],
  generated_at: "2026-12-04T07:00:00-05:00" };

function briefReply(date) {
  if (state.brief === "none") return { status: 404, body: JSON.stringify({ error: "no brief" }) };
  const b = state.brief === "long" && date === LONG_BRIEF.for_date ? LONG_BRIEF : BRIEFS[date];
  if (!b) return { status: 404, body: JSON.stringify({ error: "no brief" }) };
  return { status: 200, body: JSON.stringify(b) };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/api/brief") {
    const date = url.searchParams.get("date") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { res.writeHead(400); res.end(); return; }
    const r = briefReply(date);
    res.writeHead(r.status, { "content-type": "application/json" });
    res.end(r.body);
    return;
  }
  const p = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port + "/tv-home/web/index.html";

const CREST = "https://a.espncdn.com/i/teamlogos/soccer/500/86.png";

function MARKETS(now) {
  const quote = (symbol, name, kind, currency, price, prev, delta, unit) => ({ symbol, name, kind, currency, price, prev, change: Math.round((price - prev) / prev * 10000) / 100, delta, unit, points: [], at: now });
  return { quotes: {
    "^GSPC": quote("^GSPC", "S&P 500", "index", "USD", 6010.5, 5986, 24.5, ""),
    "^TNX": quote("^TNX", "US 10-yr", "index", "", 4.12, 4.15, -0.03, "pt"),
    "COP=X": quote("COP=X", "USD/COP", "fx", "COP", 3960.5, 3952, 8.5, "")
  } };
}

function NEWS_ITEMS(now) {
  return [
    { title: "Climate talks run into a final night", at: now - 3600000, sum: "Negotiators are still split over who pays to move away from coal. Hosts want a deal by Saturday." },
    { title: "Central banks signal slower rate cuts", at: now - 7200000, sum: "Inflation is cooling more slowly than hoped, so the next cut may now wait until spring." }
  ];
}

function comp(homeName, awayName, homeId, awayId, st, homeScore, awayScore, channel) {
  const team = (id, name) => ({ id, displayName: name, shortDisplayName: name, logo: CREST });
  return {
    id: "c" + homeId + awayId,
    date: st.date,
    status: { displayClock: st.clock || "0'", type: { state: st.state, shortDetail: st.detail || "Scheduled", name: "x" } },
    broadcasts: [{ media: { shortName: channel } }],
    competitors: [
      { homeAway: "home", score: homeScore, winner: false, team: team(homeId, homeName) },
      { homeAway: "away", score: awayScore, winner: false, team: team(awayId, awayName) }
    ]
  };
}

function eventOf(id, iso, slug, leagueName, competition) {
  return { id, date: iso, league: { slug, name: leagueName }, competitions: [competition] };
}

function rmSchedule() {
  const live = state.espn === "live";
  const todayLive = { date: "2026-12-04T20:00Z", state: "in", clock: "62'", detail: "62'" };
  const tomorrow = { date: "2026-12-05T20:00Z", state: "pre", detail: "Sat, December 5th at 3:00 PM EST" };
  const events = [];
  if (live) events.push(eventOf("rm1", todayLive.date, "esp.1", "LaLiga", comp("Real Madrid", "Sevilla", "86", "243", todayLive, "2", "1", "ESPN")));
  events.push(eventOf("rm2", tomorrow.date, "esp.1", "LaLiga", comp("Real Madrid", "Sevilla", "86", "243", tomorrow, "0", "0", "ESPN")));
  return { events };
}

function boardsFor(dates, league) {
  const day = dates.slice(0, 4) + "-" + dates.slice(4, 6) + "-" + dates.slice(6, 8);
  const pool = {
    "uefa.champions": [eventOf("ucl1", day === "2026-12-04" ? "2026-12-04T20:45Z" : "2026-12-05T20:00Z", "uefa.champions", "UEFA Champions League", comp("Viking FK", "Club Brugge", "510", "2011", { date: "2026-12-04T20:45Z", state: "pre", detail: "Scheduled" }, "0", "0", "Paramount+"))],
    "esp.1": [], "esp.copa_del_rey": [], nba: [eventOf("nba1", "2026-12-04T23:30Z", "nba", "NBA", comp("Celtics", "Knicks", "2", "18", { date: "2026-12-04T23:30Z", state: "pre", detail: "Scheduled" }, "0", "0", "Prime Video"))]
  };
  return { events: day === "2026-12-04" ? pool[league] || [] : [] };
}

function espnRoute(route) {
  const url = route.request().url();
  if (url.indexOf("/teams/86/schedule") >= 0) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rmSchedule()) });
  const m = /\/sports\/(.+?)\/scoreboard/.exec(url);
  if (m) {
    const dates = new URL(url).searchParams.get("dates") || "20261204";
    const key = m[1].indexOf("basketball") >= 0 ? "nba" : m[1].replace("soccer/", "");
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(boardsFor(dates, key)) });
  }
  return route.fulfill({ status: 404, body: "" });
}

const browser = await chromium.launch();
const design = JSON.parse(fs.readFileSync(DESIGN_FILE, "utf8"));
const failures = [];
const results = [];

async function openHome({ name, when, guest, brief, espn, tv }) {
  state.brief = brief;
  state.espn = espn;
  const context = await browser.newContext(tv ? { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, timezoneId: TZ, locale: "en-US" } : { viewport: FRAME, timezoneId: TZ, locale: "en-US" });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push("pageerror: " + String(e)));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (/ERR_|Failed to load resource/.test(m.text())) return;
    page.errors.push("console: " + m.text());
  });
  await page.route("https://site.api.espn.com/**", espnRoute);
  await page.route("https://a.espncdn.com/**", (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: CREST_SVG }));
  await page.route(/^https:\/\/(?!site\.api\.espn\.com|a\.espncdn\.com).*/, (r) => r.abort());
  await page.clock.setFixedTime(new Date(when));
  await page.goto(BASE + "?mock=1&reset=1");
  const now = new Date(when).getTime();
  const webdata = { news: { bbc: { ok: true, at: now, v: NEWS_ITEMS(now) } }, stocks: { "^GSPC,^TNX,COP=X": { ok: true, at: now, v: MARKETS(now) } } };
  await page.evaluate((x) => {
    localStorage.clear();
    localStorage.setItem("tvdesigner.design", JSON.stringify(x.design));
    localStorage.setItem("tvhome.who", x.who);
    localStorage.setItem("mock:tvhome.webdata", JSON.stringify(x.webdata));
    localStorage.setItem("couchtv.wtip.used", "1");
  }, { design, who: guest ? "guest" : "person1", webdata });
  await page.goto(BASE + "?mock=1&design=local&weblive=1&wx=23,0&unit=f" + (guest ? "&guest=1" : ""));
  await page.waitForFunction(() => document.querySelector(".cw-k-brief") && window.CouchDesign);
  await page.waitForTimeout(1500);
  return { page, context };
}

async function frameProblems(page) {
  return page.evaluate((f) => {
    const out = [];
    document.querySelectorAll(".cw").forEach((n) => {
      const r = n.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(n).display === "none") return;
      if (r.left < -1 || r.top < -1 || r.right > f.width + 1 || r.bottom > f.height + 1) out.push(n.getAttribute("data-kind") + " " + Math.round(r.left) + "," + Math.round(r.top) + " " + Math.round(r.right) + "x" + Math.round(r.bottom));
    });
    return out;
  }, FRAME);
}

async function kindText(page, kind) {
  return page.evaluate((k) => {
    const n = document.querySelector(".cw-k-" + k);
    if (!n) return null;
    if (getComputedStyle(n).display === "none") return "";
    return n.textContent;
  }, kind);
}

async function sleepMenuCheck(page, label) {
  for (const key of ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowUp"]) { await page.keyboard.press(key); await page.waitForTimeout(150); }
  for (let n = 0; n < 6; n++) {
    if (await page.evaluate(() => !!document.querySelector('.cw-ifocus[data-name="Sleep timer"]'))) break;
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(150);
  }
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const sleepOpen = await page.evaluate(() => document.getElementById("sleep-menu").classList.contains("on"));
  const stockWhileOpen = await page.evaluate(() => [...document.querySelectorAll("#quick > *:not(#sleep-menu)")].filter((n) => n.getBoundingClientRect().width > 0 && getComputedStyle(n).visibility !== "hidden").map((n) => n.id || n.className));
  const sleepSpot = await page.evaluate(() => {
    const m = document.getElementById("sleep-menu").getBoundingClientRect(), p = document.querySelector('.cw-k-quick [data-arg="sleep"]').getBoundingClientRect();
    const hit = document.elementFromPoint((m.left + m.right) / 2, m.bottom - 8);
    return { below: m.top >= p.bottom - 1 && m.top <= p.bottom + 40, lined: Math.abs(m.right - p.right) <= 2, onTop: !!(hit && hit.closest("#sleep-menu")) };
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const afterSleep = await page.evaluate(() => ({
    menu: document.getElementById("sleep-menu").classList.contains("on"),
    stockShown: [...document.querySelectorAll("#quick *")].filter((n) => n.getBoundingClientRect().width > 0 && getComputedStyle(n).visibility !== "hidden").map((n) => n.id || n.className),
    design: (document.querySelector(".cw-ifocus") || {}).getAttribute ? document.querySelector(".cw-ifocus").getAttribute("data-name") : null
  }));
  check(label + " sleep menu opens under its pill and leaves nothing behind", () => {
    assert.ok(sleepOpen, "OK on Sleep did not open the sleep menu");
    assert.deepStrictEqual(stockWhileOpen, [], "stock quick buttons show behind the sleep menu: " + JSON.stringify(stockWhileOpen));
    assert.deepStrictEqual(sleepSpot, { below: true, lined: true, onTop: true }, "sleep menu is not under the Sleep pill, on top: " + JSON.stringify(sleepSpot));
    assert.deepStrictEqual(afterSleep, { menu: false, stockShown: [], design: "Sleep timer" }, JSON.stringify(afterSleep));
  });
}

async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: false });
  results.push(name);
}

function check(label, fn) {
  try { fn(); } catch (e) { failures.push(label + ": " + e.message); }
}

async function commonChecks(page, label) {
  const problems = await frameProblems(page);
  check(label + " frame", () => assert.deepStrictEqual(problems, [], "outside the 1920x1080 frame: " + problems.join("; ")));
  check(label + " errors", () => assert.deepStrictEqual(page.errors, [], "errors: " + page.errors.join(" | ")));
}

const carlos0715 = await openHome({ name: "carlos-0715", when: "2026-12-04T07:15:00-05:00", guest: false, brief: "morning", espn: "pre" });
await commonChecks(carlos0715.page, "carlos-0715");
const briefText = await kindText(carlos0715.page, "brief");
const dayText = await kindText(carlos0715.page, "dayplan");
const weatherText = await kindText(carlos0715.page, "weather");
const newsText = await kindText(carlos0715.page, "news");
const fixturesText = await kindText(carlos0715.page, "fixtures");
check("carlos-0715 brief", () => assert.ok(briefText && briefText.indexOf("Muse") >= 0 && briefText.indexOf("Five meetings today") >= 0, "brief missing Muse or summary"));
const dashRows = await carlos0715.page.evaluate(() => [...document.querySelectorAll(".cw-k-brief .cd-brief > div:last-child > div")].map((r) => r.firstElementChild && r.firstElementChild.textContent));
const bodyText = await carlos0715.page.evaluate(() => document.body.innerText);
check("carlos-0715 to-dos are dashes", () => {
  assert.strictEqual(dashRows.length, 5, "expected 5 to-do rows, got " + dashRows.length);
  dashRows.forEach((d) => assert.strictEqual(d, "–", "to-do marker is not a dash: " + d));
});
check("carlos-0715 dayplan end times", () => assert.ok(dayText && dayText.indexOf("8:30 to 9:15 AM") >= 0 && dayText.indexOf("11:00 AM to 12:00 PM") >= 0, "no start-end range in dayplan: " + dayText));
check("carlos-0715 dayplan shows all five", () => assert.ok(dayText && dayText.indexOf("Call with the regional office") >= 0 && dayText.indexOf("more, until") < 0, "dayplan cut events: " + dayText));
check("carlos-0715 free until", () => assert.ok(dayText && dayText.indexOf("Free until") >= 0, "no Free until line"));
check("carlos-0715 rain line", () => assert.ok(weatherText && (weatherText.indexOf("Rain after") >= 0 || weatherText.indexOf("No rain today") >= 0), "weather pill has no rain line: " + weatherText));
check("carlos-0715 news summaries", () => assert.ok(newsText && newsText.indexOf("Negotiators are still split") >= 0 && newsText.indexOf("Inflation is cooling") >= 0, "news shows no summary: " + newsText));
check("carlos-0715 fixtures", () => assert.ok(fixturesText && fixturesText.indexOf("Real Madrid") >= 0, "fixtures missing Real Madrid"));
check("carlos-0715 no sample chip", () => assert.ok(!/Sample data/.test(bodyText), "Sample data chip still shown"));
const bottomRow = await carlos0715.page.evaluate(() => {
  const tiles = [...document.querySelectorAll(".cw-k-keeprow .cw-kwtile")];
  const card = document.querySelector(".cw-k-fixtures .cd-fixtures");
  const keep = document.querySelector(".cw-k-keeprow .cw-row");
  if (!tiles.length || !card || !keep) return null;
  const t = tiles[0].getBoundingClientRect(), c = card.getBoundingClientRect(), k = keep.getBoundingClientRect();
  return { tileTop: t.top, keepBottom: k.bottom, cardTop: c.top, cardBottom: c.bottom };
});
check("carlos-0715 keep watching and coming up share edges", () => {
  assert.ok(bottomRow, "bottom row not found");
  assert.ok(Math.abs(bottomRow.tileTop - bottomRow.cardTop) <= 2, "tops differ: " + JSON.stringify(bottomRow));
  assert.ok(Math.abs(bottomRow.keepBottom - bottomRow.cardBottom) <= 4, "bottoms differ: " + JSON.stringify(bottomRow));
});
const allApps = await carlos0715.page.evaluate(() => [...document.querySelectorAll(".cw-k-dock .cw-more")].map((n) => n.textContent));
const gear = await carlos0715.page.evaluate(() => ({ inBar: document.querySelectorAll('.cw-k-quick [data-act="gear"]').length, chip: !!document.querySelector(".cw-gearchip") }));
check("carlos-0715 settings is a button in the top bar, no floating gear", () => assert.deepStrictEqual(gear, { inBar: 1, chip: false }, JSON.stringify(gear)));
const dockFit = await carlos0715.page.evaluate(() => {
  const host = document.querySelector(".cw-k-dock").getBoundingClientRect(), tiles = [...document.querySelectorAll(".cw-k-dock .cw-banner")].map((n) => n.getBoundingClientRect());
  const gaps = tiles.slice(1).map((t, i) => Math.round(t.left - tiles[i].right));
  return { left: Math.round(tiles[0].left - host.left), right: Math.round(host.right - tiles[tiles.length - 1].right), gaps: [...new Set(gaps)] };
});
check("carlos-0715 dock spans its row with 32px gaps", () => { assert.ok(dockFit.left <= 2 && dockFit.right <= 2, JSON.stringify(dockFit)); assert.deepStrictEqual(dockFit.gaps, [32], JSON.stringify(dockFit)); });
const clockRoom = await carlos0715.page.evaluate(() => {
  const c = document.querySelector(".cw-k-glassclock").getBoundingClientRect(), m = document.querySelector(".cw-k-stocks"), mr = m.getBoundingClientRect();
  const inner = document.querySelector(".cw-k-glassclock");
  return { ringClear: mr.left - (c.right + 12), fits: inner.scrollWidth <= inner.clientWidth + 1 };
});
check("carlos-0715 clock ring stays clear of the markets", () => { assert.ok(clockRoom.ringClear >= 16, JSON.stringify(clockRoom)); assert.ok(clockRoom.fits, "clock digits overflow: " + JSON.stringify(clockRoom)); });
check("carlos-0715 dock has All apps", () => assert.deepStrictEqual(allApps, ["All apps"], "no All apps tile in the dock: " + JSON.stringify(allApps)));
const grown = [];
for (const key of ["ArrowUp", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowLeft", "ArrowDown", "ArrowDown", "ArrowRight", "ArrowRight"]) {
  await carlos0715.page.keyboard.press(key);
  await carlos0715.page.waitForTimeout(250);
  grown.push(...await carlos0715.page.evaluate(() => [...document.querySelectorAll(".cw-focus, .cw-ifocus")].map((n) => {
    const r = n.getBoundingClientRect();
    return { name: n.getAttribute("data-kind") || n.getAttribute("data-name") || n.className, transform: getComputedStyle(n).transform, w: Math.round(r.width), ow: n.offsetWidth };
  }).filter((x) => x.transform !== "none" || Math.abs(x.w - x.ow) > 1)));
}
check("carlos-0715 focus never grows a widget", () => assert.deepStrictEqual(grown, [], "focused things scaled: " + JSON.stringify(grown.slice(0, 4))));
await sleepMenuCheck(carlos0715.page, "carlos-0715");
await carlos0715.page.keyboard.press("ArrowDown");
await carlos0715.page.keyboard.press("ArrowDown");
await carlos0715.page.keyboard.press("ArrowDown");
await shot(carlos0715.page, "carlos-0715");
await carlos0715.context.close();

const longBrief = await openHome({ name: "carlos-long-brief", when: "2026-12-04T07:15:00-05:00", guest: false, brief: "long", espn: "pre" });
await commonChecks(longBrief.page, "carlos-long-brief");
const longFit = await longBrief.page.evaluate(() => {
  const host = document.querySelector(".cw-k-brief");
  const node = host && host.querySelector(".cd-brief");
  const summary = node && node.children[1];
  if (!summary) return null;
  const nr = node.getBoundingClientRect(), last = node.lastElementChild.getBoundingClientRect();
  return { text: summary.textContent, clipped: summary.scrollHeight > summary.clientHeight + 1, clamp: summary.style.webkitLineClamp || "", inside: last.bottom <= nr.bottom + 1, bottom: nr.bottom, font: parseFloat(getComputedStyle(summary).fontSize), body: node.textContent };
});
check("carlos-long-brief whole summary shown", () => {
  assert.ok(longFit, "brief not found");
  assert.ok(longFit.text.endsWith("the invoice and the locker run."), "summary text cut: " + longFit.text);
  assert.ok(!longFit.clipped && !longFit.clamp, "summary clipped on screen");
  assert.ok(longFit.inside, "brief content runs past its card");
  assert.ok(longFit.bottom <= 718 + 1, "brief card runs into the bottom row: " + longFit.bottom);
  assert.ok(longFit.font >= 22, "summary type smaller than 22px: " + longFit.font);
});
await shot(longBrief.page, "carlos-long-brief");
await longBrief.context.close();

const tvScale = await openHome({ name: "carlos-tv-scale", when: "2026-12-04T07:15:00-05:00", guest: false, brief: "long", espn: "pre", tv: true });
const tvFit = await tvScale.page.evaluate(() => [["brief", "brief"], ["dayplan", "day"]].map(([k, c]) => {
  const host = document.querySelector(".cw-k-" + k);
  const node = host && host.querySelector(".cd-" + c);
  if (!node || !node.lastElementChild) return { k, missing: true };
  let last = node.lastElementChild;
  while (last && last.lastElementChild) last = last.lastElementChild;
  const nr = host.getBoundingClientRect(), lr = last.getBoundingClientRect();
  return { k, last: last.textContent, lastBottom: Math.round(lr.bottom), cardBottom: Math.round(nr.bottom) };
}));
check("carlos-tv-scale cards hold their content on a 2x TV screen", () => tvFit.forEach((x) => assert.ok(!x.missing && x.lastBottom <= x.cardBottom, x.k + " content runs past its card: " + JSON.stringify(x))));
await sleepMenuCheck(tvScale.page, "carlos-tv-scale");
await tvScale.page.screenshot({ path: path.join(SHOTS, "carlos-tv-scale.png") });
results.push("carlos-tv-scale");
await tvScale.context.close();

const guest0715 = await openHome({ name: "guest-0715", when: "2026-12-04T07:15:00-05:00", guest: true, brief: "morning", espn: "pre" });
await commonChecks(guest0715.page, "guest-0715");
const gBrief = await kindText(guest0715.page, "brief");
const gDay = await kindText(guest0715.page, "dayplan");
const gKeep = await kindText(guest0715.page, "keeprow");
const gWelcome = await kindText(guest0715.page, "welcome");
check("guest-0715 no brief", () => assert.strictEqual(gBrief, "", "brief is visible for the guest"));
check("guest-0715 no dayplan", () => assert.strictEqual(gDay, "", "dayplan is visible for the guest"));
check("guest-0715 no keep watching", () => assert.strictEqual(gKeep, "", "keep watching is visible for the guest"));
check("guest-0715 greeting", () => assert.ok(gWelcome && gWelcome.indexOf("Good morning") >= 0, "guest greeting missing"));
await shot(guest0715.page, "guest-0715");
await guest0715.context.close();

const evening = await openHome({ name: "carlos-evening", when: "2026-12-04T20:00:00-05:00", guest: false, brief: "morning", espn: "pre" });
await commonChecks(evening.page, "carlos-evening");
const eDay = await kindText(evening.page, "dayplan");
const eBrief = await kindText(evening.page, "brief");
check("carlos-evening done for today", () => assert.ok(eDay && eDay.indexOf("Done for today") >= 0, "no Done for today"));
check("carlos-evening tomorrow agenda", () => assert.ok(eDay && eDay.indexOf("Tomorrow") >= 0 && eDay.indexOf("Team stand-up") >= 0, "tomorrow agenda missing"));
check("carlos-evening brief tomorrow", () => assert.ok(eBrief && eBrief.indexOf("Tomorrow starts at nine") >= 0, "tomorrow brief missing"));
await shot(evening.page, "carlos-evening");
await evening.context.close();

const nobrief = await openHome({ name: "carlos-nobrief", when: "2026-12-04T07:15:00-05:00", guest: false, brief: "none", espn: "pre" });
await commonChecks(nobrief.page, "carlos-nobrief");
const nBrief = await kindText(nobrief.page, "brief");
check("carlos-nobrief stale guard", () => assert.ok(nBrief && nBrief.indexOf("No brief yet today") >= 0, "no 'No brief yet today'"));
check("carlos-nobrief never yesterday", () => assert.ok(nBrief && nBrief.indexOf("Five meetings today") < 0, "stale summary shown"));
await shot(nobrief.page, "carlos-nobrief");
await nobrief.context.close();

const live = await openHome({ name: "carlos-live-match", when: "2026-12-04T07:15:00-05:00", guest: false, brief: "morning", espn: "live" });
await commonChecks(live.page, "carlos-live-match");
const lText = await kindText(live.page, "fixtures");
check("carlos-live-match score and minute", () => assert.ok(lText && lText.indexOf("62'") >= 0 && lText.indexOf("Live") >= 0, "live minute or Live label missing: " + lText));
await shot(live.page, "carlos-live-match");
await live.context.close();

await browser.close();
server.close();

if (failures.length) {
  console.log("FAILED " + failures.length + " check(s):");
  failures.forEach((f) => console.log("  - " + f));
  process.exit(1);
}
console.log("Couch TV home browser test passed: " + results.length + " screenshots in " + SHOTS);
results.forEach((n) => console.log("  " + path.join(SHOTS, n + ".png")));
