/* =====================================================================
   KEEPING THE CHAIN BEHIND A WALL OF TRAFFIC (game/chain.js followStep; Jay, 23 December: "a way to preserve their chain when stuck behind a wall of traffic ... we slow or freeze the drain on the counter when the
   player is in a steady and close follow"). What is held; the numbers are restated here, not read from CHAIN:
     1. THE RULE, on followStep with stated samples: half a second within 1.5 sound gaps and 3 m/s of the car in front holds, 1.6 gaps, 3.5 m/s or nobody does not; once held it is good to 2 gaps and 6 m/s, survives
        1 s of neither and lets go after. The sound gap at 100 km/h is 21 m, half as much again on snow.
     2. WHO IS IN FRONT: a car in the player's own lane, not the one in the next lane however near, and not a wreck; on a road under snow the car whose body is in the way.
     3. A FOLLOW KEEPS AND ADDS NOTHING: driven by a rough thumb behind real traffic, the links stand well past 12 s, with not one more; the same drive, tick for tick, without `keep` loses them at 12 s. The next link
        adds to them and restarts the 12 s.
     4. NO COASTING: over those follows, up to a next link, the score with the hold is the score without it to the point, though a multiplier left paying would have made it at least half as much again.
     5. DROPPING BACK, the bar runs on from where it stood, and the chain ends when it is spent.
     6. A ROUGH THUMB CAN HOLD IT (moved every 0.3 s, a quarter second late, 15% out): of the time close behind somebody, at least 90% held, on the dry highway and on roads under snow.
     7. SHOWN AND ASKED FOR: both HUDs draw the held bar and the waiting multiplier in their own colour, and Game.jsx asks every Endless run for `keep`.
   Usage: node tools/verify-follow.mjs
   ===================================================================== */
import { readFileSync } from "node:fs";
import { newEndless, enTick, withLowCam } from "../src/game/endless.js";
import { layoutOf } from "../src/game/sections.js";
import { newFollow, followStep, frontOf, soundGap, newChain, chainStep, quietLeft, heldNow, KEPT } from "../src/game/chain.js";
import { hudOf } from "../src/game/nightraster/hud.js";
import { placeOn } from "../src/sim/bare.js";
import { swimmer } from "./lib/endless-drive.mjs";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const DT = 0.05, V = 100 / 3.6, near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

console.log("1. THE RULE");
{
  const g = soundGap(V);
  check(near(g, 2 + 0.7 * V, 0.01) && near(soundGap(V, 1.5), 2 + 1.05 * V, 0.01), `the sound gap at 100 km/h: ${g.toFixed(1)} m, ${soundGap(V, 1.5).toFixed(1)} on snow`);
  const feed = (f, n, gaps, closing) => { for (let i = 0; i < n; i++) f = followStep(f, gaps == null ? null : { clear: gaps * g, closing }, V, 1, DT); return f; };
  const held = feed(newFollow(), 10, 1.45, 2.9);
  check(!feed(newFollow(), 9, 1.45, 2.9).held && held.held && feed(newFollow(), 10, 0.3, -2.9).held, "held after 0.5 s at 1.45 gaps closing at 2.9 m/s, not after 0.45 s");
  check(!feed(newFollow(), 200, 1.6, 0).held && !feed(newFollow(), 200, 1, 3.5).held && !feed(newFollow(), 200, 1, -3.5).held && !feed(newFollow(), 200, null).held, "never at 1.6 gaps, at 3.5 m/s either way, or behind nobody");
  check(feed(held, 200, 1.95, 5.9).held && feed(held, 20, 2.1, 0).held && !feed(held, 21, 2.1, 0).held && !feed(held, 21, 1, 6.5).held && !feed(held, 21, null).held, "once held, good to 1.95 gaps and 5.9 m/s; past either for 1 s it still holds, for 1.05 s it is let go");
  check(followStep(newFollow(), { clear: 1.4 * soundGap(V, 1.5), closing: 0 }, V, 1.5, 0.5).held && !followStep(newFollow(), { clear: 1.4 * soundGap(V, 1.5), closing: 0 }, V, 1, 0.5).held, "a gap that is close on snow is not close on a dry road");
}

/* THE THUMB: heads for the sound gap behind whoever is in front, at the speed of the car in front; moved every 0.3 s, a quarter second late, up to 15% of the slider out [instrument]. It never changes lane. */
function thumb(seed) {
  let r = (seed * 7919) % 1000, cur = 0, next = 0;
  const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1, sw = swimmer(), q = [];
  return (es) => {
    const f = frontOf(es.world, es.me), g = soundGap(es.me.v, es.world.weather?.gap ?? 1), b = sw(es);
    q.push(f ? Math.max(-1, Math.min(1, 0.25 + 0.25 * (0.125 * (f.clear - g) - 0.9 * f.closing))) : 0.8);
    if (es.world.t >= next) { cur = Math.max(-1, Math.min(1, q[Math.max(0, q.length - 6)] + 0.15 * rnd())); next = es.world.t + 0.3; }
    return { steer: b.signal ? 0 : b.steer, slider: cur, signal: null };
  };
}
const LINKS = 20, give = (es) => ({ ...es, chain: chainStep(newChain(), LINKS, es.world.t) });
const isClose = (f, v, gap) => !!f && f.clear < 1.4 * soundGap(v, gap) && Math.abs(f.closing) < 2.5;
const run = (seed, keep) => withLowCam(newEndless(seed, { car: "gt", sections: true, vary: true, sides: true, reckless: true, pace: true, keep }));

/* the recorded drives: the chain given on the first tick close behind somebody */
/* REVISED 23 December (rain and the wide road redrew the laps): seed 2 for 3, whose follow now meets its next link at 24 s. With the drivers who swim (swim.js), seed 6 for 5, where a car goes by at 20 s and is the next link. */
/* REVISED 26 December 2026 (the wide highway, sections.js WIDE_LANES, gave every seed other traffic): seed 3 for 1, whose next link now comes at 22 s. */
const drives = [3, 2, 6].map((seed) => {
  const go = (keep) => {
    let es = run(seed, keep), from = null; const pol = thumb(seed), rows = [];
    for (let i = 0; i < 75 / DT && !es.end; i++) {
      if (from == null && isClose(frontOf(es.world, es.me), es.me.v, 1)) { es = give(es); from = es.world.t; }
      es = enTick(es, pol(es));
      if (from != null) rows.push({ t: es.world.t - from, links: es.chain.links, score: es.score, dm: es.me.v * DT * es.paceNow.factor, held: !!es.follow?.held, kept: es.chain.kept ?? 0, left: quietLeft(es.chain, es.world.t), at: `${es.me.k},${es.me.s},${es.me.off},${es.me.v}`, close: isClose(frontOf(es.world, es.me), es.me.v, 1), es: i % 20 === 0 ? es : null });
    }
    return rows;
  };
  return { seed, on: go(true), off: go(false) };
});
const linkAt = (rows) => { const i = rows.findIndex((r) => r.links !== LINKS); return i < 0 ? rows.length : i; };   // the first tick with another link, or with the chain gone

console.log("2. WHO IS IN FRONT");
{
  const es = drives[0].on.find((r) => r.es && r.held)?.es, f = es && frontOf(es.world, es.me);
  check(!!f, `case arose: held ${f?.clear.toFixed(1)} m behind a car`);
  const others = es.world.actors.filter((a) => !a.player && Math.abs(a.s - es.me.s) < 150 && a.k === es.me.k), leader = others.find((a) => near((es.me.v ?? 0) - a.v, f.closing));
  const but = (g) => frontOf({ ...es.world, actors: es.world.actors.map(g) }, es.me);
  const wreck = but((a) => (a.id === leader.id ? { ...a, crash: { t: es.world.t } } : a));
  check(wreck == null, "that car wrecked: nobody to follow");
  /* the same car a lane over: the player's own route moved to the lane beside, everybody else where they were */
  const L = es.world.course.at[es.me.k].layout, p = L.paths[es.me.route], beside = Object.entries(L.paths).filter(([k, q]) => k !== es.me.route && q.intent === p.intent && Math.abs((L.legs[q.from]?.pos ?? 9) - (L.legs[p.from]?.pos ?? 0)) === 1 && L.legs[q.from]?.base === L.legs[p.from]?.base);
  const alone = beside.map(([route]) => { const me = { ...es.me, route }, world = { ...es.world, actors: es.world.actors.filter((a) => a.player || a.id === leader.id).map((a) => (a.player ? { ...a, route } : a)) }; return frontOf(world, me); });
  check(beside.length > 0 && alone.every((q) => q == null), `from the lane beside (${beside.length} tried), the same car is not in front`);
}

console.log("3. A FOLLOW KEEPS AND ADDS NOTHING");
for (const { seed, on, off } of drives) {
  const same = on.length === off.length && on.every((r, i) => r.at === off[i].at), last = on.slice(0, linkAt(on)), lost = off.find((r) => r.links === 0);
  check(same, `seed ${seed}: the same drive with and without, ${on.length} ticks`);
  check(last.at(-1).t > 25 && last.every((r) => r.links === LINKS) && near(lost.t, 12, 0.06), `the ${LINKS} links still there after ${last.at(-1).t.toFixed(0)} s, none added; without the hold gone at ${lost.t.toFixed(2)} s`);
}
{
  const c0 = chainStep(newChain(), 3, 0); let c = c0; for (let i = 1; i <= 600; i++) c = chainStep(c, 0, i * DT, undefined, DT);
  const n = chainStep(c, 2, 30.05);
  check(c.links === 3 && near(c.kept, 30, 1e-6) && n.links === 5 && !("kept" in n) && near(quietLeft(n, 30.05), 1), "held 30 s and linked again: 3 links and 2 make 5, and a full bar");
  check(!("kept" in c0) && !drives[0].off.some((r) => r.kept), "a chain never held carries nothing of it");
}

console.log("4. NO COASTING");
for (const { seed, on, off } of drives) {
  const end = linkAt(on), a = on.slice(0, end), b = off.slice(0, end);
  const had = a.at(-1).score - a[0].score, open = a.reduce((s, r) => s + r.dm * (r.links ? 3 : 1), 0);
  check(a.every((r, i) => near(r.score, b[i].score)) && a.at(-1).t > 25, `seed ${seed}: over ${a.at(-1).t.toFixed(0)} s the score is the same with the hold and without (+${had.toFixed(0)})`);
  check(open > 1.5 * had, `case arose: a held multiplier that went on paying would have made it +${open.toFixed(0)}`);
}

console.log("5. DROPPING BACK");
{
  const c0 = chainStep(newChain(), 5, 0); let c = c0, t = 0; const go = (s, hold) => { for (let i = 0; i < Math.round(s / DT); i++) { t += DT; c = chainStep(c, 0, t, undefined, hold ? DT : 0); } };
  go(5, false); const q0 = quietLeft(c, t); go(20, true); const q1 = quietLeft(c, t); go(6.9, false); const q2 = quietLeft(c, t), l2 = c.links; go(0.15, false);
  check(near(q0, 7 / 12) && near(q1, q0) && near(q2, 0.1 / 12, 1e-5) && l2 === 5 && c.links === 0, `the bar stands at ${(100 * q1).toFixed(0)}% through a 20 s follow, then runs its last 7 s and the chain ends`);
}

console.log("6. A ROUGH THUMB CAN HOLD IT");
{
  const dry = drives.flatMap((d) => d.on).filter((r) => r.links === LINKS), n = dry.filter((r) => r.close).length, h = dry.filter((r) => r.close && r.held).length;
  check(n * DT > 60 && h / n >= 0.9, `the dry highway: held ${(h * DT).toFixed(0)} s of ${(n * DT).toFixed(0)} close behind somebody`);
  const forkOf = (C, road) => { for (const [k, a] of C.at.entries()) for (const [route, p] of Object.entries(a.layout?.paths ?? {})) if (String(a.layout.legs[p.to]?.road) === road) return { k, route, p }; return null; };
  let close = 0, held = 0, gaps = []; const seeds = [];
  for (let seed = 1; seed <= 30 && seeds.length < 3; seed++) {
    const i = layoutOf(seed, { sides: true }).sides.findIndex((s) => s.extra === "snow");
    if (i < 0) continue;
    let es = newEndless(seed, { sections: true, vary: true, sides: true, pace: true, keep: true, wave: 5, car: "gt", cond: { weather: "clear", season: "winter", time: "day" } });
    const f = forkOf(es.world.course, `lanes-10${i}-0`), pol = thumb(seed); let got = 0;
    es = { ...es, me: { ...es.me, k: f.k, route: f.route, s: Math.max(20, f.p.stopAt - 300), off: 0, v: 28, psi: 0 } };
    for (let t = 0; t < 70 && !es.end; t += DT) {
      if (es.chain.links === 0) es = give(es);
      es = enTick(es, pol(es));
      const me = es.world.actors.find((a) => a.player), at = me && placeOn(es.world, me);
      if (!at) continue;
      const q = frontOf(es.world, es.me);
      if (isClose(q, es.me.v, es.world.weather?.gap ?? 1)) { close++; got++; gaps.push(q.clear / soundGap(es.me.v)); if (es.follow.held) held++; }
    }
    if (got) seeds.push(seed);
  }
  check(close * DT > 15 && gaps.some((x) => x > 1.5), `case arose: ${(close * DT).toFixed(0)} s close behind somebody on snow (seeds ${seeds.join(", ")}), some of it at gaps that would not be close on a dry road`);
  check(held / close >= 0.9, `held ${(held * DT).toFixed(0)} s of it`);
}

console.log("7. SHOWN AND ASKED FOR");
{
  const es = { chain: { ...chainStep(newChain(), 5, 0), kept: 13 }, follow: { held: true } };
  check(heldNow(es, 13).held && !heldNow(es, 13).pays && heldNow({ ...es, chain: { ...es.chain, kept: 3 } }, 11).pays && !heldNow({ chain: newChain() }, 0).held, "held and waiting 13 s after the last link, held and paying 11 s after it");
  const h = hudOf({ links: 5, mult: 1.5, quiet: 0.4, ...heldNow(es, 13), pop: { word: "HELD", age: 0.2 } }), h0 = hudOf({ links: 5, mult: 1.5, quiet: 0.4 });
  check(h.held && !h.pays && h.pop.kept && !h.pop.near && !h0.held && h0.pays, "the Night Raster HUD is told, and draws the chain as before without it");
  const read = (f) => readFileSync(new URL(`../src/game/${f}`, import.meta.url), "utf8"), hr = read("HighwayRun.js"), game = read("Game.jsx");
  check(/popS: CHAIN\.POP_S, \.\.\.heldNow\(hs, world\.t(?:, chainOf\(hs\))?\) \}, skin\)/.test(hr) && /hold\.held \? KEPT : AMBER/.test(hr) && /hold\.pays \? AMBER : KEPT/.test(hr) && /s\.held \? KEPT : H\.amber/.test(read("nightraster/hud.js")) && KEPT !== "#ffcc33", "both HUDs draw the held bar and the waiting multiplier in ice blue");
  check((game.match(/newEndless\(endSeed, \{[^}]*keep: true/g) ?? []).length === 3 && (game.match(/newEndless\(endSeed/g) ?? []).length === 3, "Game.jsx asks every Endless run for keep");
}

console.log(failed ? `\n${failed} FAILED` : "\nall held");
process.exit(failed ? 1 : 0);
