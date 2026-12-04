const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const SRC = fs.readFileSync(path.join(__dirname, "..", "tv-home", "web", "own", "fixtures.js"), "utf8");
const sandbox = { window: {}, Date, Math, JSON, Object, Array, String, Number, RegExp, isNaN };
sandbox.window.window = sandbox.window;
vm.runInNewContext(SRC, sandbox);
const F = sandbox.window.CouchFixtures;

const NOW = Date.UTC(2026, 11, 4, 12, 0);
const at = (days) => new Date(NOW + days * 86400000).toISOString().replace(/:\d\d\.\d{3}Z$/, "Z");

function team(id, name) { return { id: String(id), displayName: name, shortDisplayName: name, logo: "https://a.espncdn.com/i/teamlogos/soccer/500/" + id + ".png" }; }
function soccer(id, days, home, away, league, extra) {
  const ev = { id: String(id), date: at(days), league: league ? { slug: league[0], name: league[1] } : undefined,
    competitions: [{ id: String(id), date: at(days), status: { displayClock: "0'", type: { state: "pre" } },
      broadcasts: [{ media: { shortName: "ESPN Deportes" } }],
      competitors: [{ homeAway: "home", score: "0", team: team(home[0], home[1]) }, { homeAway: "away", score: "0", team: team(away[0], away[1]) }] }] };
  return Object.assign(ev, extra || {});
}

const LALIGA = ["esp.1", "Spanish LALIGA"];
const RM = [86, "Real Madrid"];
const feeds = {
  rm: { events: [
    soccer(9001, 2, [93, "Athletic Club"], RM, LALIGA),
    soccer(9002, 5, RM, [359, "Arsenal"], ["uefa.champions", "UEFA Champions League"])
  ] },
  ucl: { events: [
    soccer(7001, 4, [83, "Barcelona"], [382, "Manchester City"], null, { season: { slug: "league-phase" } }),
    soccer(7002, 1, [510, "Viking FK"], [2011, "Club Brugge"], null, { season: { slug: "league-phase" } }),
    soccer(9002, 5, [359, "Arsenal"], RM, null, { season: { slug: "league-phase" } })
  ] },
  "esp.1": { events: [soccer(5001, 1, [97, "Osasuna"], [243, "Sevilla"], LALIGA)] },
  f1: { events: [{ id: "600", name: "Abu Dhabi Grand Prix", circuit: { fullName: "Yas Marina Circuit", address: { country: "United Arab Emirates" } },
    competitions: [
      { id: "1", date: at(1), type: { abbreviation: "FP1" }, status: { type: { state: "pre" } }, broadcasts: [{ names: ["Apple TV"] }] },
      { id: "3", date: at(3), type: { abbreviation: "Race" }, status: { type: { state: "pre" } }, broadcasts: [{ names: ["Apple TV"] }] }
    ] }] },
  atp: { events: [] }, wta: { events: [] }, copa: { events: [] }
};
feeds.rm.events.push(soccer(5001, 1, [97, "Osasuna"], [243, "Sevilla"], LALIGA));

const pick = (f) => JSON.parse(JSON.stringify(F.pick(f, NOW)));
const cards = pick(feeds);
const keys = cards.map((c) => c.key);
const names = cards.map((c) => c.kind === "event" ? c.title : c.home.name + " v " + c.away.name);

let passed = 0;
function ok(label, fn) { fn(); passed++; console.log("  ok " + label); }

ok("order is Real Madrid, the big Champions League tie, then the F1 race", () =>
  assert.deepStrictEqual(keys, ["rm-9001", "ucl-7001", "f1-600"], "got " + names.join(" | ")));
ok("Real Madrid's own next match leads", () => assert.strictEqual(names[0], "Athletic Club v Real Madrid"));
ok("the small Champions League tie is left out", () => assert.ok(!names.some((n) => /Viking|Brugge/.test(n)), names.join(" | ")));
ok("the plain LaLiga game is left out", () => assert.ok(!names.some((n) => /Osasuna|Sevilla/.test(n)), names.join(" | ")));
ok("Real Madrid's own Champions League match is not repeated", () => assert.ok(!keys.includes("ucl-9002"), keys.join(",")));
ok("F1 shows the race only, with circuit and country", () => {
  const f1 = cards.filter((c) => c.tier === 2);
  assert.strictEqual(f1.length, 1);
  assert.strictEqual(f1[0].league, "Formula 1 · Yas Marina, United Arab Emirates");
});

const crowded = JSON.parse(JSON.stringify(feeds));
crowded.ucl.events.push(soccer(7003, 2, [364, "Liverpool"], [160, "Paris Saint-Germain"], null, { season: { slug: "league-phase" } }));
crowded.ucl.events.push(soccer(7004, 3, [132, "Bayern Munich"], [111, "Juventus"], null, { season: { slug: "league-phase" } }));
const many = pick(crowded);
ok("at most two Champions League ties, the soonest first", () =>
  assert.deepStrictEqual(many.filter((c) => c.tier === 1).map((c) => c.key), ["ucl-7003", "ucl-7004"]));

const late = JSON.parse(JSON.stringify(feeds));
late.f1.events[0].competitions[1].date = at(9);
ok("an F1 race more than 7 days out is left out", () => assert.ok(!pick(late).some((c) => c.tier === 2)));

console.log("Coming up order tests passed: " + passed);
