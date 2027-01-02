/* =====================================================================
   WHAT MOVES IN THE PLACES, frame by frame (three/places.js built what stands): the traffic on the other carriageway, the turbines' blades, the trees packed round the camera, and the far horizon as one place turns into the next.
   A DRAWING: the oncoming cars are no part of the sim. Each is a line in a list, driving round the lap the other way at its lane's steady speed, so they never touch and any moment of a run draws the same ones.
   ===================================================================== */
import { wornThing } from "./wear.js";
import { MATTE } from "./bloom.js";
import { RICH } from "./rich.js";
import { PAPER } from "../paper/switch.js";
import { newMist, STRENGTH, WEATHER } from "./mist.js";
import * as THREE from "three";
import { LAP, uOf } from "../sections.js";
import { placeAt } from "../places.js";
import { OTHER, wrap, smooth } from "./site.js";
import { Pour, frame, box, LAYER, SKINS, TUN, pointIn, mixHex } from "./kit.js";
import { newRing } from "./horizon.js";
import { hazed, AFTER } from "./farland.js";

void LAYER; void SKINS;
const stream = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/* m between cars in each lane, from the wall out, and km/h; a third of the outer lanes' are trucks [invented: a busy road, not a jam] */
export const ONCOMING = Object.freeze([{ gap: 95, kmh: 122 }, { gap: 74, kmh: 113 }, { gap: 66, kmh: 104 }, { gap: 88, kmh: 98 }]);
const PAINT = [0xe9ebec, 0xc9ccd0, 0x24272b, 0x3b4047, 0x7d838a, 0x8f1f1f, 0x1f3f73, 0x9aa0a6, 0x4a3a30, 0x2f4a3a];
const TRUCK = 0.33;
/* the fields in each season: how far cut down, how far turned, and to what [invented]: high in summer, ripe in fall, stubble under the snow, bare soil in spring */
const CROP = { summer: [0, 0, 0xb79a5a], fall: [0, 0.85, 0xb08a4a], winter: [0.9, 0.5, 0x9a8a68], spring: [0.86, 0.9, 0x6d5640] }, GRASS = new THREE.Color(0.1, 0.17, 0.045);   // GRASS: the grass texture's own colour (textures.js grass), linear [D]

/* a car (or a tractor and its trailer) facing +x, painted by its instance: the paint's parts white, the rest dark whatever the paint */
function carShape(truck) {
  const P = new Pour(), f = frame(0, 0, 0, 0), dark = 0x15171a;
  if (truck) { box(P, f, 5.6, 0.7, 0, 3.4, 2.7, 2.4, 0xffffff); box(P, f, 7.32, 1.9, 0, 0.06, 1, 2.1, dark, { roof: null, sides: 2 }); box(P, f, -2.6, 1.05, 0, 12.4, 2.9, 2.5, 0xe8e8e6); box(P, f, 0, 0.15, 0, 13.6, 0.8, 2, dark); }
  else {
    box(P, f, 0, 0.32, 0, 4.5, 0.5, 1.82, 0xffffff); box(P, f, 0, 0.06, 0, 4.1, 0.28, 1.7, dark, { roof: null });
    const a = [[1.25, 0.82], [0.45, 1.4], [-1.05, 1.4], [-1.9, 0.82]], w0 = 0.86, w1 = 0.66, wd = [w0, w1, w1, w0], p = (i, s) => pointIn(f, a[i][0], a[i][1], s * wd[i]);
    P.quad(p(0, -1), p(0, 1), p(1, 1), p(1, -1), dark); P.quad(p(1, -1), p(1, 1), p(2, 1), p(2, -1), 0xffffff); P.quad(p(2, -1), p(2, 1), p(3, 1), p(3, -1), dark);
    for (const s of [-1, 1]) P.quad(p(0, s), p(3, s), p(2, s), p(1, s), dark);
  }
  return P.geometry();
}

const AHEAD = 2600, STRIP = { city: "city", metro: "metro", forest: "forest", country: "plain", rural: "plain" }, STANDS = { city: 0.45, metro: 0.5, forest: 0.55, plain: 1 };   // how much of its height each strip stands up: the real hills and towers are before it now
export const AIRY = { day: 0.55, dusk: 0.35, night: 0.15 };   // how much of the strip the air takes, behind land that is itself hazed; Night Raster's day has a darker skyline to begin with [invented]
export const AIRY_RASTER = { ...AIRY, day: 0.68 };
const WHITE_AIR = { day: new THREE.Color(0xdfe6ea), dusk: new THREE.Color(0xc79a9c), night: new THREE.Color(0x46536a) };   // what the mist's own drops send back, over the sky's colour [invented]
export function newPlaceLife(scene, places) {
  const { site, woods, turbines, kit } = places, bank = places.bank ?? null, lay = site.lay, group = new THREE.Group(); group.userData.kind = "place-life"; scene.add(group);
  /* the oncoming traffic */
  const R = stream(977), cars = [];
  ONCOMING.forEach((L, k) => { const n = Math.floor(LAP / L.gap); for (let i = 0; i < n; i++) cars.push({ k, u0: (i + (R() - 0.5) * 0.5) * (LAP / n), v: L.kmh / 3.6, truck: k >= 2 && R() < TRUCK, paint: Math.floor(R() * PAINT.length) }); for (const c of cars) if (c.truck) c.paint = [0, 0, 1, 7, 4][c.paint % 5]; });
  const mat = hazed(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }), "oncoming", MATTE.toFixed(5)), MAX = 120, col = new THREE.Color();
  wornThing(mat, { marks: false });   // the road's dirt on them (wear.js)
  const inst = (geo, m, n) => { const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; o.count = 0; o.visible = false; o.castShadow = false; group.add(o); return o; };
  const kinds = [inst(carShape(false), mat, MAX), inst(carShape(true), mat, MAX)];
  for (const o of kinds) { o.renderOrder = AFTER; o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); o.userData.kind = "oncoming"; }
  /* their headlamps: two squares facing the player, at dusk and by night */
  const lampG = new THREE.BufferGeometry(); { const v = []; for (const s of [-0.62, 0.62]) for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) v.push(0, 0.52 + b * 0.24, s + a * 0.17); lampG.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); }
  const lampM = hazed(new THREE.MeshBasicMaterial({ color: 0xfff6dc, side: THREE.DoubleSide, toneMapped: false }), "oncoming-lamps"), head = inst(lampG, lampM, MAX * 2); head.userData.kind = "oncoming-lamps"; head.renderOrder = AFTER;
  /* the turbines' blades: one mesh of three, turned */
  const P = new Pour(), f0 = frame(0, 0, 0, 0); for (let k = 0; k < 3; k++) { const a = (k * 2 * Math.PI) / 3, q = (r, w, x) => [x, Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w]; P.quad(q(0, -0.7, 0), q(10, -1.7, 0.2), q(10, 1.3, -0.2), q(0, 0.7, 0), 0xf0f2f2); P.quad(q(10, -1.7, 0.2), q(43, -0.35, 0), q(43, 0.15, 0), q(10, 1.3, -0.2), 0xf0f2f2); }
  void f0; const blades = turbines.length ? inst(P.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }), turbines.length) : null;
  const ring = newRing(scene), M = new THREE.Matrix4(), D = new THREE.Vector3(), eye = new THREE.Vector3();
  const mist = newMist(scene, places.mists), MIST = new THREE.Color(); let thick = 1;
  let time = "day", winter = false, colours = null, key = "";
  const api = {
    group, woods, ring, cars,
    /* the time, the season and how much of the lit windows shows; `C` the horizon's colours */
    setLook(l) { time = l.time; winter = l.season === "winter"; kit.userData.lit.value = l.windows; for (const o of places.chunks) o.castShadow = time === "day";   /* by a low sun or the moon a tower's shadow lay black over the whole road */ woods.setSeason(l.season ?? "summer"); { const s = CROP[l.season] ?? CROP.summer, K = kit.userData; K.crop.value.set(s[0], s[1]); K.ripe.value.set(s[2]); K.snow.value = winter ? 1 : 0; } colours = l.horizon; key = l.key; thick = (WEATHER[String(key).split("|")[2]] ?? 1) * (winter ? 0.6 : 1); places.tintLand?.(winter); const dim = time === "night" ? 0.22 : time === "dusk" ? 0.6 : 1; for (const m of places.texts) if (m.userData.board) m.color.setScalar(m.map ? Math.max(0.45, dim) : dim); },
    /* `eyes`: the frame's cameras; `reach`: m the haze is total at; `t` the sim's clock; `sky` its colour now, `veil` how much the weather hides of the far things, `ringOn`: the smooth look's */
    update(eyes, reach, t, sky, veil, ringOn, air = reach, wet = null) {   // `wet`: a wet road's lights (wetlights.js), told of the oncoming headlamps
         // `air`: m the far land is seen out to (farland.js); the haze's end where there is none
      const list = eyes.map((c) => { const e = c.matrixWorld.elements, dx = -e[8], dy = -e[10], l = Math.hypot(dx, dy) || 1, p = c.projectionMatrix.elements; return { x: e[12], y: e[14], dx: dx / l, dy: dy / l, reach: Math.min(c.far, reach + 30), spread: Math.cos(Math.min(1.5, Math.atan(1 / p[0]) + 0.3)) }; });
      woods.show(list);
      { const g = places.ground; kit.userData.ground.value.copy(g.color); if (g.map) kit.userData.ground.value.multiply(GRASS); }
      const e0 = list[0], u = uOf(e0.x, e0.y), p = placeAt(lay.places, u, LAP), wide = air > reach;   // `wide`: the far land is drawn, and the painted strip behind it is of the place AHEAD m on, so a skyline or a ridge rises where the road is going
      p.here = { a: STRIP[p.a], b: STRIP[p.b], f: p.f }; if (wide) { const q = placeAt(lay.places, u + AHEAD, LAP); Object.assign(p, { a: STRIP[q.a], b: STRIP[q.b], f: STRIP[q.a] === STRIP[q.b] ? 1 : q.f, upA: STANDS[STRIP[q.a]], upB: STANDS[STRIP[q.b]] }); }
      const hole = site.bore(u); p.gate = TUN.gate.value = Math.max(0, -hole.m); p.inside = smooth((hole.m + 3) / 12); p.lit = time === "day" ? smooth((hole.m - 2) / 36) : p.inside; p.lamp = p.inside > 0 ? 1 - smooth(Math.abs((((hole.d / 10) % 1) + 1) % 1 - 0.5) * 2) : 0;   // how far the haze may reach into a tunnel, how far the eye is inside one, how far its light has gone over to the lamps' (by day the daylight reaches in), and how near under a lamp
      TUN.sky.value.copy(sky).multiplyScalar(time === "day" ? 1.25 : time === "dusk" ? 0.6 : 0.12);
      let n = [0, 0], h = 0; const here = site.unroll(e0.x, e0.y).off;
      const back = list.length > 1 ? reach : 30;
      if (site.beside(u + reach) + site.beside(u) + site.beside(u - back) > 0) for (const c of cars) {
        const q = wrap(c.u0 - c.v * t), d = wrap(q - u + LAP / 2) - LAP / 2; if (d < -back || d > reach + 20) continue;
        if (site.beside(q) < 0.04) continue;
        const k = c.truck ? 1 : 0, o = kinds[k]; if (n[k] >= MAX) continue;
        const off = -(site.otherIn(q) + (c.k + 0.5) * OTHER.lane), a = site.spot(q, off), b = site.spot(q - 6, -(site.otherIn(q - 6) + (c.k + 0.5) * OTHER.lane)), up = bank ? bank.lift(a.x, a.y) : 0, za = site.roadZ(q) + up, zb = site.roadZ(q - 6) + (bank ? bank.lift(b.x, b.y) : 0), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, cx = (b.x - a.x) / l, cy = (b.y - a.y) / l, g = (zb - za) / l, over = bank ? -bank.slope(a.x, a.y, Math.atan2(cy, cx)) : 0;   // `over`: how its right side lies on a banked bend
        M.set(cx, 0, -cy, a.x, g, 1, over, za, cy, 0, cx, a.y, 0, 0, 0, 1);
        o.setMatrixAt(n[k], M); col.set(PAINT[c.paint]); o.setColorAt(n[k], col); n[k]++;
        if (time !== "day" && h < MAX * 2) { const nose = c.truck ? 7.45 : 2.32; M.set(cx, 0, -cy * (c.truck ? 1.25 : 1), a.x + cx * nose, g, 1, over, za + g * nose + (c.truck ? 0.35 : 0), cy, 0, cx * (c.truck ? 1.25 : 1), a.y + cy * nose, 0, 0, 0, 1); head.setMatrixAt(h++, M); if (wet?.open) wet.add("head", M.elements[12], za + 0.65, M.elements[14], cx, cy, c.truck ? 0.9 : 0.7, 1.4, null, site.acrossTo(off, here), site.roadBy); }   // as far as the median's wall, which its light does not pass
      }
      kinds.forEach((o, k) => { o.count = n[k]; o.visible = n[k] > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }); head.count = h; head.visible = h > 0; head.instanceMatrix.needsUpdate = true;
      if (blades) {
        let m = 0;
        for (const w of turbines) { if (Math.hypot(w.x - e0.x, w.y - e0.y) > air + 60) continue; const s = t * 1.15 + w.a, c = Math.cos(w.h), i = Math.sin(w.h), cs = Math.cos(s), sn = Math.sin(s); M.set(c, -i * sn, -i * cs, w.x, 0, cs, -sn, w.z, i, c * sn, c * cs, w.y, 0, 0, 0, 1); blades.setMatrixAt(m++, M); }
        blades.count = m; blades.visible = m > 0; blades.instanceMatrix.needsUpdate = true;
      }
      if (ringOn && colours) { eyes[0].getWorldPosition(eye); ring.show(p, eye, eyes[0].far * 0.96, sky, wide ? 1 - (1 - veil) * (1 - AIRY[time]) : veil, key, colours, Math.min(0.08, (0.8 * (eye.y - site.roadZ(u))) / air), wide); } else ring.hide();
      /* the mist, the air's own colour and a little lighter, or by night it would be a dark cloth; and how deep in the woods the road is, whose trees keep some of the sky off it (stage.js) */
      p.shade = site.share("forest", u) * (1 - p.inside); MIST.copy(sky).lerp(WHITE_AIR[time], 0.45); mist.update(list[0], p.inside > 0.5 || PAPER.uPaper.value > 0 ? 0 : STRENGTH[time] * thick * (RICH.uRich.value > 0 && time === "day" && thick <= 1 ? 0.4 : 1), MIST, t);
      api.place = p;
      void D;
      return p;
    },
    dispose() { mist.dispose(); scene.remove(group); scene.remove(ring.mesh); ring.dispose(); for (const o of [...kinds, head, blades]) o?.geometry.dispose(); },
  };
  return api;
}
void mixHex;
