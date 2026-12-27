/* =====================================================================
   TWO PEOPLE ON ONE HIGHWAY (src/together/, server/; Jay, 26 December 2026: "Build the proof"). Two bot drivers (lib/endless-drive.mjs swimmer), a server and a line between them that is late, uneven and drops out
   (lib/together-drive.mjs), on one steady clock. What is held:
     1. THE SAME CAR IN THE SAME PLACE: what both phones draw, at the same moment, on a home line and on a rough one.
     2. YOUR FRIEND IS WHERE THEY ARE, within a hand's breadth on a good line; and nothing you see jumps.
     3. SMALL ENOUGH FOR A PHONE: what is sent, and the message format gives back what went in.
     4. A DROPPED LINE THROWS NOBODY: no crash while the traffic is a guess, the car stays on the road, and a long silence ends with a new place beside the other.
     5. A CRASH IS EVERYBODY'S: the car hit is a wreck for the other phone too, and AGAIN puts the driver back near their friend.
     6. SOLID, YOU BUMP; PASSED THROUGH, YOU DON'T: neither ends a drive.
     7. APART, EACH HAS TRAFFIC, and no car comes or goes in anybody's sight.
     8. ONE PLAYER'S GAME IS UNTOUCHED: with nobody else on the road, the traffic step is the same to the last digit.
   Usage: node tools/verify-together.mjs [section]
   ===================================================================== */
import { session, apart } from "./lib/together-drive.mjs";
import { swimmer } from "./lib/endless-drive.mjs";
import { newRoom, LOST_S, WAVE } from "../src/together/room.js";
import { packMe, packTraffic, unpack, pathTable } from "../src/together/wire.js";
import { newEndless, enTick, onPaved } from "../src/game/endless.js";
import { step, poseOf, DT } from "../src/sim/crossing.js";
import { afterContact } from "../src/sim/contact.js";

const only = process.argv[2] ? Number(process.argv[2]) : null;
let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const at = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const run = (n, title, fn) => { if (only != null && only !== n) return; console.log(`${n}. ${title}`); fn(); };
const place = (w, me) => poseOf(w, { ...me, player: true });
const cruise = (kmh) => { const pol = swimmer({}); return (es) => { const i = pol(es); return { ...i, signal: null, slider: Math.max(-1, Math.min(1, (kmh / 3.6 - es.me.v) * 0.3 + 0.45)) }; }; };

const two = {};
function measured(line, secs = 40) {
  if (two[line]) return two[line];
  const along = [], across = [], friend = [], prev = [new Map(), new Map()], jump = [];
  const r = session({ phones: [{ line }, { line }], secs, hook: ({ list, now, when, ph }) => {
    if (when === "phone") {
      const w = ph.es.world, me = place(w, ph.es.me), was = prev[ph.i], next = new Map();
      for (const a of ph.es.end ? [] : w.actors) { if (a.player || a.crash) continue; const p = poseOf(w, a); if (Math.hypot(p.x - me.x, p.y - me.y) > 80) continue; next.set(a.id, { p, runs: ph.runs, t: w.t }); const q = was.get(a.id); if (q && q.runs === ph.runs) jump.push(Math.abs(Math.hypot(p.x - q.p.x, p.y - q.p.y) - (a.v ?? 0) * (w.t - q.t))); }
      prev[ph.i] = next; return;
    }
    const [A, B] = list; if (now < 4 || !A.es || !B.es || A.es.end || B.es.end) return;
    const near = { ...place(A.es.world, A.es.me), within: 150 };
    for (const a of A.es.world.actors) { if (a.player || a.human) continue; const d = apart(A.es.world, B.es.world, a.id, near); if (d) { along.push(d.along); across.push(d.across); } }
    const h = A.es.world.actors.find((a) => a.human), d = h && apart(A.es.world, { ...B.es.world, actors: [{ ...B.es.me, id: h.id }] }, h.id);
    if (d) friend.push(d.d);
  } });
  return (two[line] = { r, along, across, friend, jump, secs });
}

run(1, "THE SAME CAR IN THE SAME PLACE", () => {
  for (const [line, most] of [["home", 0.3], ["rough", 0.5]]) {
    const m = measured(line);
    check(m.along.length > 5000, `${line}: the case arose: ${m.along.length} looks at a car both phones had within 150 m [M]`);
    check(at(m.along, 0.99) < most && at(m.across, 0.99) < 0.2, `${line}: 99 in 100 are within ${at(m.along, 0.99).toFixed(2)} m along the road and ${at(m.across, 0.99).toFixed(2)} m across it, the worst ${at(m.along, 1).toFixed(2)} m; a car is 4.5 m [M]`);
  }
});
run(2, "YOUR FRIEND IS WHERE THEY ARE, AND NOTHING JUMPS", () => {
  for (const [line, most, leap] of [["home", 0.3, 1.2], ["rough", 1.5, 2]]) {
    const m = measured(line);
    check(m.friend.length > 300 && at(m.friend, 0.95) < most, `${line}: 95 in 100 looks have the other person within ${at(m.friend, 0.95).toFixed(2)} m of where their own phone has them (${m.friend.length} looks) [M]`);
    check(at(m.jump, 0.999) < leap, `${line}: 999 in 1000 cars within 80 m move no more than ${at(m.jump, 0.999).toFixed(2)} m off their own speed in a tick [M]`);
  }
});
run(3, "SMALL ENOUGH FOR A PHONE", () => {
  const m = measured("home"), k = m.r.list.map((p) => [p.link.bytes.in / m.secs / 1000, p.link.bytes.out / m.secs / 1000]);
  check(k.every(([i, o]) => i < 12 && o < 2), `down ${k[0][0].toFixed(1)} kB/s, up ${k[0][1].toFixed(1)} kB/s: ${((k[0][0] + k[0][1]) * 0.9).toFixed(0)} MB in 15 minutes [M]`);
  const es = newEndless(5, { sections: true, vary: true, preroll: 0 }), table = pathTable(es.world.course), p = table.list[7];
  const mine = { ...p, id: 3, t: 123.456, s: 88.25, off: -0.5, psi: 0.125, v: 31.5, a: -1.25, psiDot: 0.0625, slip: 0, slipDot: 0, signal: "left", life: 9 };
  const back = unpack(table, packMe(table, mine)).me, tr = unpack(table, packTraffic(table, 9.5, [{ net: 700, s: 12.5, v: 28.13, a: -3.21 }], [mine]));
  check(Object.keys(mine).every((f) => f === "id" || back[f] === mine[f]), "a person's own car comes back as it went");
  check(tr.t === 9.5 && tr.cars[0].net === 700 && tr.cars[0].v === 28.13 && tr.cars[0].a === -3.21 && tr.people[0].id === 3 && tr.people[0].route === p.route, "so does a tick of traffic");
  check(unpack(table, new Uint8Array([1, 2, 3])) === null && unpack(table, new Uint8Array([9])) === null && unpack(table, new Uint8Array(0)) === null, "and bytes that are no message are nothing");
});
run(4, "A DROPPED LINE THROWS NOBODY", () => {
  const drops = [[12, 14], [22, 22 + LOST_S + 2.5]];
  let during = 0, off = 0, places = 0, was = null, quiet = 0;
  const r = session({ phones: [{ line: "home", drops, policy: cruise(100) }, { line: "home", policy: cruise(100) }], secs: 38, again: false, hook: ({ list, room, now, when, ph }) => {
    if (when === "phone" && ph.i === 0) { if (ph.es.world.through && now > 8) during++; if (!ph.es.end && !onPaved(ph.es.world, ph.es.me)) off++; }
    if (when !== "server" || !list[1].es) return;
    const p = list[0].who, h = list[1].es.world.actors.find((a) => a.human);
    if (h && !onPaved(list[1].es.world, h)) off++;
    if (p && was != null && p.life !== was) { places++; }
    if (p) was = p.life;
    if (now > 22 + LOST_S + 0.5 && now < 28 && !h) quiet++;
  } });
  check(during > 30, `the case arose: ${(during * DT).toFixed(1)} s of driving on a guess [M]`);
  check(!(r.list[0].ends ?? []).length, `their drive goes on through it (${JSON.stringify(r.list[0].ends ?? [])})`);   // phone 2's own bot may drive into something of its own accord
  check(off === 0, "and neither the driver nor the car their friend sees was ever off the road");
  check(quiet > 10, `after ${LOST_S} s of silence the car leaves the other's road`);
  check(places === 1, `and is put back once when it is heard again (${places})`);
});
run(5, "A CRASH IS EVERYBODY'S", () => {
  let hit = null, seen = null, body = null, back = null, friendEnds = 0;
  const flat = swimmer({ flatOut: true });
  const r = session({ phones: [{ line: "home", policy: (es, now) => (now > 6 && !hit ? flat(es) : cruise(95)(es)) }, { line: "home", policy: cruise(80) }], secs: 40, hook: ({ list, now, when, ph }) => {
    if (when !== "phone") return;
    if (ph.i === 0 && ph.es.end?.why === "contact" && !hit) hit = { now, id: ph.es.world.actors.find((a) => a.crash?.with === "player")?.id };
    if (ph.i === 1 && hit) { const c = ph.es.world.actors.find((a) => a.id === hit.id), h = ph.es.world.actors.find((a) => a.human); if (c?.crash && seen == null) seen = now - hit.now; if (h?.slide && body == null) body = now - hit.now; if (ph.es.end) friendEnds++; }
    if (ph.i === 0 && ph.runs === 2 && !back) back = { d: Math.hypot(...["x", "y"].map((f) => place(ph.es.world, ph.es.me)[f] - place(list[1].es.world, list[1].es.me)[f])), touching: ph.es.world.actors.some((a) => !a.player && Math.hypot(poseOf(ph.es.world, a).x - place(ph.es.world, ph.es.me).x, poseOf(ph.es.world, a).y - place(ph.es.world, ph.es.me).y) < 4) };
  } });
  /* the bot steers with one more drive's memory after a crash, so only the first is read */
  check(!!hit?.id, `the case arose: flat out, phone 1 hit ${hit?.id} [M]`);
  check(seen != null && seen < 0.5 && body != null && body < 0.5, `phone 2 has that car wrecked ${seen?.toFixed(2)} s later and phone 1's own car ${body?.toFixed(2)} s later [M]`);
  check(back && back.d < 260 && !back.touching, `AGAIN puts them back ${back?.d.toFixed(0)} m from their friend, touching nobody [M]`);
  check(r.room.world.actors.length > 0, "and the road goes on");
});
run(6, "SOLID, YOU BUMP; PASSED THROUGH, YOU DON'T", () => {
  const room = newRoom({ fill: 1 }), w = { ...room.world, actors: [] }, me = { ...room.start, v: 40, psi: 0, off: 0 }, front = { ...room.start, s: me.s + 4.3, v: 30 };
  const q = (x) => { const p = place(w, x), h = (p.rot * Math.PI) / 180; return { x: p.x, y: p.y, z: p.z, heading: p.rot, length: p.length, width: p.width, vel: { x: x.v * Math.cos(h), y: x.v * Math.sin(h) } }; };
  const a = afterContact(me, { fresh: [], solids: [q(front)] }, w).me, b = afterContact(front, { fresh: [], solids: [q(me)] }, w).me;
  check(Math.abs(a.v - 35) < 0.1 && Math.abs(b.v - 35) < 0.1, `run into from behind at 40 against 30 m/s, both leave at ${a.v.toFixed(1)} and ${b.v.toFixed(1)}`);
  check(a.s < me.s && b.s > front.s, "and each phone moves its own car out of the other");
  for (const solid of [true, false]) {
    let shove = 0, wasV = null, close = Infinity;
    const chase = (es) => { const h = es.world.actors.find((x) => x.human), i = cruise(140)(es); return h ? { ...i, slider: 1, steer: Math.max(-1, Math.min(1, -(es.me.off ?? 0) * 0.06 - (es.me.psi ?? 0) * 2.5)) } : i; };
    const own = newRoom({ fill: 1 }); own.solid = solid; own.world = { ...own.world, actors: [], target: 0 };
    const empty = (es) => es;
    const r = session({ room: own, phones: [{ line: "home", policy: cruise(60) }, { line: "home", policy: chase, joinAt: 1 }], secs: 16, again: false, hook: ({ room: rm, list, when, ph }) => {
      if (when === "server") { rm.world = { ...rm.world, actors: rm.world.actors.filter((x) => x.player) }; for (const p of rm.people.values()) p.want = 0; if (list[1].who && list[0].who && !list[1].put) { list[1].put = true; const f = list[0].who.last; Object.assign(list[1].who.last, { k: f.k, route: f.route, s: Math.max(0, f.s - 45), off: 0 }); list[1].link.place = { ...list[1].who.last, soft: 0 }; } return; }
      if (ph.i === 0) { if (wasV != null) shove = Math.max(shove, ph.es.me.v - wasV); wasV = ph.es.me.v; }
      const h = ph.es.world.actors.find((x) => x.human); if (h && ph.i === 1) { const p = place(ph.es.world, ph.es.me), z = poseOf(ph.es.world, h); close = Math.min(close, Math.hypot(p.x - z.x, p.y - z.y)); }
    } });
    check(r.list.every((p) => !(p.ends ?? []).length), `${solid ? "solid" : "passed through"}: nobody's drive ended`);
    if (solid) check(close > 3.2 && shove > 1, `solid: they never came nearer than ${close.toFixed(1)} m middle to middle, and the one in front was shoved ${(shove * 3.6).toFixed(0)} km/h faster in one tick [M]`);
    else check(close < 2 && shove < 0.5, `passed through: ${close.toFixed(1)} m middle to middle, and the one in front never felt it (${(shove * 3.6).toFixed(1)} km/h at most in a tick, its own engine) [M]`);
  }
});
run(7, "APART, EACH HAS TRAFFIC", () => {
  /* Two people set down on opposite sides of the loop, driving; nobody's drive may end, so nothing can be hit. */
  const popped = [], cars = [[], []], gap = [];
  let was = null, ticks = 0;
  session({ phones: [{ line: "home" }, { line: "home" }], secs: 45, again: false, hook: ({ room, list, now, when, ph }) => {
    if (when === "phone") { ph.link.soft = Infinity; return; }
    if (!list[1].who || !list[1].es) return;
    if (!list[1].put) { list[1].put = true; const f = list[1].who, k = room.world.course.at.length >> 1, route = Object.keys(room.world.course.at[k].layout.paths)[1]; f.last = { ...f.last, k, route, s: 60 }; list[1].link.place = { ...f.last, soft: 0 }; return; }
    if (now < 3) return;
    const w = room.world, folk = w.actors.filter((a) => a.player).map((a) => poseOf(w, a)), here = new Map(w.actors.filter((a) => !a.player && !a.crash).map((a) => [a.id, poseOf(w, a)])), near = (p) => Math.min(...folk.map((f) => Math.hypot(f.x - p.x, f.y - p.y)));
    if (was) { for (const [id, p] of here) if (!was.has(id)) popped.push(near(p)); for (const [id, p] of was) if (!here.has(id) && !w.actors.some((a) => a.id === id)) popped.push(near(p)); }
    was = here;
    if (folk.length === 2) { gap.push(Math.hypot(folk[0].x - folk[1].x, folk[0].y - folk[1].y)); if (now > 35 && ticks++ % 20 === 0) folk.forEach((f, i) => cars[i].push([...here.values()].filter((p) => Math.hypot(p.x - f.x, p.y - f.y) < 500).length)); }
  } });
  check(Math.min(...gap) > 1000, `the case arose: they are never nearer than ${Math.min(...gap).toFixed(0)} m [M]`);
  check(cars.every((c) => at(c, 0.5) >= 20), `each has a road full of cars within 500 m: ${cars.map((c) => at(c, 0.5)).join(" and ")} [M]`);
  check(popped.length > 50 && Math.min(...popped) > 380, `${popped.length} cars came or went, none nearer to anybody than ${Math.min(...popped).toFixed(0)} m [M]`);
});
run(8, "ONE PLAYER'S GAME IS UNTOUCHED", () => {
  const drive = (wrap) => { let es = newEndless(3, { sections: true, vary: true, preroll: 4 }); if (wrap) es = { ...es, stepWorld: (w) => step(w) }; const pol = swimmer({}); for (let i = 0; i < 200 && !es.end; i++) es = enTick(es, pol(es)); return es; };
  const a = drive(false), b = drive(true), sum = (es) => es.world.actors.reduce((s, x) => s + x.s * 7 + (x.v ?? 0), 0);
  check(sum(a) === sum(b) && a.dist === b.dist && a.world.people === undefined, "a run with the traffic handed to it from the same step is the same run");
  check(WAVE === 4, "the proof's traffic is the game's fourth wave");
});
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
