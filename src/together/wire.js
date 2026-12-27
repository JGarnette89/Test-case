/* =====================================================================
   WHAT GOES OVER THE NETWORK (the two-phone proof; Jay, 26 December 2026: "Build the proof").

   Both ends build the same road from the same seed, so a car is a place on that road and a few numbers. What changes every tick goes as bytes (`packTraffic`, `packMe`); what changes now and then (a lane change, a lamp, a
   crash, who somebody is) goes as JSON, once, just before the bytes of the same tick, on a connection that keeps its order. Everything is stamped with the server's own clock.
   ===================================================================== */

/* A path as a number, the same at both ends: every path of the course, in the course's own order. */
export function pathTable(course) {
  const list = [], at = new Map();
  course.at.forEach((spot, k) => { for (const route of Object.keys(spot.layout.paths).sort()) { at.set(`${k}|${route}`, list.length); list.push({ k, route }); } });
  return { list, of: (k, route) => at.get(`${k ?? 0}|${route}`) ?? 0 };
}

export const TRAFFIC = 1, ME = 2;
const CAR_BYTES = 10, ME_BYTES = 47, HEAD = 11;
const SIG = [null, "left", "right"];

function putMe(d, o, table, id, m) {
  d.setUint8(o, id); d.setUint16(o + 1, table.of(m.k, m.route)); d.setFloat64(o + 3, m.t);
  d.setFloat32(o + 11, m.s); d.setFloat32(o + 15, m.off ?? 0); d.setFloat32(o + 19, m.psi ?? 0); d.setFloat32(o + 23, m.v ?? 0); d.setFloat32(o + 27, m.a ?? 0);
  d.setFloat32(o + 31, m.psiDot ?? 0); d.setFloat32(o + 35, m.slip ?? 0); d.setFloat32(o + 39, m.slipDot ?? 0);
  d.setUint8(o + 43, Math.max(0, SIG.indexOf(m.signal ?? null))); d.setUint8(o + 44, 0); d.setUint16(o + 45, (m.life ?? 0) & 0xffff);
}
function getMe(d, o, table) {
  const p = table.list[d.getUint16(o + 1)] ?? table.list[0];
  return { id: d.getUint8(o), k: p.k, route: p.route, t: d.getFloat64(o + 3), s: d.getFloat32(o + 11), off: d.getFloat32(o + 15), psi: d.getFloat32(o + 19), v: d.getFloat32(o + 23), a: d.getFloat32(o + 27), psiDot: d.getFloat32(o + 31), slip: d.getFloat32(o + 35), slipDot: d.getFloat32(o + 39), signal: SIG[d.getUint8(o + 43)] ?? null, life: d.getUint16(o + 45) };
}
/* One person's own car, phone to server. `life`: which of their goes this is, so a late message from before a restart is not taken for the new car. */
export function packMe(table, m) { const b = new ArrayBuffer(1 + ME_BYTES), d = new DataView(b); d.setUint8(0, ME); putMe(d, 1, table, 0, m); return b; }

/* One tick of the traffic, server to phone: `cars` [{ net, s, v, a }], `people` [{ id, ...their last own message }]. */
export function packTraffic(table, t, cars, people) {
  const b = new ArrayBuffer(HEAD + cars.length * CAR_BYTES + people.length * ME_BYTES), d = new DataView(b);
  d.setUint8(0, TRAFFIC); d.setFloat64(1, t); d.setUint8(9, cars.length); d.setUint8(10, people.length);
  let o = HEAD;
  for (const c of cars) { d.setUint16(o, c.net); d.setFloat32(o + 2, c.s); d.setUint16(o + 6, Math.min(65535, Math.round((c.v ?? 0) * 100))); d.setInt16(o + 8, Math.max(-32768, Math.min(32767, Math.round((c.a ?? 0) * 100)))); o += CAR_BYTES; }
  for (const m of people) { putMe(d, o, table, m.id, m); o += ME_BYTES; }
  return b;
}
export function unpack(table, buf) {
  const d = ArrayBuffer.isView(buf) ? new DataView(buf.buffer, buf.byteOffset, buf.byteLength) : new DataView(buf);
  if (!d.byteLength) return null;
  const type = d.getUint8(0);
  if (type === ME) return d.byteLength === 1 + ME_BYTES ? { type, me: getMe(d, 1, table) } : null;
  if (type !== TRAFFIC || d.byteLength < HEAD) return null;
  const n = d.getUint8(9), m = d.getUint8(10), cars = [], people = [];
  if (d.byteLength !== HEAD + n * CAR_BYTES + m * ME_BYTES) return null;
  let o = HEAD;
  for (let i = 0; i < n; i++, o += CAR_BYTES) cars.push({ net: d.getUint16(o), s: d.getFloat32(o + 2), v: d.getUint16(o + 6) / 100, a: d.getInt16(o + 8) / 100 });
  for (let i = 0; i < m; i++, o += ME_BYTES) people.push(getMe(d, o, table));
  return { type, t: d.getFloat64(1), cars, people };
}
