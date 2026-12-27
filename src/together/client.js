/* =====================================================================
   THE PHONE'S HALF OF THE SHARED HIGHWAY (room.js has the server's). The game's own run (game/endless.js enTick) with the traffic sent to it in place of stepped by it: `stepWorld` hands enTick the world the server last told of,
   carried forward to now. The controls, the car, the contact, the chain, the crash and the watch after it are the game's own.

     NOW IS THE SERVER'S NOW. Both phones show every car where it is at one moment of the server's clock, however old the message each is reading (carry.js), so the same truck is in the same lane at the same moment on both.
       The clock is learned from pings: of the last few, the quickest there and back says most.
     YOUR OWN CAR IS NEVER ASKED FOR. It is stepped here, on your thumb, and only reported.
     A CORRECTION IS EASED. Where a new message puts a car a little off from where it was drawn, the difference is taken up over EASE_S and not in one jump.
   Pure: no socket, no clock of its own, no screen. Numbers [invented] unless marked.
   ===================================================================== */
import { enTick } from "../game/endless.js";
import { CARS } from "../game/cars.js";
import { DT, poseOf } from "../sim/crossing.js";
import { slideStep } from "../sim/wreck.js";
import { unpack, packMe, pathTable, TRAFFIC } from "./wire.js";
import { carryCar, carryPerson } from "./carry.js";
import { roadOf } from "./room.js";

export const PING_EVERY = 1;    // s
export const EASE_S = 0.15;     // s: the time constant a correction is taken up over
export const SNAP = 12;         // m: a car farther off than this is simply put where it is
export const SLEW = 0.01;       // s a tick the clock may be moved by, so time never visibly jumps
export const STALE_S = 1.5;     // s without word of the traffic after which what is drawn is a guess: nothing can be hit until GUESS_S after it is back
export const GUESS_S = 1.5;
export const SEND_EVERY = 1;    // ticks between two words on one's own car

/* ------------------------------------------------------------------ the link: what the messages say */

export function newLink({ send, name = "Driver", car, key }) {
  return { send, name, car, key, you: null, table: null, es0: null, cars: new Map(), people: new Map(), solid: true, at: null, off: null, pings: [], rtt: null, pingAt: -Infinity, waiting: [], place: null, life: null, soft: -Infinity, staleTill: -Infinity, heardAt: null, bytes: { in: 0, out: 0, n: 0 }, late: [], mine: new Map() };
}
export const hello = (link) => say(link, { hello: { name: link.name, car: link.car, key: link.key } });
export function say(link, msg) { const s = JSON.stringify(msg); link.bytes.out += s.length; link.send(s); }
/* The server's clock as far as this phone can tell, s, at `now` (s on the phone's own steady clock). */
export const serverNow = (link, now) => (link.off == null ? null : now + link.off);

/* A message in. `now`: when it came, s on the phone's own clock. */
export function receive(link, data, now) {
  if (typeof data !== "string") {
    link.bytes.in += data.byteLength; link.bytes.bin = (link.bytes.bin ?? 0) + data.byteLength; link.bytes.n++;
    if (!link.table) return;
    const m = unpack(link.table, data);
    if (m?.type !== TRAFFIC) return;
    if (link.heardAt != null && now - link.heardAt > STALE_S) link.staleTill = m.t + GUESS_S;
    link.heardAt = now; link.at = m.t;
    for (const w of link.waiting) apply(link, w);
    link.waiting.length = 0;
    for (const c of m.cars) { const a = link.cars.get(c.net); if (a) { a.basis = { s: c.s, v: c.v, a: c.a, t: m.t }; a.fresh = true; } }
    for (const q of m.people) { const p = link.people.get(q.id); if (p) p.last = q; }
    return;
  }
  link.bytes.in += data.length;
  let m; try { m = JSON.parse(data); } catch { return; }
  if (m.welcome) {
    const { you, seed, t, car } = m.welcome;
    if (link.you !== you || !link.es0) { link.es0 ??= roadOf(seed, car); link.table ??= pathTable(link.es0.world.course); }
    link.you = you; link.car = car; link.cars.clear(); link.people.clear(); link.waiting.length = 0; link.pings.length = 0; link.off = t - now;   // a first guess, late by one way; the first ping puts it right
    return;
  }
  if (m.pong) {
    const [sent, t] = m.pong, rtt = now - sent;
    link.pings.push({ rtt, off: t + rtt / 2 - now }); if (link.pings.length > 8) link.pings.shift();
    const best = link.pings.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    link.off = best.off; link.rtt = rtt;
    return;
  }
  if (m.place) { link.place = m.place; link.life = m.place.life; link.soft = m.place.soft; return; }
  if (m.full) { link.full = true; return; }
  if (m.t != null) link.waiting.push(m);   // goes with the bytes of its own tick
}
function apply(link, m) {
  for (const c of m.cars ?? []) {
    const was = link.cars.get(c.net), a = c.who || !was ? { net: c.net, who: c.who ?? {}, basis: null } : was;
    a.now = c.now; a.fresh = true;
    if (c.now.slide) { a.slide = { ...c.now.slide }; a.slideAt = m.t; a.basis = { s: c.s ?? a.basis?.s ?? 0, v: 0, a: 0, t: m.t }; } else a.slide = null;
    link.cars.set(c.net, a);
  }
  for (const net of m.gone ?? []) link.cars.delete(net);
  if (m.people) {
    const live = new Set();
    for (const p of m.people) {
      live.add(p.id);
      const was = link.people.get(p.id);
      link.people.set(p.id, { ...p, last: p.life === was?.life ? was.last : null, shown: p.life === was?.life ? was.shown : null, slideAt: p.slide ? m.t : null });
    }
    for (const id of link.people.keys()) if (!live.has(id)) link.people.delete(id);
  }
  if (typeof m.solid === "boolean") link.solid = m.solid;
}

/* ------------------------------------------------------------------ the world at a moment */

const slid = (sl, dt) => { for (let i = 0, n = Math.min(40, Math.round(dt / DT)); i < n; i++) sl = slideStep(sl); return sl; };
const DEG = Math.PI / 180;

/* The traffic and the other people as this phone draws them at the server's time `t`, `was` the world it drew a tick ago. */
export function worldAt(link, was, t) {
  const { course } = was, gone = Math.max(0, t - was.t), prev = new Map(was.actors.map((a) => [a.id, a])), actors = [], world = { ...was, t, tick: (was.tick ?? 0) + 1 };
  const stale = t < link.staleTill || t - (link.at ?? t) > STALE_S;
  for (const c of link.cars.values()) {
    if (!c.basis || !c.now?.route) continue;
    const id = c.who.id, own = link.mine.get(id);
    if (own) {   // a car this phone has just hit: its own wreck, as it saw it, until the server says so too
      if (c.now.crash || t - own.t > 3) link.mine.delete(id);
      else { actors.push(prev.get(id) ?? own.actor); continue; }
    }
    if (c.slide) { actors.push({ ...c.who, ...c.now, s: c.basis.s, v: 0, a: 0, slide: slid(c.slide, t - c.slideAt - DT) }); continue; }   // a tick short: enTick slides every wreck on by one while the run is over, and a tick of a wreck's slide is a hand's breadth while it is not
    const a = carryCar(course, { ...c.who, ...c.now, ...c.basis, t: undefined }, t - c.basis.t), b = prev.get(id);
    if (b && !b.crash) {
      if (c.fresh) {
        /* how far along the road it was going to be drawn from where the new word puts it */
        const p = poseOf(world, a), q = poseOf(world, { ...b, s: b.s + (b.v ?? 0) * gone }), h = p.rot * DEG, d = (q.x - p.x) * Math.cos(h) + (q.y - p.y) * Math.sin(h);
        c.ease = Math.abs(d) < SNAP ? d : 0;
      }
      if (c.ease) { c.ease = Math.abs(c.ease) < 0.01 ? 0 : c.ease * Math.exp(-gone / EASE_S); a.s = Math.max(0, Math.min(a.s + c.ease, course.at[a.k].layout.paths[a.route].length)); }
    }
    c.fresh = false;
    actors.push(a);
  }
  const mySoft = Math.max(link.soft, stale ? Infinity : -Infinity);
  for (const p of link.people.values()) {
    if (p.id === link.you || !p.here) continue;
    const who = { id: `person-${p.id}`, human: true, n: -1, kind: "car", name: p.name, carId: p.car, colour: CARS[p.car]?.colour, honkAt: p.honkAt, flashAt: p.flashAt };
    if (p.slide) { actors.push({ ...who, k: p.k, route: p.route, s: p.s, off: 0, psi: 0, v: 0, a: 0, crash: { t: p.slideAt }, slide: slid({ ...p.slide }, t - p.slideAt - DT), solid: false }); continue; }
    if (!p.last || p.last.life !== p.life) continue;
    const m = carryPerson(course, { ...p.last }, t - p.last.t), b = prev.get(who.id);
    const gap = { ...who, ...m, id: who.id, brakeLamp: (m.a ?? 0) < -0.6 || m.v < 0.1, blinker: m.signal, soft: Math.max(p.soft, mySoft), silent: t - p.last.t > STALE_S };
    if (b && !b.slide) {
      const q = poseOf(world, carryPerson(course, b, gone)), r = poseOf(world, gap), h = r.rot * DEG, dx = q.x - r.x, dy = q.y - r.y, along = dx * Math.cos(h) + dy * Math.sin(h), across = -dx * Math.sin(h) + dy * Math.cos(h);
      if (Math.abs(along) < SNAP && Math.abs(across) < 4) { const f = Math.exp(-gone / EASE_S); gap.s = Math.max(0, gap.s + along * f); gap.off += across * f; }
    }
    gap.solid = link.solid && !gap.silent && t >= gap.soft;
    actors.push(gap);
  }
  world.actors = actors;
  world.through = stale || t < link.soft;   // nothing can be hit while just put on the road, or while the traffic is a guess (sim/contact.js)
  return world;
}

/* ------------------------------------------------------------------ the run */

/* A fresh go, from the place the server gave (link.place), on the road already built. */
export function newRun(link, now) {
  const { es0, place } = link;
  const me = { ...es0.me, k: place.k, route: place.route, s: place.s, off: place.off, psi: place.psi, v: place.v };
  const t = serverNow(link, now) ?? place.t, moved = carryPerson(es0.world.course, me, Math.max(0, Math.min(2, t - place.t)));
  link.place = null; link.mine.clear();
  const world = { ...es0.world, t, actors: [] }, run = { ...es0, me: moved, world: { ...world, actors: [moved] }, t0: t, together: link, dist: 0, end: null };
  run.world = { ...worldAt(link, run.world, t), }; run.world.actors = [...run.world.actors, moved];
  return run;
}

/* ONE TICK, in enTick's place (HighwayRun.js `tick`). `now`: the phone's steady clock, s. */
export function togetherTick(link, es, inp, now) {
  if (now - link.pingAt >= PING_EVERY) { link.pingAt = now; say(link, { ping: now }); }
  /* put somewhere new by the server: back after a silence */
  if (link.place && !es.end) { const fresh = newRun(link, now); es = { ...es, me: { ...fresh.me, signal: null }, world: fresh.world }; }
  const t = es.world.t, aim = serverNow(link, now) ?? t + DT, err = aim - (t + DT);
  const next = Math.abs(err) > 0.5 ? aim : t + DT + Math.max(-SLEW, Math.min(SLEW, err));   // a phone that was asleep comes straight back to now
  const stepWorld = (w) => { const out = worldAt(link, w, next); out.actors = [...out.actors, ...w.actors.filter((a) => a.player)]; return out; };
  if (es.end) return { ...enTick({ ...es, stepWorld }, inp), stepWorld: undefined };
  const jumped = next - t > DT + SLEW + 1e-6 ? next - t - DT : 0;
  if (jumped) { es = { ...es, me: carryPerson(es.world.course, es.me, Math.min(jumped, 2)) }; link.soft = Math.max(link.soft, next + GUESS_S); }
  let to = enTick({ ...es, stepWorld }, inp);
  to = { ...to, stepWorld: undefined };
  const m = to.me;
  if (inp.horn && m.honkAt === t) say(link, { honk: m.honkTo ?? null });
  if (to.end) {
    if (to.end.why === "contact") {
      const cars = to.world.actors.filter((a) => a.crash?.with === "player" && a.slide);
      for (const a of cars) link.mine.set(a.id, { t: to.world.t, actor: a });
      say(link, { crash: { me: m.slide ?? null, cars: cars.map((a) => ({ id: a.id, slide: a.slide })) }, life: link.life });
    } else say(link, { out: true, life: link.life });
    return to;
  }
  link.ticks = (link.ticks ?? 0) + 1;
  if (link.ticks % SEND_EVERY === 0) { const b = packMe(link.table, { ...m, t: to.world.t, life: link.life ?? 0 }); link.bytes.out += b.byteLength; link.send(b); }
  return to;
}
