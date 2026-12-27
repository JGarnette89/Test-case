/* =====================================================================
   ONE HIGHWAY, SEVERAL PEOPLE (the two-phone proof; Jay, 26 December 2026: "It'd have to be one world, shared traffic to be truly community focused", "every car is an actual person", "Build the proof").

   THE SERVER'S HALF, pure: no sockets, no clock, no files, so a check runs it in Node and the same code runs behind whatever carries the messages (server/). It steps the game's own traffic (sim/crossing.js `step`) once for
   everybody. Each phone drives its own car and sends where it is; here every person is written into the world as the player always was (sim/drive.js withDriver), so the traffic sees, follows and makes room for all of them.

     A PERSON'S CAR IS THEIRS. Nothing here moves it but their own messages, carried forward to now (carry.js). Nothing heard for LOST_S: the car leaves the road, and they are put back beside the others when they are heard again.
     WHAT YOU SEE COUNTS. A phone says what it hit, and the car it hit is wrecked here, for everybody, where that phone saw it.
     PEOPLE DO NOT END EACH OTHER'S DRIVE. Solid, two cars bump (sim/contact.js `human`); with the switch off they pass through. Either way it is each phone's own car that answers.

   Clear weather, daytime, one road, no exits to other roads, no racers, no plows: the proof is about the traffic. Numbers [invented, for Jay] unless marked.
   ===================================================================== */
import { newEndless, levelOf, sectionNow, WINDOW_BEHIND } from "../game/endless.js";
import { lanesOfSection } from "../game/sections.js";
import { CARS, DEFAULT_CAR } from "../game/cars.js";
import { lowSightFor } from "../game/lowcam.js";
import { step, DT, poseOf, lampOnsetOf } from "../sim/crossing.js";
import { withDriver, routeForSignal } from "../sim/drive.js";
import { slideWrecks } from "../sim/wreck.js";
import { placesBy } from "../sim/shaping.js";
import { limitAt } from "../sim/graph.js";
import { pathTable, packTraffic } from "./wire.js";
import { carryPerson } from "./carry.js";

export const ROAD = 5;          // the road's code: the seed the lap is drawn from. 3 to 7 lanes, the widest of the first six [M]
export const WAVE = 4;          // how busy and how good the drivers are: the game's own fourth wave, all drive long
export const LOST_S = 4;        // s without a word before a person's car leaves the road
export const GRACE_S = 3;       // s after being put on the road in which a person passes through people and traffic alike
export const REACH = 700;       // m from a person that they are told of: past the haze of the slowest car's view and the placing distance
export const MOST = 8;          // people in a room: the proof is for two
const FILL_S = 20;              // s of traffic run before the first person drives, so the road is full when they arrive
const NEAR_M = 150, FAR_EVERY = 4;   // a car nearer than this is told of every tick; a farther one every fourth, by turns (it moves as it was in between), or when there is something new to say of it
const SLIDE_EVERY = 5;          // ticks between two words on a wreck still sliding; the phone slides it on between them
const APART = { along: 16, across: 2.7 };   // m clear of every car where somebody is put

/* What the seed makes, the same at both ends: the course, and a car standing at the start (the phone's half builds this too, client.js). */
export const roadOf = (seed, car = DEFAULT_CAR, preroll = 0) => newEndless(seed, { car, sections: true, vary: true, preroll, keep: true, pace: true, cond: { time: "day", season: "summer", weather: "clear" } });

export function newRoom({ seed = ROAD, fill = FILL_S } = {}) {
  const es = roadOf(seed, DEFAULT_CAR, fill), sight = Math.max(...Object.keys(CARS).map((id) => lowSightFor(id, null)));
  const L = levelOf(WAVE);
  const world = { ...es.world, people: true, skill: L.skill, trucks: L.trucks, shapeSight: sight, shapeAhead: Math.max(L.ahead, sight + 150), shapeBehind: Math.max(WINDOW_BEHIND, sight + 100), actors: es.world.actors.filter((a) => !a.player) };
  return { seed, es, world, start: es.me, table: pathTable(world.course), people: new Map(), nets: new Map(), nextNet: 1, nextId: 1, solid: true, news: [], tick: 0 };
}

const onRoad = (p) => p.here && !p.slide;
const byId = (room, id) => room.people.get(id);
const wantAt = (room, p) => levelOf(WAVE, lanesOfSection(sectionNow(room.world, p.last), room.es.lay) ?? 5).target;

/* ------------------------------------------------------------------ people coming and going */

const cleanName = (s) => String(s ?? "").replace(/[^\p{L}\p{N} _.'-]/gu, "").trim().slice(0, 12) || "Driver";
/* Somebody arrives, or comes back on a new connection (`key`, the phone's own secret for this visit): the person, or null with the room full. */
export function join(room, { name, car, key } = {}) {
  for (const p of room.people.values()) if (key && p.key === key) { p.sent = new Map(); p.told = null; return p; }
  if (room.people.size >= MOST) return null;
  let id = 1; while (room.people.has(id)) id++;
  const p = { id, key, name: cleanName(name), car: CARS[car] && !CARS[car].rig ? car : DEFAULT_CAR, life: 0, here: false, last: null, slide: null, soft: 0, heard: -Infinity, sent: new Map(), told: null, honk: null, flash: null, lamp: null };
  room.people.set(id, p);
  return p;
}
export function leave(room, p) { room.people.delete(p.id); }

/* WHERE SOMEBODY IS PUT: beside whoever is driving, a little behind if there is room, in another lane; past a wreck, the other's or one's own; the start of the road with nobody on it. At the speed of who they join, held to
   the traffic's there. The word goes back to the phone (`place`), which drives from it; until its first message with this `life`, the car stands as said. */
const NEAR = [-25, -35, -45, -60, 25, 35, 45, 60, -80, 80, -110, 110], PAST = [70, 90, 110, 140, 170, 200], FROM_START = [0, 25, 50, 75, 100, 130, 160, 200, 250, 300];
export function place(room, p) {
  const { world } = room, others = [...room.people.values()].filter((q) => q !== p), driving = others.find(onRoad), wreck = others.find((q) => q.here) ?? (p.last ? p : null);
  const from = driving?.last ?? wreck?.last ?? room.start, tries = driving ? NEAR : wreck ? PAST : FROM_START, posted = limitAt(world.course, from) ?? 27.8;
  let best = null;
  for (const d of tries) {
    for (const { lane, own, spot } of placesBy(world.course, from, d)) {
      const route = spot.route ?? routeForSignal(world.course.at[spot.k].layout, spot.side, null);
      const me = { ...room.start, slide: undefined, k: spot.k, route, s: spot.s, off: 0, psi: 0, v: driving ? driving.last.v : posted * 0.95 };
      const gap = roomFor(world, me, p.id);
      if (!gap) continue;
      const v = Math.max(8, Math.min(me.v, gap.ahead < 60 ? gap.v + gap.ahead / 20 : Infinity)), score = (own && driving ? 1 : 0) + (gap.ahead < 40 ? 1 : 0) + Math.abs(v - me.v) / 10;
      if (!best || score < best.score - 1e-9) best = { score, me: { ...me, v }, lane };
    }
    if (best && best.score < 1) break;
  }
  const me = best?.me ?? { ...room.start, v: posted * 0.95 };
  p.life = (p.life + 1) & 0xffff; p.slide = null; p.here = true; p.soft = world.t + GRACE_S; p.heard = world.t; p.lamp = null;
  p.last = { k: me.k, route: me.route, s: me.s, off: 0, psi: 0, v: me.v, a: 0, psiDot: 0, slip: 0, slipDot: 0, signal: null, t: world.t, life: p.life };
  room.news.push(p.id);
  return { place: { ...p.last, soft: p.soft } };
}
/* Whether a car fits there: null, or the nearest thing ahead in that strip of road and its speed. */
function roomFor(world, me, id) {
  const p = poseOf(world, { ...me, player: true }), h = (p.rot * Math.PI) / 180, cx = Math.cos(h), cy = Math.sin(h);
  let ahead = Infinity, v = me.v;
  for (const a of world.actors) {
    if (a.id === `person-${id}`) continue;
    const q = poseOf(world, a), dx = q.x - p.x, dy = q.y - p.y;
    if (Math.abs(dx) > 200 || Math.abs(dy) > 200) continue;
    const along = dx * cx + dy * cy, across = Math.abs(dy * cx - dx * cy);
    if (across > APART.across) continue;
    if (Math.abs(along) < APART.along + (q.length - 4.5) / 2) return null;
    if (along < 0 && -along < APART.along + Math.max(0, (a.v ?? 0) - me.v) * 3) return null;
    if (along > 0 && along < ahead) { ahead = along; v = a.v ?? 0; }
  }
  return { ahead, v };
}

/* ------------------------------------------------------------------ what a phone says */

const ok = (...xs) => xs.every((x) => Number.isFinite(x));
/* Its own car, several times a second. Out of its time, from an earlier go or past the end of anything real, it is dropped. */
export function hear(room, p, m) {
  if (m.life !== p.life || !p.last || !ok(m.t, m.s, m.off, m.psi, m.v, m.a, m.psiDot, m.slip, m.slipDot)) return false;
  if (p.slide || m.t <= p.last.t && p.last.told) return false;
  if (Math.abs(m.t - room.world.t) > LOST_S || Math.abs(m.off) > 40 || m.v < 0 || m.v > 130) return false;
  p.heard = room.world.t;
  if (!p.here) return false;   // it had left the road: the next word to it is a new place (tickRoom)
  p.last = { ...m, told: true };
  return true;
}
/* Everything else it says: { solid }, { honk: carId or null }, { flash }, { crash }, { out }, { again }. Returns what to answer, or null. */
export function say(room, p, msg) {
  if (!msg || typeof msg !== "object") return null;
  if (typeof msg.solid === "boolean") { room.solid = msg.solid; return null; }
  if ("honk" in msg) { p.honk = { at: room.world.t, to: typeof msg.honk === "string" ? msg.honk : null }; return null; }
  if (msg.flash) { p.flash = room.world.t; return null; }
  if (msg.crash && msg.life === p.life) { crashed(room, p, msg.crash); return null; }
  if (msg.out && msg.life === p.life) { p.here = false; return null; }
  if (msg.again) return place(room, p);
  return null;
}
const slideOf = (x) => (x && ok(x.x, x.y, x.rot, x.vx, x.vy, x.w) ? { x: x.x, y: x.y, z: x.z ?? 0, rot: x.rot, length: x.length ?? 4.5, width: x.width ?? 1.8, height: x.height ?? 1.5, vx: x.vx, vy: x.vy, w: x.w, age: x.age ?? 0, h0: x.h0 ?? x.rot } : null);
/* A PERSON HIT SOMETHING: their car is a wreck, and so is each car they hit, sliding as their phone saw it. */
function crashed(room, p, { me, cars }) {
  const { world } = room, sl = slideOf(me), at = new Map((Array.isArray(cars) ? cars : []).slice(0, 6).map((c) => [c?.id, slideOf(c?.slide)]));
  if (sl) { p.slide = { ...sl, t0: world.t, s0: p.last.s, k0: p.last.k, route0: p.last.route, v0: p.last.v }; p.last = { ...p.last, v: 0, a: 0 }; }
  const fresh = [];
  const actors = world.actors.map((a) => {
    const s2 = at.get(a.id);
    if (a.player || a.crash || !s2) return a;
    fresh.push({ t: world.t, a: `person-${p.id}`, b: a.id, at: { x: s2.x, y: s2.y } });
    return { ...a, v: 0, a: 0, crash: { t: world.t, with: `person-${p.id}`, at: { x: s2.x, y: s2.y }, speed: a.v }, slide: { ...s2, t0: world.t, s0: a.s, k0: a.k, route0: a.route, v0: a.v } };
  });
  if (fresh.length) room.world = { ...world, actors, crashes: [...(world.crashes ?? []), ...fresh].slice(-50) };
}

/* ------------------------------------------------------------------ the tick */

const actorOf = (room, p, t) => ({ ...room.start, ...carryPerson(room.world.course, p.last, t - p.last.t), id: `person-${p.id}`, player: true, want: p.want, signalAt: p.signalAt, honkAt: p.honk?.at ?? null, honkTo: p.honk?.to ?? null, lampOnset: p.lamp, slide: p.slide ?? undefined });

/* One tick of everybody's world. Returns the words to send at once, [{ to: person, msg }]. */
export function tickRoom(room) {
  const t = room.world.t, out = [];
  let world = room.world, folk = [];
  for (const p of room.people.values()) {
    if (p.here && !p.slide && t - p.heard > LOST_S) p.here = false;
    else if (!p.here && p.last && !p.slide && t - p.heard < DT * 1.5 && p.heard > -Infinity && p.back !== p.heard) { p.back = p.heard; out.push({ to: p, msg: place(room, p) }); }   // heard again after a silence
    if (!p.here) continue;
    p.want = wantAt(room, p);
    if (p.last.signal !== p.sig) { p.sig = p.last.signal; p.signalAt = t; }
    p.lamp = lampOnsetOf({ lampOnset: p.lamp }, (p.last.a ?? 0) < -0.6, p.last.v, p.last.v, t);
    folk.push(...withDriver({ ...world, actors: [] }, actorOf(room, p, t)).actors);
  }
  const before = { ...world, target: Math.max(0, ...[...room.people.values()].filter((p) => p.here).map((p) => p.want ?? 0)), actors: [...world.actors.filter((a) => !a.player), ...folk] };
  world = slideWrecks(before, step(before));
  for (const a of world.actors) if (a.player && a.slide) { const p = byId(room, Number(a.id.slice(7))); if (p) { p.slide = a.slide; p.last = { ...p.last, s: a.s }; } }
  room.world = world; room.tick++;
  return out;
}

/* ------------------------------------------------------------------ what a phone is told */

/* Who a car is, said once; what it is doing, said when it changes. The fields a phone needs to put it where the server has it (crossing.js poseOf) and to draw it (MapRoad actorsOf), nothing of how it decides. */
const WHO = ["id", "n", "kind", "colour", "look", "dims", "weave", "weavePhase", "ratings", "notices"], NOW = ["k", "route", "lc", "brakeLamp", "blinker", "crash", "honkAt", "honkTo", "hornAt", "hornDone"];
const pick = (a, keys) => { const o = {}; for (const f of keys) if (a[f] != null && a[f] !== false) o[f] = a[f]; return o; };
const slimLc = (lc) => (lc ? { t0: lc.t0, T: lc.T, L0: lc.L0, ov: lc.ov, ...(lc.abort ? { abort: lc.abort } : {}), ...(lc.horn ? { horn: lc.horn } : {}) } : undefined);
const round = (x) => (typeof x === "number" ? Math.round(x * 1e4) / 1e4 : x);
const slimSlide = (sl) => Object.fromEntries(["x", "y", "z", "rot", "length", "width", "height", "vx", "vy", "w", "age", "h0"].map((f) => [f, round(sl[f] ?? 0)]));
const still = (sl) => !sl.vx && !sl.vy && !sl.w;
/* `mark`: what must be equal for there to be nothing new to say. Worked out once a tick for everybody. */
function marksOf(room) {
  const m = new Map();
  for (const a of room.world.actors) if (!a.player) m.set(a, `${a.k}|${a.route}|${a.lc ? `${a.lc.t0},${a.lc.T},${a.lc.L0},${!!a.lc.abort}` : ""}|${a.brakeLamp ? 1 : 0}|${a.blinker ?? ""}|${a.crash?.t ?? ""}|${a.honkAt ?? ""}|${a.hornAt ?? ""}|${a.hornDone ?? ""}|${a.slide ? (still(a.slide) ? "still" : Math.floor(room.tick / SLIDE_EVERY)) : ""}`);
  return m;
}
const carNow = (a) => ({ ...pick(a, NOW), ...(a.lc ? { lc: slimLc(a.lc) } : {}), ...(a.crash ? { crash: { t: a.crash.t, with: a.crash.with } } : {}), ...(a.slide ? { slide: slimSlide(a.slide) } : {}) });
const personNow = (room, p) => ({ id: p.id, name: p.name, car: p.car, here: p.here, life: p.life, soft: p.soft, honkAt: p.honk?.at ?? null, flashAt: p.flash ?? null, ...(p.slide ? { slide: slimSlide(p.slide), k: p.last.k, route: p.last.route, s: p.last.s } : {}) });

/* This tick for every person: [{ to, json (or null), bytes }], the JSON first. */
export function wordsFor(room, to = [...room.people.values()]) {
  const { world, table } = room, marks = marksOf(room), all = [...room.people.values()], poses = new Map([...marks.keys()].map((a) => [a, poseOf(world, a)]));
  for (const a of marks.keys()) if (!room.nets.has(a.id)) { room.nets.set(a.id, room.nextNet); room.nextNet = (room.nextNet % 65535) + 1; }
  if (room.nets.size > 400) { const live = new Set([...marks.keys()].map((a) => a.id)); for (const id of room.nets.keys()) if (!live.has(id)) room.nets.delete(id); }
  const folk = JSON.stringify(all.map((p) => { const { slide, ...rest } = personNow(room, p); return { ...rest, ...(slide ? { wreck: still(p.slide) ? "still" : Math.floor(room.tick / SLIDE_EVERY) } : {}) }; }));
  return to.map((p) => {
    const at = p.last ? poseOf(world, actorOf(room, p, world.t)) : null, cars = [], fresh = [], seen = new Set();
    if (at) for (const [a, mark] of marks) {
      const q = poses.get(a);
      const off = Math.hypot(q.x - at.x, q.y - at.y);
      if (off > REACH) continue;
      const net = room.nets.get(a.id), was = p.sent.get(net); seen.add(net);
      if (!a.slide && (off < NEAR_M || was !== mark || (net + room.tick) % FAR_EVERY === 0)) cars.push({ net, s: a.s, v: a.v, a: a.a });
      if (was === mark) continue;
      fresh.push({ net, ...(was == null ? { who: pick(a, WHO) } : {}), now: carNow(a), ...(a.slide ? { s: round(a.s) } : {}) });
      p.sent.set(net, mark);
    }
    const gone = [];
    for (const net of p.sent.keys()) if (!seen.has(net)) { gone.push(net); p.sent.delete(net); }
    const people = p.told !== folk || p.toldSolid !== room.solid;
    if (people) { p.told = folk; p.toldSolid = room.solid; }
    const json = fresh.length || gone.length || people ? JSON.stringify({ t: world.t, ...(fresh.length ? { cars: fresh } : {}), ...(gone.length ? { gone } : {}), ...(people ? { people: all.map((q) => personNow(room, q)), solid: room.solid } : {}) }) : null;
    return { to: p, json, bytes: packTraffic(table, world.t, cars.slice(0, 255), all.filter((q) => q !== p && onRoad(q)).map((q) => ({ ...q.last, id: q.id }))) };
  });
}
/* The answer to somebody's first word. */
export const welcome = (room, p) => ({ welcome: { you: p.id, seed: room.seed, t: room.world.t, car: p.car } });
