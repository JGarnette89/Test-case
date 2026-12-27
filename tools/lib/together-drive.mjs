/* TWO PHONES AND A SERVER WITH NO NETWORK (the two-phone proof): the room, any number of phones, each on its own clock, and a line between them that is late, uneven and drops out as asked. One steady clock runs all of it, so what
   each phone draws can be set against what the server has and against the other phone at the same moment. The line keeps its order, as a real one does: a message held up holds up those behind it. */
import { rng } from "../../src/core/rng.js";
import { DT, poseOf } from "../../src/sim/crossing.js";
import { newRoom, join, leave, hear, say as saying, tickRoom, wordsFor, welcome, place } from "../../src/together/room.js";
import { newLink, hello, receive, newRun, togetherTick } from "../../src/together/client.js";
import { unpack } from "../../src/together/wire.js";
import { carryCar, carryPerson } from "../../src/together/carry.js";
import { swimmer } from "./endless-drive.mjs";

export const LINES = {
  perfect: { one: 0, jitter: 0 },
  wifi: { one: 0.015, jitter: 0.01 },
  home: { one: 0.03, jitter: 0.015 },
  phone: { one: 0.045, jitter: 0.04, spike: 0.02, by: 0.15 },          // one way; one message in 50 up to 0.15 s later
  rough: { one: 0.09, jitter: 0.08, spike: 0.04, by: 0.35 },
};
/* `phones`: [{ line, car, policy(es), clock (s its clock is off), phase (s its ticks are off), drops: [[from, to]] }] */
export function session({ phones, secs = 60, seed = 1, fill = 20, hook = null, room = newRoom({ fill }), again = true }) {
  const rand = rng(seed * 7919 + 3), queue = [];
  let now = 0, order = 0;
  const post = (ph, dir, data) => {
    const L = ph.line, hold = (ph.drops ?? []).find(([a, b]) => now >= a && now < b);
    let at = now + L.one + rand() * L.jitter + (L.spike && rand() < L.spike ? rand() * L.by : 0);
    if (hold) at = Math.max(at, hold[1] + L.one);
    at = Math.max(at, ph[dir] ?? 0); ph[dir] = at;
    queue.push({ at, order: order++, ph, dir, data: typeof data === "string" ? data : data.slice(0) });
  };
  const toPhone = (p, data) => { const ph = list.find((q) => q.who === p); if (ph) post(ph, "down", data); };
  const list = phones.map((o, i) => ({ policy: swimmer({}), clock: 100 + 13.7 * i, phase: 0.017 * i, joinAt: 0, ...o, line: typeof o.line === "string" ? LINES[o.line] : o.line, i, crashes: 0, runs: 0 }));
  for (const ph of list) { ph.link = newLink({ send: (d) => post(ph, "up", d), name: `Phone ${ph.i + 1}`, car: ph.car ?? "fastback", key: `k${ph.i}` }); ph.next = ph.joinAt + ph.phase; }
  const serve = (ph, data) => {
    if (typeof data !== "string") { const m = unpack(room.table, data); if (ph.who && m) hear(room, ph.who, m.me); return; }
    const m = JSON.parse(data);
    if (m.hello) { ph.who = join(room, m.hello); toPhone(ph.who, JSON.stringify(welcome(room, ph.who))); toPhone(ph.who, JSON.stringify(place(room, ph.who))); return; }
    if (m.ping != null) { toPhone(ph.who, JSON.stringify({ pong: [m.ping, room.world.t + (now - lastTick)] })); return; }
    const back = saying(room, ph.who, m); if (back) toPhone(ph.who, JSON.stringify(back));
  };
  let lastTick = 0, tickAt = DT;
  const ms = [];
  while (now < secs) {
    const nextQ = queue.length ? Math.min(...queue.map((q) => q.at)) : Infinity, nextP = Math.min(...list.map((p) => p.next));
    now = Math.min(nextQ, nextP, tickAt);
    if (now >= secs) break;
    if (nextQ <= now) {
      const due = queue.filter((q) => q.at <= now).sort((a, b) => a.at - b.at || a.order - b.order);
      for (const q of due) { queue.splice(queue.indexOf(q), 1); if (q.dir === "up") serve(q.ph, q.data); else receive(q.ph.link, q.data, now + q.ph.clock); }
    }
    if (tickAt <= now) {
      const t0 = performance.now();
      if (room.people.size) { for (const { to, msg } of tickRoom(room)) toPhone(to, JSON.stringify(msg)); for (const w of wordsFor(room)) { if (w.json) toPhone(w.to, w.json); toPhone(w.to, w.bytes); } }
      ms.push(performance.now() - t0);
      lastTick = now; tickAt += DT;
      hook?.({ room, list, now, when: "server" });
    }
    for (const ph of list) if (ph.next <= now) {
      ph.next += DT;
      if (!ph.hello) { ph.hello = true; hello(ph.link); continue; }
      const c = now + ph.clock;
      if (!ph.es) { if (ph.link.place && ph.link.es0) { ph.es = newRun(ph.link, c); ph.runs++; } else continue; }
      if (ph.es.end) {
        if (ph.endAt == null) { ph.endAt = now; ph.crashes++; (ph.ends ??= []).push({ at: now, why: ph.es.end.why }); }
        if (again && now - ph.endAt > 2 && !ph.asked) { ph.asked = true; ph.link.send(JSON.stringify({ again: true })); }
        if (ph.asked && ph.link.place) { ph.es = newRun(ph.link, c); ph.asked = false; ph.endAt = null; ph.runs++; }
        else { ph.es = togetherTick(ph.link, ph.es, { steer: 0, slider: -1, signal: null }, c); continue; }
      }
      ph.es = togetherTick(ph.link, ph.es, ph.policy(ph.es, now), c);
      hook?.({ room, list, now, when: "phone", ph });
    }
  }
  for (const ph of list) if (ph.who) leave(room, ph.who);
  return { room, list, ms };
}

/* Where the two phones and the server have the same car at the same moment: m apart, along and across, for each car both can see. */
export function apart(worldA, worldB, id, near = null) {
  const a = worldA.actors.find((x) => x.id === id), b = worldB.actors.find((x) => x.id === id);
  if (!a || !b || a.crash || b.crash) return null;
  const dt = worldA.t - worldB.t, c = worldA.course;
  const on = (x, d) => (d > 0 ? (x.human || x.player ? carryPerson(c, x, d) : carryCar(c, x, d)) : x);
  const w = { ...worldA, t: Math.max(worldA.t, worldB.t) }, p = poseOf(w, on(a, -dt)), q = poseOf(w, on(b, dt));
  if (near && Math.hypot(p.x - near.x, p.y - near.y) > near.within) return null;
  const h = (p.rot * Math.PI) / 180, dx = q.x - p.x, dy = q.y - p.y;
  return { along: Math.abs(dx * Math.cos(h) + dy * Math.sin(h)), across: Math.abs(-dx * Math.sin(h) + dy * Math.cos(h)), d: Math.hypot(dx, dy) };
}
