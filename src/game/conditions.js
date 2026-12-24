/* =====================================================================
   THE ROAD'S CONDITIONS FROM THE REAL DATE AND CLOCK (Jay, 17 December 2026: "First 4 yes, especially number 1", the plan of the same day, approved: "the road follows the real date and time, so
   December runs bring snow and early dark"). ENDLESS ONLY: the Learn to drive rounds and the highway drive keep daynight.js timeOf, the seed's own draw.

   Each Endless run reads, once, as it is built:
     THE TIME OF DAY from the phone's clock: night, dusk or day, dusk being DUSK_MIN minutes either side of sunrise and of sunset;
     THE SEASON from the phone's date, flipped where the phone's time zone is in the Southern Hemisphere;
     THE WEATHER drawn from the run's own seed with the season's odds (ODDS), so one seed on one day always gives the same weather.
   No location and no network: the sun's times are worked out from the date at a latitude that stands for the time zone's region (latitudeOf), and the
   clock's own offset says whether summer time is on. A player can lock any of the three (the Conditions button on the car choice, Game.jsx).

   PURE: no React, no three, no storage. Every number Jay may want to change is in this file, and each is marked.
   ===================================================================== */
import { unitOf } from "./daynight.js";
import { rng } from "../core/rng.js";

export const TIMES_OF_DAY = ["day", "dusk", "night"];
export const SEASONS = ["winter", "spring", "summer", "fall"];
/* `heavy`: heavy rain (Jay, 23 December: "we should have rain and heavy rain as well from time to time ... In heavy rain we could even have some quickly fading tire tracks, similar to snow that improve grip slightly"). New ones go at the
   end: a road's code holds a weather's place in this list (seedrace.js). */
export const WEATHERS = ["clear", "rain", "snow", "fog", "heavy"];
export const WEATHER_NAMES = Object.freeze({ heavy: "heavy rain" });   // what a player reads, where it is not the word itself
export const isWet = (w) => w === "rain" || w === "heavy";

/* WHAT EACH WEATHER DOES [invented, for Jay: the plan's numbers, 17 December].
     grip, brake: the player's car's cornering grip and braking, as shares of its own (cars.js carIn);
     haze: the low camera's haze length, as a share of lowcam.js HAZE_LEN (the haze still starts where the car, braking as the weather lets it, can stop: lowcam.js hazeFor);
     pace: the traffic's wanted speed, as a share of its own; gap: the time gap the traffic keeps, as a multiple of its own (sim/traffic.js inWeather);
     trail: s, how far the way your car goes trails the way it points, everywhere but on the packed snow of a side road, which has its own (endless.js wetSteer): rain a little, the slush of a highway in snow a little more, heavy rain twice as much;
     water: how much of it stands on the road, 0 to 1, for the tires to plane on and the cars in front to clear (endless.js clearedBy);
     summer, all, winter: what each set of tires (tires.js) makes of the car's grip and braking there, as a multiple of the two numbers above. Jay, 23 December: "For summer I want more like +25% to dry grip and -30% on very poor roads. All season should
     benefit slightly from bad weather and provide no benefit to good weather." So [Jay] summers 1.25 dry and 0.7 in snow, all-seasons 1 dry; [invented, for Jay] summers' rain and heavy rain, in between, the all-seasons' slight gain, and the winters.
     REVISED the same day: the all-seasons had no numbers (they were the car as it was in every weather) and the summers had 1.15 dry, 1.12 in both rains and 0.85 in snow. */
export const WEATHER = Object.freeze({
  clear: Object.freeze({ grip: 1, brake: 1, haze: 1, pace: 1, gap: 1, trail: 0, water: 0, summer: 1.25, all: 1, winter: 0.88 }),
  rain: Object.freeze({ grip: 0.85, brake: 0.8, haze: 0.8, pace: 0.85, gap: 1.3, trail: 0.15, water: 0, summer: 1.12, all: 1.05, winter: 0.92 }),
  snow: Object.freeze({ grip: 0.6, brake: 0.6, haze: 0.6, pace: 0.85, gap: 1.5, trail: 0.2, water: 0, summer: 0.7, all: 1.05, winter: 1.45 }),
  fog: Object.freeze({ grip: 1, brake: 1, haze: 0.33, pace: 1, gap: 1, trail: 0, water: 0, summer: 1.25, all: 1, winter: 0.88 }),
  heavy: Object.freeze({ grip: 0.72, brake: 0.66, haze: 0.55, pace: 0.8, gap: 1.5, trail: 0.3, water: 1, summer: 0.95, all: 1.05, winter: 0.92 }),
});
/* A weather's name gives its row; a row itself (mixWeather, below: a change of weather part way through) is given back as it is. */
export const weatherOf = (w) => (w && typeof w === "object" ? w : WEATHER[w] ?? WEATHER.clear);

/* THE ODDS OF EACH WEATHER IN EACH SEASON, the rest clear [invented, for Jay: the plan's, 17 December]. */
export const ODDS = Object.freeze({
  winter: Object.freeze({ snow: 0.4, fog: 0.1, rain: 0.07, heavy: 0.03 }),   // a little rain in winter too (23 December)
  spring: Object.freeze({ rain: 0.25, fog: 0.15, heavy: 0.1 }),
  summer: Object.freeze({ rain: 0.12, heavy: 0.08 }),
  fall: Object.freeze({ rain: 0.2, fog: 0.2, heavy: 0.1 }),
});

/* DUSK: this many minutes either side of sunrise and of sunset [invented, for Jay: the plan's 40]. The game has no dawn look, so the morning's twilight is drawn as dusk. */
export const DUSK_MIN = 40;

/* THE HEMISPHERE from the time zone's name (Intl), without asking where the phone is. A zone not listed is read as northern. */
const SOUTH = [/^Australia\//, /^Antarctica\//, /^America\/Argentina\//, /^America\/(Buenos_Aires|Santiago|Sao_Paulo|Montevideo|Asuncion|La_Paz|Lima|Punta_Arenas|Campo_Grande|Cuiaba|Porto_Velho)$/,
  /^Africa\/(Johannesburg|Maputo|Harare|Windhoek|Lusaka|Gaborone|Maseru|Mbabane|Blantyre|Lubumbashi|Luanda)$/, /^Indian\/(Mauritius|Reunion|Antananarivo|Mayotte|Comoro)$/,
  /^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Rarotonga|Tahiti|Port_Moresby|Pago_Pago|Easter|Galapagos)$/, /^Atlantic\/(Stanley|South_Georgia|St_Helena)$/, /^(NZ|Brazil\/|Chile\/)/];
export const isSouth = (tz) => typeof tz === "string" && SOUTH.some((re) => re.test(tz));

/* THE LATITUDE the sun's times are worked out at, degrees: one number for the zone's region [invented, for Jay]. 43 is Windsor and Toronto's (Windsor 42.3, Toronto 43.7); Europe's towns sit further north;
   the southern zones' big towns (Sydney, Buenos Aires, Auckland, Cape Town) about 35 south. The tropics get a mid-latitude's day; there the sun's times are off by up to an hour. */
export const LAT_NORTH = 43, LAT_EUROPE = 50, LAT_SOUTH = -35;
export const latitudeOf = (tz) => (isSouth(tz) ? LAT_SOUTH : typeof tz === "string" && tz.startsWith("Europe/") ? LAT_EUROPE : LAT_NORTH);

/* THE SEASON of a month (0 January .. 11 December): meteorological seasons, December to February winter in the north, flipped six months in the south. */
export function seasonOf(month, south = false) {
  const m = (month + (south ? 6 : 0)) % 12;
  return m === 11 || m <= 1 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "fall";
}

/* THE DAY OF THE YEAR, 1 on 1 January, of a local date. */
const dayOfYear = (y, m, d) => Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 86400000);

/* SUNRISE AND SUNSET, in minutes after local midnight on the phone's clock [D: the standard approximation: the sun's declination from the day of the year, the hour angle at which its centre is
   0.833 degrees below the horizon (refraction and its radius)]. `noon` is the sun's noon on the clock: without the phone's longitude it is SOLAR_NOON, and an hour later while summer time is on.
   Near the poles the sun may not set or rise: the day is then all light (rise 0, set 1440) or all dark (rise = set = noon). */
export const SOLAR_NOON = 12.5 * 60;   // minutes: most towns lie west of their time zone's meridian, which puts the sun's noon about half an hour after 12 [invented, for Jay: Windsor's is about 12:35 standard time]
export function sunTimes(doy, lat, noon = SOLAR_NOON) {
  const rad = Math.PI / 180, dec = -23.44 * rad * Math.cos((2 * Math.PI * (doy + 10)) / 365);
  const c = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
  if (c <= -1) return { rise: 0, set: 1440 };
  if (c >= 1) return { rise: noon, set: noon };
  const half = (Math.acos(c) / rad / 15) * 60;   // minutes from the sun's noon to its setting
  return { rise: noon - half, set: noon + half };
}

/* THE TIME OF DAY at `min` minutes after local midnight, given the sun's times. */
export function timeAt(min, { rise, set }, dusk = DUSK_MIN) {
  if (rise === set) return "night";
  if (Math.abs(min - rise) <= dusk || Math.abs(min - set) <= dusk) return "dusk";
  return min > rise && min < set ? "day" : "night";
}

/* THE WEATHER of a seed in a season: a draw of its own, apart from daynight.js timeOf's (the seed is hashed again with a constant), cut by ODDS in WEATHERS's order. */
export function weatherDraw(seed, season) {
  const u = unitOf((Number(seed) | 0) ^ 0x5bd1e995), odds = ODDS[season] ?? {};
  let acc = 0;
  for (const w of WEATHERS) { if (w === "clear") continue; acc += odds[w] ?? 0; if (u < acc) return w; }
  return "clear";
}

/* Whether summer time is on at `date`: its offset from UTC is more than the year's least (getTimezoneOffset counts minutes WEST of UTC, so a larger number is the standard one). */
export function summerTimeOn(date) {
  const y = date.getFullYear(), jan = new Date(y, 0, 1).getTimezoneOffset(), jul = new Date(y, 6, 1).getTimezoneOffset();
  return date.getTimezoneOffset() < Math.max(jan, jul);
}

/* THE PHONE'S TIME ZONE's name, or null where the browser will not say. */
export function zoneName() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null; } catch { return null; }
}

/* WHAT THE CLOCK AND THE DATE SAY NOW, with no seed: the time of day and the season (the car choice shows them; the weather is each run's own). */
export function realNow(date = new Date(), tz = zoneName()) {
  const south = isSouth(tz), doy = dayOfYear(date.getFullYear(), date.getMonth(), date.getDate());
  const sun = sunTimes(doy, latitudeOf(tz), SOLAR_NOON + (summerTimeOn(date) ? 60 : 0));
  return { time: timeAt(date.getHours() * 60 + date.getMinutes(), sun), season: seasonOf(date.getMonth(), south), sun };
}

/* THE PLAYER'S LOCK (stored by Game.jsx through src/storage.js): each of time, season and weather is "real" or one of its values. */
export const REAL = "real";
export const LOCK0 = Object.freeze({ time: REAL, season: REAL, weather: REAL });
export const cleanLock = (v) => ({
  time: TIMES_OF_DAY.includes(v?.time) ? v.time : REAL,
  season: SEASONS.includes(v?.season) ? v.season : REAL,
  weather: WEATHERS.includes(v?.weather) ? v.weather : REAL,
});
export const isReal = (lock) => lock.time === REAL && lock.season === REAL && lock.weather === REAL;

/* THE RUN'S CONDITIONS: { time, season, weather }, from the lock, the clock and the run's seed. A locked season sets the weather's odds as the real one would. */
export function conditionsFor(seed, lock = LOCK0, date = new Date(), tz = zoneName()) {
  const L = cleanLock(lock), now = realNow(date, tz);
  const season = L.season === REAL ? now.season : L.season;
  return { time: L.time === REAL ? now.time : L.time, season, weather: L.weather === REAL ? weatherDraw(seed, season) : L.weather };
}

/* THE KEY the looks are cached by (nightraster/palette.js timeLook, three/stage.js): "time|season|weather". */
export const lookKey = (c) => `${c.time}|${c.season}|${c.weather}`;

/* =====================================================================
   WEATHER THAT CHANGES DURING A RUN (Jay, 20 December 2026: "Dynamic weather within a run would be ideal too"). Where the weather is the real one (not locked on the car choice), a run's weather is a
   string of SPELLS: the first is the run's own draw (weatherDraw, as before), and each spell lasts SKY.spell s of the run before the next comes in, drawn from the season's odds (ODDS) among the
   weathers other than the one it follows, so every spell is a change. A new spell takes SKY.blend s to come in: through it everything the weather sets moves from the old to the new together
   (mixWeather: the grip and braking of your car, the traffic's speed and gaps, the haze), and the picture's sky, wet road, rain and snow fade across. Locked weather never changes.
   The same seed in the same season always gives the same spells. Every number in SKY [invented, for Jay].
   ===================================================================== */
export const SKY = Object.freeze({ spell: [45, 110], blend: 12, upTo: 1800 });   // s: a spell's length, the change's, and how far into a run spells are drawn (30 minutes)

/* The next weather after `w` in a season: the season's odds among the others, clear taking what the odds leave. */
export function nextWeather(u, season, w) {
  const odds = ODDS[season] ?? {}, rest = 1 - Object.values(odds).reduce((a, b) => a + b, 0);
  const opts = WEATHERS.filter((x) => x !== w).map((x) => [x, x === "clear" ? rest : odds[x] ?? 0]).filter(([, p]) => p > 0);
  if (!opts.length) return w;
  const total = opts.reduce((a, [, p]) => a + p, 0);
  let acc = 0;
  for (const [x, p] of opts) { acc += p / total; if (u < acc) return x; }
  return opts[opts.length - 1][0];
}

/* THE RUN'S SPELLS from its seed, its season and its first weather: { spells: [{ at (s into the run), w }], blend }. */
export function skyPlan(seed, season, first) {
  const r = rng(((Number(seed) | 0) ^ 0x3c6ef372) >>> 0), spells = [{ at: 0, w: first }];
  let t = 0, w = first;
  while (t < SKY.upTo) {
    t += SKY.spell[0] + r() * (SKY.spell[1] - SKY.spell[0]);
    const next = nextWeather(r(), season, w);
    if (next === w) break;
    spells.push({ at: Math.round(t), w: next });
    w = next;
  }
  return Object.freeze({ spells: Object.freeze(spells), blend: SKY.blend });
}

/* THE WEATHER `rt` s into the run: { from, to, f } where f runs 0 to 1 through a change and is 1 between them (from = to then); `now` is whichever of the two is the more, for whatever has to pick one. */
export function skyAt(sky, rt) {
  const S = sky.spells;
  let i = 0;
  while (i + 1 < S.length && S[i + 1].at <= rt) i++;
  const f = i === 0 ? 1 : Math.min(1, Math.max(0, (rt - S[i].at) / sky.blend));
  const from = f < 1 ? S[i - 1].w : S[i].w, to = S[i].w;
  return { from, to, f, now: f < 0.5 ? from : to };
}

/* A ROAD'S OWN WEATHER (sideroads.js EXTRAS snow; Jay, 23 December: "or bad weather"): `sky` with weather `w` from `rt` s into the run on, coming in over BLEND_ROAD s and staying; and the run's own weather back again from `rt` on.
   `plan` is the run's own spells, or null where its weather never changes and is `still`. */
export const BLEND_ROAD = 5;   // s [invented]
export const roadSky = (now, w, rt) => ({ spells: [{ at: 0, w: now }, { at: rt, w }], blend: BLEND_ROAD });
export const backSky = (plan, still, w, rt) => { const S = plan?.spells ?? [{ at: 0, w: still }], k = S.reduce((n, q, i) => (q.at <= rt ? i : n), 0); return { spells: [{ at: 0, w }, { at: rt, w: S[k].w }, ...S.slice(k + 1).filter((q) => q.at > rt + BLEND_ROAD)], blend: plan?.blend ?? BLEND_ROAD }; };

/* A change part way: each of the weather's numbers (WEATHER) moved f of the way from `a` to `b`. */
export function mixWeather(a, b, f) {
  const A = weatherOf(a), B = weatherOf(b);
  if (f <= 0 || A === B) return A;
  if (f >= 1) return B;
  const out = {};
  for (const k of Object.keys(A)) out[k] = A[k] + (B[k] - A[k]) * f;
  return out;
}
/* The weather's row at a point of the run: the one weather between changes, the mix through one. */
export const weatherNow = (sky, rt) => { const k = skyAt(sky, rt); return k.f >= 1 ? weatherOf(k.to) : mixWeather(k.from, k.to, k.f); };
