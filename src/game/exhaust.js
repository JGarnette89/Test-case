/* =====================================================================
   THE EXHAUST, TAKEN OFF AND FITTED BY HAND (Jay, 26 December 2026: "I think we target car guys who are active in the Internet who want to tune up these cars ... Really let people change the
   exhaust themselves, detailed models and then get into a good traffic/driving sim after"). What an exhaust is made of, what holds it on, what may be done next, and what a finished one does to the
   car's numbers and its note. Pure data and arithmetic, no React and no three (tools/verify-exhaust.mjs); the pictures are three/exhaustparts.js and three/lift.js, the hands Workbench.jsx.

   A SYSTEM is three SECTIONS, front to back: the header on the engine, the mid pipe under the floor, the muffler at the tail. Each has the part the car came with and two to swap in.
   THE JOINTS are the rule, not a script of steps: a section comes down when every fastener that touches it is undone, and a fastener can be done up only when everything it joins is in place. So a muffler can be
   changed alone, a whole system from either end, and nothing asks for a step a real car would not.
   EVERY CAR (Jay, 27 December: "Exhausts on every car", after the Kestrel's): the same three sections and the same eleven fasteners on each, so the work is the same length on any of them; where they are and what they look like follows from the
   car's engine and where it sits (chassis.js). The stock system changes nothing: the car and its sound are cars.js's and sound.js's own.
   ===================================================================== */
import { deriveCar, downOf, t100Of } from "./cars.js";
import { CHASSIS, MOTORS, twoPipes } from "./chassis.js";

export const EXHAUST_KEY = "yourturn.exhaust";   // { [car id]: { header, mid, muffler } }, through src/storage.js; a car on its stock system is not in it
export const EXHAUST_CARS = Object.freeze(Object.keys(CHASSIS));
export const hasExhaust = (id) => EXHAUST_CARS.includes(id);

export const SECTIONS = Object.freeze(["header", "mid", "muffler"]);
export const SECTION_NAMES = Object.freeze({ header: "Header", mid: "Mid pipe", muffler: "Muffler" });

/* THE PARTS. `flow` is the share of EXHAUST_GAIN the part brings (the three best add to 1). The note: `loud` scales the engine's level, `bright` opens its filter, `rasp` hardens each firing's ring, `pops` the crackle on a
   lift, `boom` the can's own low resonance, in dB at `hz`, and
   `body` what the pipe rings at, [Hz, Q, dB] each, up where a phone's speaker plays (Jay, 27 December: "Does it actually change the sound?": it did by 1 to 4 dB, mostly under 200 Hz, which a phone does not play). Every number [invented, for Jay]: his ear rules.
   `price` in game credits (Jay, 26 December: "Buy one by one"): a muffler first, under a street part's price, and a whole race system a little under one race part (parts.js GRADE_PRICE) [invented, for Jay]. The car's own parts cost nothing. */
const part = (id, section, name, say, flow, price, note = {}) => Object.freeze({ id, section, name, say, flow, price, note: Object.freeze({ loud: 1, bright: 1, rasp: 1, pops: 1, boom: 0, ...note }) });
export const PIPES = Object.freeze([
  part("header-stock", "header", "Cast manifold", "What the factory fitted: heavy iron, short ports.", 0, 0),
  part("header-421", "header", "4-2-1 header", "Long stainless tubes that pair up. Better pull and a smoother note.", 0.28, 700, { loud: 1.32, bright: 1.15, rasp: 1.04, body: [[950, 1.1, 10]] }),
  part("header-41", "header", "4-1 race header", "Four equal tubes into one collector. Best at the top, with a hard edge.", 0.4, 1500, { loud: 1.75, bright: 1.35, rasp: 1.2, pops: 1.25, body: [[1900, 1.1, 11]] }),
  part("mid-stock", "mid", "Stock mid pipe", "Narrow pipe, catalytic converter and a resonator.", 0, 0),
  part("mid-sport", "mid", "Sport mid pipe", "Wider pipe, a free-flowing cat and a slim resonator.", 0.2, 300, { loud: 1.28, bright: 1.18, pops: 1.4, body: [[600, 1, 10]] }),
  part("mid-straight", "mid", "Straight pipe", "No cat and no resonator, for the track. It pops and crackles.", 0.3, 600, { loud: 1.95, bright: 1.45, rasp: 1.12, pops: 2.4, body: [[2700, 0.9, 10]] }),
  part("muffler-stock", "muffler", "Stock muffler", "A big quiet can with a small tip.", 0, 0),
  part("muffler-twin", "muffler", "Twin-tip muffler", "Polished oval can, two rolled tips. Deeper, and fine to live with.", 0.2, 400, { loud: 1.55, bright: 1.15, pops: 1.2, boom: 4, hz: 150, body: [[430, 1.1, 10]] }),
  part("muffler-can", "muffler", "Titanium big can", "Straight through, with a burnt blue tip. Loud.", 0.3, 900, { loud: 1.75, bright: 1.4, rasp: 1.08, pops: 1.8, boom: 4, hz: 115, body: [[820, 1.2, 11]] }),
]);
export const PIPE = Object.freeze(Object.fromEntries(PIPES.map((p) => [p.id, p])));
export const pipesOf = (section) => PIPES.filter((p) => p.section === section);
export const STOCK_SYSTEM = Object.freeze({ header: "header-stock", mid: "mid-stock", muffler: "muffler-stock" });
export const isStockSystem = (s) => !s || SECTIONS.every((k) => s[k] === STOCK_SYSTEM[k]);
/* A stored system, cleaned: a missing or unknown part is the stock one. */
export const cleanSystem = (s) => Object.fromEntries(SECTIONS.map((k) => [k, PIPE[s?.[k]]?.section === k ? s[k] : STOCK_SYSTEM[k]]));
export function cleanExhausts(v, owned = null) {
  const out = {};
  if (v && typeof v === "object") for (const id of EXHAUST_CARS) { const c = cleanSystem(v[id]), mine = owned && pipesFor(owned, id), s = owned ? Object.fromEntries(SECTIONS.map((k) => [k, hasPipe(mine, c[k]) ? c[k] : STOCK_SYSTEM[k]])) : c; if (!isStockSystem(s)) out[id] = s; }
  return out;
}

/* WHAT A PART IS ON A CAR: the same nine parts, named and worded for the engine they go on (`pipeOn(car id, part id)`: the part with that car's name and words). */
const NAMES = {
  two: { "header-stock": ["Cast manifolds", "What the factory fitted: heavy iron, one a bank."], "header-421": ["Shorty headers", "Short stainless tubes, one set a bank. Better pull and a smoother note."], "header-41": ["Long-tube headers", "Long equal tubes into a collector a side. Best at the top, with a hard edge."],
    "mid-stock": ["Stock mid pipes", "Two narrow pipes, a converter and a resonator in each."], "mid-sport": ["Sport X-pipe", "Wider pipes that meet in the middle, with free-flowing cats."], "mid-straight": ["Straight X-pipe", "No cats and no resonators, for the track. It pops and crackles."],
    "muffler-stock": ["Stock mufflers", "Two big quiet cans with small tips."], "muffler-twin": ["Twin-tip mufflers", "Polished oval cans, two rolled tips on each. Deeper, and fine to live with."], "muffler-can": ["Titanium big cans", "Straight through, with burnt blue tips. Loud."] },
  turbo: { "header-stock": ["Cast turbo manifold", "What the factory fitted: heavy iron, with the turbo hung on it."], "header-421": ["Tubular turbo manifold", "Stainless tubes to the same turbo. Better pull and a smoother note."], "header-41": ["Race turbo kit", "Equal tubes to a bigger turbo. Best at the top, with a hard edge."] },
  short: { "mid-sport": ["Sport mid pipes", "Wider pipes with small free-flowing cats."], "mid-straight": ["Straight pipes", "No cats, for the track. It pops and crackles."] },
  cross: { "muffler-stock": ["Stock muffler", "One big quiet can across the tail."], "muffler-twin": ["Sport muffler", "A polished can across the tail with rolled tips. Deeper, and fine to live with."], "muffler-can": ["Titanium race can", "Straight through, with burnt blue tips. Loud."] },
  side: { "muffler-stock": ["Stock side pipes", "Chrome pipes along the sills."], "muffler-twin": ["Twin-tip side pipes", "Polished cans, two tips on each side. Deeper, and fine to live with."], "muffler-can": ["Titanium side pipes", "Straight through, with burnt blue tips. Loud."] },
  boxer: { "header-421": ["Unequal-length header", "Tubular, but each side its own length: it keeps the flat four's rumble."], "header-41": ["Equal-length race header", "Every tube the same length, to a bigger turbo. The rumble goes, the top end comes."] },
};
const named = new Map();
export function pipeOn(carId, id) {
  const c = CHASSIS[carId], key = `${carId}:${id}`; if (!c || !PIPE[id]) return PIPE[id]; if (named.has(key)) return named.get(key);
  const w = { ...(twoPipes(carId) ? NAMES.two : {}), ...(["mid", "rear"].includes(c.sits) || c.out === "side" ? NAMES.short : {}), ...(c.out === "cross" ? NAMES.cross : c.out === "side" ? NAMES.side : {}), ...(c.air && c.air !== "blower" ? NAMES.turbo : {}), ...(c.motor === "f4" ? NAMES.boxer : {}) }[id];
  const p = w ? Object.freeze({ ...PIPE[id], name: c.air === "twin" && w === NAMES.turbo[id] ? w[0].replace("manifold", "manifolds") : w[0], say: w[1].replace("the turbo hung on it", c.air === "twin" ? "a turbo hung on each" : "the turbo hung on it").replace(/(the same|a bigger) turbo/, (m, a) => (c.air === "twin" ? `${a === "the same" ? "the same two" : "two bigger"} turbos` : m)) }) : PIPE[id];
  named.set(key, p); return p;
}

/* WHAT THE PLAYER HAS BOUGHT, one part at a time in the parts shop, each for the car it is made to fit [invented, for Jay: a header for a V8 does not go on a four]: `owned` is { [car id]: [part id] }, a car's own list `pipesFor` it. A car's own parts
   are always there. Before every car had its exhaust the store was one list, the Kestrel's; it is read as that. */
export const PIPES_KEY = "yourturn.pipes";   // { [car id]: [part id] }, through src/storage.js
export const SOLD = Object.freeze(PIPES.filter((p) => p.price > 0));
const cleanList = (v) => (Array.isArray(v) ? SOLD.filter((p) => v.includes(p.id)).map((p) => p.id) : []);
export function cleanPipes(v) {
  const all = Array.isArray(v) ? { citycar: v } : v && typeof v === "object" ? v : {}, out = {};
  for (const id of EXHAUST_CARS) { const l = cleanList(all[id]); if (l.length) out[id] = l; }
  return out;
}
export const pipesFor = (owned, carId) => owned?.[carId] ?? [];
export const hasPipe = (list, id) => !!PIPE[id] && (PIPE[id].price === 0 || !!list?.includes(id));   // `list`: one car's
/* Buy one for a car: the new purse and store, or null when the purse is short, the part or the car is unknown or it is owned already. */
export function buyPipe(owned, credits, id, carId) {
  const p = PIPE[id], list = pipesFor(owned, carId);
  return !p || !hasExhaust(carId) || hasPipe(list, id) || !(credits >= p.price) ? null : { credits: credits - p.price, owned: cleanPipes({ ...owned, [carId]: [...list, id] }) };
}
/* How loud a part is against the one the car came with, in a few words (the shelf and the shop). */
export const soundWords = (p) => { const n = p.note; return p.price === 0 ? "As it left the factory" : p.section === "muffler" && n.loud > 1.6 ? "Much louder" : n.loud > 1.4 ? "Louder" : "A little louder"; };

/* ---------------------------------------------------------------- the joints */
/* `joins` the sections a joint holds (the engine and the floor are always there); `kind` how it is undone: a nut or a bolt turns, a rubber hanger stretches off its pin. */
export const JOINTS = Object.freeze([
  { id: "head", kind: "nut", n: 4, joins: ["header"], name: "manifold nut" },
  { id: "front", kind: "bolt", n: 2, joins: ["header", "mid"], name: "front joint bolt" },
  { id: "hangmid", kind: "rubber", n: 1, joins: ["mid"], name: "rubber hanger" },
  { id: "rear", kind: "bolt", n: 2, joins: ["mid", "muffler"], name: "rear joint bolt" },
  { id: "hangrear", kind: "rubber", n: 2, joins: ["muffler"], name: "rubber hanger" },
].map(Object.freeze));
export const FASTENERS = Object.freeze(JOINTS.flatMap((j) => Array.from({ length: j.n }, (_, i) => Object.freeze({ id: `${j.id}:${i}`, joint: j.id, i, kind: j.kind, joins: j.joins, name: j.name }))));
export const FASTENER = Object.freeze(Object.fromEntries(FASTENERS.map((f) => [f.id, f])));
export const holding = (section) => FASTENERS.filter((f) => f.joins.includes(section));

/* THE JOB: what is up (`on`, a part id or null, by section) and which fasteners are done up (`done`). A new job starts with the car's own system, all tight. */
export const newJob = (system) => ({ on: { ...cleanSystem(system) }, done: Object.fromEntries(FASTENERS.map((f) => [f.id, true])) });
/* A fastener can be worked when everything it joins is up: undone if it is done, done up if it is not. */
export const canWork = (job, id) => !!FASTENER[id] && FASTENER[id].joins.every((s) => job.on[s] != null);
export function work(job, id) {
  if (!canWork(job, id)) return job;
  return { ...job, done: { ...job.done, [id]: !job.done[id] } };
}
/* What still holds a section up. */
export const heldBy = (job, section) => (job.on[section] == null ? [] : holding(section).filter((f) => job.done[f.id]));
export const isFree = (job, section) => job.on[section] != null && heldBy(job, section).length === 0;
export const lower = (job, section) => (isFree(job, section) ? { ...job, on: { ...job.on, [section]: null } } : job);
/* A part goes up into an empty place; its fasteners are started by hand and still loose. */
export const raise = (job, partId) => { const p = PIPE[partId]; return p && job.on[p.section] == null ? { ...job, on: { ...job.on, [p.section]: partId } } : job; };
/* Finished: every section up and every fastener done. The system it makes, or null while the job is open. */
export const finished = (job) => (SECTIONS.every((s) => job.on[s] != null) && FASTENERS.every((f) => job.done[f.id]) ? { ...job.on } : null);
export const loose = (job, section) => (job.on[section] == null ? [] : holding(section).filter((f) => !job.done[f.id] && canWork(job, f.id)));

const plural = (n, one) => (n === 1 ? `the ${one}` : `the ${n} ${one}s`);
const words = (fs) => { const by = new Map(); for (const f of fs) by.set(f.name, (by.get(f.name) ?? 0) + 1); return [...by].map(([name, n]) => plural(n, name)).join(" and "); };
/* WHAT TO DO NEXT at a section, read from the job itself: { say, kind }. `swap` is true once the player has begun to undo it, so a tight section asks nothing and a loose one says which way it is going. */
export function nextAt(job, section, going = "off") {
  const name = SECTION_NAMES[section].toLowerCase(), held = heldBy(job, section), todo = loose(job, section);
  if (job.on[section] == null) return { kind: "raise", say: `Pick a ${name} below and lift it into place` };
  if (!todo.length && !held.length) return { kind: "wait", say: `Fit the section next to it first` };   // nothing holds it and nothing can: cannot arise on this car, but never silent
  if (going === "on") return todo.length ? { kind: "tighten", say: `Do up ${words(todo)}` } : { kind: "done", say: finished(job) ? "All tight. Start it up" : `The ${name} is on` };
  return held.length ? { kind: "undo", say: `Undo ${words(held)}` } : { kind: "lower", say: `Pull the ${name} down` };
}

/* ---------------------------------------------------------------- what it does */
export const EXHAUST_GAIN = 0.05;   // share a full race system adds to the top and takes off the 0-100 [invented, for Jay: bolt-on parts are mostly for the sound, as they are on a real car]
export const flowOf = (system) => SECTIONS.reduce((s, k) => s + (PIPE[system?.[k]]?.flow ?? 0), 0);
const memo = new WeakMap();
/* The car on a system: its own object on the stock one. */
export function onExhaust(car, system) {
  if (!car || car.rig || isStockSystem(system)) return car;
  const s = cleanSystem(system), key = SECTIONS.map((k) => s[k]).join("|");
  let m = memo.get(car); if (!m) memo.set(car, (m = {}));
  if (m[key]) return m[key];
  const g = EXHAUST_GAIN * flowOf(s), topKmh = Math.max(car.topKmh, Math.min(370, car.topKmh * (1 + g))), stated = car.stated * (1 - g), top = topKmh / 3.6, d = deriveCar(top, stated, car.drag);
  return (m[key] = Object.freeze({ ...car, topKmh, stated, top, down: downOf(top, d.P, car.drag), A0: d.A0, P: d.P, exact: d.exact, t100: Math.round(t100Of(d.A0, d.P, car.drag) * 10) / 10, exhaust: Object.freeze(s) }));
}

/* THE NOTE of what is up, front to back: the parts' notes multiplied, and where the gas meets a missing section it comes out there, open: OPEN's. `null` for the stock system, whose sound is sound.js's own. */
export const OPEN = Object.freeze({ header: { loud: 3.4, bright: 2.6, rasp: 1.35, pops: 2.6 }, mid: { loud: 2.9, bright: 2.1, rasp: 1.25, pops: 2.6 }, muffler: { loud: 2.2, bright: 1.6, rasp: 1.12, pops: 2 } });   // [invented, for Jay]
export function noteOf(on, carId = null) {   // `carId`: whose engine it goes on, for how high its pipes ring (chassis.js MOTORS)
  if (!on) return null;
  let n = { loud: 1, bright: 1, rasp: 1, pops: 1, boom: 0, hz: 130, body: [] }, open = null;
  for (const k of SECTIONS) {
    const p = on[k] === undefined ? PIPE[STOCK_SYSTEM[k]] : PIPE[on[k]], q = p ? p.note : OPEN[k];
    n = { loud: n.loud * q.loud, bright: n.bright * q.bright, rasp: n.rasp * q.rasp, pops: n.pops * q.pops, boom: n.boom + (q.boom ?? 0), hz: q.hz ?? n.hz, body: [...n.body, ...(q.body ?? [])] };
    if (!p) { open = k; break; }
  }
  const up = MOTORS[CHASSIS[carId]?.motor]?.ring ?? 1;
  return open == null && isStockSystem(on) ? null : { ...n, hz: Math.round(n.hz * up), body: n.body.map(([hz, q, db]) => [Math.round(hz * up), q, db]), open, key: SECTIONS.map((k) => on[k] ?? "open").join("|") };
}
/* A voice (sound.js) through a note. The stock system hands back the voice itself. Levels stay under LOUDEST times the car's own, and audio.js rounds off what is over full scale (SOFT), so an open header is loud and not a clipped one. */
export const LOUDEST = 5, TRIM = 0.55;   // TRIM: the share of its rings' dB a pipe gives back in level, so a pipe changes the tone first and the loudness second
export function throughPipe(voice, note) {
  if (!voice || !note) return voice;
  const L = Math.min(LOUDEST, note.loud), T = L * Math.pow(10, (-TRIM * note.body.reduce((n, b) => n + b[2], 0)) / 20), popL = Math.min(3.2, note.pops), band = (b) => b && Object.freeze({ ...b, gain: b.gain * Math.sqrt(note.bright) });
  const pops = voice.pops && Object.freeze({ ...voice.pops, gain: Math.min(0.5, voice.pops.gain * Math.sqrt(popL) * Math.sqrt(L)), rate: voice.pops.rate * Math.sqrt(popL), len: voice.pops.len * Math.sqrt(popL) });
  return Object.freeze({ ...voice, level: voice.level.map((x) => x * T), lp: voice.lp.map((x) => Math.round(x * note.bright)), ring: voice.ring * note.rasp, grit: voice.grit * note.rasp, drive: voice.drive.map((x) => x * Math.sqrt(note.rasp * L)),
    roar: band(voice.roar), scream: band(voice.scream), cam: band(voice.cam), pops, boom: note.boom > 0 ? Object.freeze({ db: note.boom, hz: note.hz }) : null, body: Object.freeze(note.body.map(([hz, q, db]) => Object.freeze({ hz, q, db }))), pipe: note.key });
}
