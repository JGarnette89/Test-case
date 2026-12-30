/* WHAT THE POLICE DO (Jay, 29 December: "swimming through the traffic, but very intolerant of causing an accident (aside from the chased car which gets a PIT maneuver)"; game/police.js).
   Whole runs in the game's own rules (Game.jsx's options, the low camera), police on, driven by the fast hand (lib/threader.mjs), which would sooner get through than keep to the limit. For each run: police cars met at a trap, chases of the
   player and of others, spins (PITs), how the player's end; every crash a police car was in other than with the one it was after, and every crash within NEAR m of one chasing (whoever's fault); and how often a car behind a police car had to
   brake harder than HARD m/s^2 while it was the nearest thing ahead.
   SLOW=1 is a more careful hand. With T=1 each trap of each seed's lap is driven at from 700 m before it instead, which gets to far more of them.
   Usage: node tools/measure/police-met.mjs [seeds] [seconds] [share of the car's top] [first seed]; V=1 lists what happened. */
import { newEndless, enTick, withLowCam } from "../../src/game/endless.js";
import { relOf } from "../../src/game/hothead.js";
import { clearRound, POLICE } from "../../src/game/police.js";
import { DT } from "../../src/sim/crossing.js";
import { CARS } from "../../src/game/cars.js";
import { threader } from "../lib/threader.mjs";
import { OPTS, atTrap } from "../lib/side-start.mjs";
const [seeds = "12", secs = "240", aim = "0.8", first = "1"] = process.argv.slice(2), CAR = process.env.CAR ?? "wingedhatch", V = !!process.env.V, NEAR = 60, HARD = 4;
const sum = { runs: 0, s: 0, traps: 0, onYou: 0, onThem: 0, pits: 0, lost: 0, crashed: 0, chaseS: 0, hard: 0, near: 0, own: 0, pitYou: 0, contact: 0, alone: 0 }, ends = {}, spots = [], ms = [];
export function driveOne(seed, { S = Number(secs), pol = threader(CARS[CAR], { aim: Number(aim), ...(process.env.SLOW ? { T: 1.8, brake: 0.4, nerve: 0.6 } : {}) }), on = null, opts = {}, trap = null } = {}) {
  let es = trap != null ? atTrap(seed, trap, { car: CAR, ...opts }) : withLowCam(newEndless(seed, { ...OPTS, car: CAR, police: true, ...opts })); const sk = new Set(), ch = new Map(), t0 = es.world.t, seen = new Set(), was = new Map(), rows = []; let logN = 0;
  while (!es.end && es.world.t - t0 < S && !(trap != null && es.world.t - t0 > 28 && !Object.values(es.police.units).some((u) => /seen|chase|scene/.test(u.state)))) {
    const a0 = performance.now(); es = enTick(es, pol(es)); ms.push(performance.now() - a0);
    const w = es.world, st = es.police, t = w.t - t0; on?.(es, t);
    for (; logN < st.log.length; logN++) { const l = st.log[logN]; rows.push(`${t.toFixed(1)}s ${l.what} ${l.after}`); if (l.what === "go") spots.push(t); }
    const cops = w.actors.filter((a) => a.police && st.units[a.id]?.state === "chase");
    if (cops.length) sum.chaseS += DT;
    for (const c of cops) {
      if (c.skirt && !sk.has(c.id + (c.skirt.s0 | 0))) { sk.add(c.id + (c.skirt.s0 | 0)); if (sk.size > 1) sum.skirts = (sum.skirts ?? 0) + 1; }
      const T = w.actors.find((q) => q.id === st.units[c.id].after); if (T) { const g = relOf(w, c, T), k = ch.get(c.id) ?? { n: 0, near: 0, min: Infinity, v: 0, vT: 0, slot: 0, clear: 0, who: T.player ? 'you' : T.id }; k.n++; k.near += g.along < 60; k.slot += Math.abs(g.along - 3.4) < 3 && Math.abs(g.across) < 5.5; k.min = Math.min(k.min, Math.hypot(g.along, g.across)); k.v += c.v * 3.6; k.vT += T.v * 3.6; ch.set(c.id, k); }
      if (T && c.police.side) { sum.beside = (sum.beside ?? 0) + DT; if (clearRound(w, c, T, c.police.side)) sum.free = (sum.free ?? 0) + DT; }
      let back = null, bd = 60; for (const o of w.actors) { if (o.id === c.id || o.shadow || o.player || o.crash || o.id === st.units[c.id].after || o.police) continue; const r = relOf(w, c, o); if (r.turn < 30 && Math.abs(r.across) < 1.6 && r.along < 0 && -r.along < bd) { bd = -r.along; back = o; } }
      if (back) { const p = was.get(back.id); if (p && p.t > w.t - DT * 1.5) { const dec = (p.v - back.v) / DT; if (dec > HARD && !p.hard) { sum.hard++; p.hard = true; rows.push(`${t.toFixed(1)}s hard braking ${dec.toFixed(1)} by ${back.id}, ${bd.toFixed(0)} m behind ${c.id}`); } was.set(back.id, { ...p, v: back.v, t: w.t }); } else was.set(back.id, { v: back.v, t: w.t, hard: false }); }
    }
    for (const x of w.crashes ?? []) {
      const key = `${x.a}|${x.b}|${x.t}`; if (seen.has(key) || x.t !== w.t) continue; seen.add(key);
      const pa = [x.a, x.b].map((id) => w.actors.find((q) => q.id === id)), cop = pa.find((q) => q?.police), other = pa.find((q) => q && q !== cop);
      const u = cop && st.units[cop.id], close = Object.entries(st.units).some(([id, u2]) => u2.state === "chase" && w.actors.find((q) => q.id === id) && pa.some((q) => q && Math.hypot(...Object.values(relOf(w, w.actors.find((z) => z.id === id), q)).slice(0, 2)) < NEAR));
      const by = pa.find((q) => q?.crash?.by === "police" || (q?.police && q.scene));   // into one the police had spun, or into the police car standing by it
      if (by && !(cop && other?.id === u?.after)) { sum.after = (sum.after ?? 0) + 1; rows.push(`${t.toFixed(1)}s AFTER A SPIN ${x.a} ${x.b} into ${by.police ? "the police car" : "the one spun"}${pa.some((q) => q?.player) ? ", the player" : ""}`); }
      if (cop && !cop.scene && other?.id !== u?.after) { sum.own++; rows.push(`${t.toFixed(1)}s POLICE CRASH ${x.a} ${x.b} state ${u?.state}`); }
      else if (close && !pa.some((q) => q?.player)) { sum.near++; rows.push(`${t.toFixed(1)}s crash near police ${x.a} ${x.b}`); }
    }
  }
  for (const [id, k] of ch) rows.push(`chase of ${k.who}: ${(k.n * DT).toFixed(0)} s, nearest ${k.min.toFixed(0)} m, within 60 m ${(k.near * DT).toFixed(0)} s, level ${(k.slot * DT).toFixed(1)} s, police ${(k.v / k.n).toFixed(0)} km/h, them ${(k.vT / k.n).toFixed(0)}`);
  return { es, rows, t: es.world.t - t0 };
}
if (process.argv[1].endsWith("police-met.mjs")) {
  const T = !!process.env.T;
  for (let seed = Number(first); seed < Number(first) + Number(seeds); seed++) for (const i of T ? newEndless(seed, { ...OPTS, police: true }).police.traps.flatMap((q, j) => (q.side == null ? [j] : [])) : [0]) {
    const { es, rows, t } = driveOne(seed, { trap: T ? i : null }), n = es.police.n; sum.runs++; sum.s += t; for (const k of Object.keys(n)) sum[k] += n[k];
    const why = es.end?.why ?? "still going"; ends[why] = (ends[why] ?? 0) + 1;
    console.log(`seed ${seed}${T ? ` trap ${i}` : ""}: ${t.toFixed(0)} s, ${why}; traps ${n.traps}, after you ${n.onYou}, after others ${n.onThem}, spun ${n.pits}, got away ${n.lost}`); if (V) for (const r of rows) console.log("   ", r);
  }
  ms.sort((a, b) => a - b); spots.sort((a, b) => a - b);
  console.log(`${sum.runs} runs, ${(sum.s / 60).toFixed(0)} min, ${JSON.stringify(ends)}: ${sum.traps} traps with somebody at them, ${sum.onYou} chases of the player, ${sum.onThem} of others, ${sum.pits} spun out, ${sum.lost} got away; ${(sum.chaseS / 60).toFixed(1)} min of chase`);
  console.log(`crashes a police car was in, not with the one it was after: ${sum.own}; into the one it spun or itself standing there ${sum.after ?? 0}; runs along the shoulder ${sum.skirts ?? 0}; others' crashes within ${NEAR} m of one: ${sum.near}; hard braking behind one: ${sum.hard}; beside the one it was after ${(sum.beside ?? 0).toFixed(0)} s, ${(sum.free ?? 0).toFixed(0)} s of it with nobody near enough to be hurt; a tick ${ms[ms.length >> 1].toFixed(2)} ms, 95% ${ms[Math.floor(ms.length * 0.95)].toFixed(2)}`);
}
