/* =====================================================================
   WHERE EACH CAR'S EXHAUST GOES (m, x forward from the car's middle, y up from the road, z right): the joints, the cans and the hangers, worked out from the car's own places (game/chassis.js). Every part of a section is built to the same
   joints (exhaustparts.js), so any of them bolts up. The Kestrel's own places came first (its live axle at -1.18, its flanges at 0.6 and -0.78) and every other car's follow the same distances from its own engine and axles.
   A car has one LINE of pipe, or two (a V or a flat engine: one a bank); a line runs from its front joint to its rear one.
   ===================================================================== */
import * as THREE from "three";
import { CHASSIS, MOTORS, SET, twoPipes } from "../chassis.js";
import { v3 } from "./forge.js";

export const BACK = [-1, 0, 0];
const memo = new Map();
export function sheetOf(id) {
  if (memo.has(id)) return memo.get(id);
  const C = CHASSIS[id]; if (!C) return null;
  const M = MOTORS[C.motor], two = twoPipes(id), sides = two ? [1, -1] : [1], py = C.ride + 0.07, yc = C.ride + 0.27, floor = C.ride + 0.165, mid = C.sits === "mid", rear = C.sits === "rear", across = C.sits === "across";

  /* THE ENGINE'S FRAME: its own x from the bell housing's face to the pulleys, y up from the crank, z toward the side a one-bank engine's exhaust is on. */
  const x1 = mid ? C.xr + 0.14 : rear ? C.xr - 0.22 : across ? C.xf + 0.1 : Math.min(C.xf - 0.13 + (SET[id] ?? 0), C.nose - 0.37 - M.len);
  const E = across ? (C.drive === "awd" ? new THREE.Matrix4().makeBasis(v3(0, 0, -1), v3(0, 1, 0), v3(1, 0, 0)).setPosition(x1, yc, 0.1) : new THREE.Matrix4().makeBasis(v3(0, 0, 1), v3(0, 1, 0), v3(-1, 0, 0)).setPosition(x1, yc, -0.12))
    : rear ? new THREE.Matrix4().makeBasis(v3(-1, 0, 0), v3(0, 1, 0), v3(0, 0, -1)).setPosition(x1, yc, 0) : new THREE.Matrix4().makeTranslation(x1, yc, 0);

  /* THE JOINTS, one a line: { at, dir (the way the gas goes) } */
  const front = [], back = [];
  for (const s of sides) {
    if (C.out === "side") { front.push({ at: [x1 - 0.1, C.tipY, s * C.tips[1]], dir: BACK }); back.push({ at: [x1 - 0.58, C.tipY, s * C.tips[1]], dir: BACK }); }
    else if (mid) { front.push({ at: [C.xr + 0.1, py + 0.012, s * 0.275], dir: BACK }); back.push({ at: [C.xr - 0.27, py + 0.03, s * 0.26], dir: BACK }); }
    else if (rear) { front.push({ at: [x1 + 0.17, py, s * 0.33], dir: [1, 0, 0] }); back.push({ at: [x1 - 0.42, py + 0.02, s * 0.475], dir: BACK }); }
    else if (across) { const z = C.drive === "awd" ? 0.17 : 0.02; front.push({ at: [C.xf - 0.42, py, z], dir: BACK }); back.push({ at: [C.xr + 0.42, py, z + 0.045], dir: BACK }); }
    else { front.push({ at: [x1 - 0.49, py, s * (two ? 0.19 : 0.17)], dir: BACK }); back.push({ at: [C.xr + 0.4, py, s * 0.215], dir: BACK }); }
  }

  /* THE CANS: "own" along the car beside the axle, "cross" over the tail, "side" along the sill. Each: { x0, x1 (front and back), y, z, tips } or { x, y, half (its half length across), tips } */
  const cans = [], canY = C.tipY - 0.023, ox = C.axle === "beam" ? C.xr + 0.1 : C.xr;
  if (C.out === "own") {
    const b = C.tail + 0.16, a = Math.min(ox - 0.22, Math.max(b + 0.34, ox - 0.31));
    for (const s of sides) { const t = C.tips.filter((z) => z * s > 0), z = t.reduce((n, q) => n + q, 0) / t.length; cans.push({ x0: a, x1: b, y: canY, z, side: s, tips: t }); }
  } else if (C.out === "side") for (const s of sides) cans.push({ x0: x1 - 0.72, x1: C.xr + C.r + 0.16, y: C.tipY, z: s * C.tips[1], side: s, tips: [s * C.tips[1]] });
  else { const x = mid || rear ? C.tail + (rear ? 0.19 : 0.235) : (ox - 0.24 + C.tail + 0.14) / 2; cans.push({ x, y: canY, half: Math.max(0.27, Math.max(...C.tips.map(Math.abs)) + 0.11), z: 0, side: 1, tips: C.tips }); }

  /* THE HANGERS: one on the mid pipe, two at the tail */
  const r0 = back[0].at, hangmid = [C.out === "side" ? [r0[0] + 0.075, C.tipY + 0.03, r0[2] - 0.075] : mid ? [C.xr - 0.1, py + 0.09, 0.375] : rear ? [r0[0] + 0.06, py + 0.06, 0.4] : [r0[0] + 0.18, py + 0.057, r0[2] + 0.047]];
  const c = cans[0], hangrear = C.out === "cross" ? [1, -1].map((s) => [c.x + 0.01, c.y + 0.03, s * (c.half + 0.035)]) : C.out === "side" ? cans.map((q) => [q.x0 - 0.1, q.y + 0.03, q.z - q.side * 0.085])
    : two ? cans.map((q) => [(q.x0 + q.x1) / 2, q.y + 0.058, q.z - q.side * 0.162]) : [[c.x0 - 0.07, c.y + 0.058, c.z - 0.162], [c.x1 + 0.08, c.y + 0.058, c.z + 0.16]];
  const S = { id, C, M, two, sides, E, x1, yc, py, floor, kick: C.r + 0.185, front, rear: back, cans, over: [ox, C.r + 0.108, 0.262], hangmid, hangrear, span: 0.094, spin: -0.5, flange: 0.011 };
  memo.set(id, S); return S;
}
