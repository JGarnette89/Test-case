/* =====================================================================
   SEED RACES (Jay, 20 December 2026, picking "Seed races" from the plan "Seed races, shared seeds and multiplayer": "race against the same seed as your ghost, offering the exact same road
   and traffic but also continue to just see your ghost ahead of you passing through traffic as it exists now. This could also exist between real players sharing seeds.")

   A ROAD is everything a run draws before the player touches the wheel: its seed (the road itself, sections.js layoutOf; the traffic, every car's draw keyed by the seed) and its conditions
   (the time of day, the season, the first weather, and whether the weather changes during the run, conditions.js skyPlan). The real clock is not in it: a road driven tomorrow, or on a friend's
   phone in another time zone, is the same road. The sim is stepped at a fixed DT and draws nothing at random but from the seed, so the same road driven the same way is the same run
   [M, tools/verify-seedrace.mjs section 4]. Driven differently, the traffic does not stay put: it is placed around the player's car and answers it, so it drifts from the ghost's within
   about 20 s [M, the plan's probe, 20 December: after a 1 s lift at 5 s, 16 of 30 cars in the same place at 15 s, none at 30 s]. Both runs still met the same cars in the same order.

   A road travels as a CODE, short enough to read out: seven letters for the seed, a dash, two for the conditions (Crockford's base 32: no I, L, O or U, and the look-alikes read as their digits).
   A link is the live page with ?road=CODE, and the game reads one; but SHARE THIS ROAD copies the code alone for now (Jay, 20 December: "only copy the seed, leave out the high score and link to the game"). THE DAILY ROAD is one code a day, the same for everyone, from the date alone.
   Each car keeps its best ghost on each road it has raced (ROAD_GHOSTS of them, the newest kept), beside the ghost of its best run (runghost.js), which every other run still races.

   Pure: no React, no storage, no three. Game.jsx reads the link, keeps the ghosts through src/storage.js and shares.
   ===================================================================== */
import { TIMES_OF_DAY, SEASONS, WEATHERS, weatherDraw, seasonOf } from "./conditions.js";
import { unitOf } from "./daynight.js";

/* Crockford's base 32. */
const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SEED_CHARS = 7;   // 35 bits, room for every seed the game draws (Game.jsx: 31 bits)
export const MAX_SEED = 2 ** 31 - 1;

/* THE LIVE PAGE a shared link opens [Jay's GitHub Pages site]: the page the game is on when it is on that site, and this one from anywhere else (the Android app, a test build, a phone on the LAN). */
export const LIVE_URL = "https://jgarnette89.github.io/Test-case/play.html";
export const ROAD_PARAM = "road";

/* How many road ghosts are kept, all cars together, before the oldest is dropped [invented: about 20 KB each at most, well inside a phone's local storage]. */
export const ROAD_GHOSTS = 24;
export const ROAD_GHOSTS_KEY = "yourturn.endless.roadghosts";
export const roadGhostKeyOf = (car, code) => `yourturn.endless.roadghost.${car}.${code}`;

const enc = (n, len) => { let s = ""; for (let i = 0; i < len; i++) { s = ABC[n % 32] + s; n = Math.floor(n / 32); } return s; };
const dec = (s) => { let n = 0; for (const ch of s) { const v = ABC.indexOf(ch); if (v < 0) return NaN; n = n * 32 + v; } return n; };
/* What a person types: any case, spaces and dashes anywhere, and the letters people mistake for digits read as those digits. */
const tidy = (s) => String(s ?? "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");

/* A ROAD from its parts, with its code. `sky`: the weather changes during the run. Null for anything out of range. */
export function roadOf({ seed, time, season, weather, sky = false }) {
  const s = Number(seed), t = TIMES_OF_DAY.indexOf(time), se = SEASONS.indexOf(season), w = WEATHERS.indexOf(weather);
  if (!Number.isInteger(s) || s < 0 || s > MAX_SEED || t < 0 || se < 0 || w < 0) return null;
  const code = `${enc(s, SEED_CHARS)}-${ABC[t * SEASONS.length + se]}${ABC[w * 2 + (sky ? 1 : 0)]}`;
  return Object.freeze({ seed: s, time, season, weather, sky: !!sky, code });
}

/* A road back from its code, or null for anything that is not one. */
export function roadFromCode(text) {
  const c = tidy(text);
  if (c.length !== SEED_CHARS + 2) return null;
  const seed = dec(c.slice(0, SEED_CHARS)), a = ABC.indexOf(c[SEED_CHARS]), b = ABC.indexOf(c[SEED_CHARS + 1]);
  if (!Number.isInteger(seed) || seed > MAX_SEED || a < 0 || b < 0) return null;
  const time = TIMES_OF_DAY[Math.floor(a / SEASONS.length)], season = SEASONS[a % SEASONS.length], weather = WEATHERS[b >> 1];
  if (!time || !weather) return null;
  return roadOf({ seed, time, season, weather, sky: (b & 1) === 1 });
}

/* The road a run was built on: its seed, its conditions as the run started (conditions.js conditionsFor) and whether its weather changes (newEndless `sky`). */
export const roadOfRun = (seed, cond, sky) => (cond ? roadOf({ seed, time: cond.time, season: cond.season, weather: sky?.spells?.[0]?.w ?? cond.weather, sky: !!sky }) : null);

/* The run's conditions from a road: what conditions.js conditionsFor would have given, but the road's own. */
export const condOfRoad = (r) => ({ time: r.time, season: r.season, weather: r.weather });

/* THE DAILY ROAD of a local date: its seed from the date alone, and its conditions from that seed and the date's season (the northern one for everyone, so the whole world drives one road),
   its weather changing during the run. The same for every phone on that date; another the next day. */
export function dailyRoad(date = new Date()) {
  const ymd = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const seed = Math.floor(unitOf(ymd ^ 0x2545f491) * MAX_SEED);
  const season = seasonOf(date.getMonth(), false);
  const time = TIMES_OF_DAY[Math.min(TIMES_OF_DAY.length - 1, Math.floor(unitOf((seed ^ 0x68e31da4) >>> 0) * TIMES_OF_DAY.length))];
  return roadOf({ seed, time, season, weather: weatherDraw(seed, season), sky: true });
}
/* Whether a road is the daily road of `date`. */
export const isDaily = (r, date = new Date()) => !!r && r.code === dailyRoad(date).code;

/* A road from a page's address (?road=CODE), or null. */
export function roadFromSearch(search) {
  try { return roadFromCode(new URLSearchParams(search ?? "").get(ROAD_PARAM)); } catch { return null; }
}
/* The link to a road: this page where it is the live site, the live page anywhere else. */
export function shareUrl(r, loc = typeof location !== "undefined" ? location : null) {
  const base = loc && /^https:$/.test(loc.protocol) && /\.github\.io$/.test(loc.hostname) ? `${loc.origin}${loc.pathname}` : LIVE_URL;
  return `${base}?${ROAD_PARAM}=${encodeURIComponent(r.code)}`;
}
/* What a share says: the distance and the score to beat, and the code for anyone who types it in. */
export const shareText = (r, km, score) => `I drove ${km.toFixed(1)} km and scored ${score.toLocaleString("en-US")} on road ${r.code}. Can you beat it?`;

/* THE ROAD GHOSTS' INDEX: the keys of the kept ghosts, oldest first. Keeping `key` puts it last; past ROAD_GHOSTS the oldest go. Returns the new index and the keys to remove. */
export function keepRoadGhost(index, key, max = ROAD_GHOSTS) {
  const list = (Array.isArray(index) ? index : []).filter((k) => typeof k === "string" && k !== key);
  list.push(key);
  const drop = list.length > max ? list.splice(0, list.length - max) : [];
  return { index: list, drop };
}

/* A short line for the screens: "Daily road", or the code, with its time and weather. */
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const roadWords = (r) => `${cap(r.time)}, ${r.season}, ${r.weather}${r.sky ? " to start, changing" : ""}`;
