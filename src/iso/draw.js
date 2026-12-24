/* =====================================================================
   PAINTING THE ISOMETRIC WORLD ON A CANVAS.

   Canvas 2D rather than SVG, as SIMULATOR.md 5.2 decided: a city view is
   thousands of small polygons re-sorted every frame, which is not an SVG
   workload. Everything here is a "drawable" -- one depth key and one
   paint function -- collected, sorted by the key from project.js, and
   painted back to front, IN TWO LAYERS: the floor (ground, roads at
   ground level, junction surfaces), which nothing standing on it can
   be hidden by; then everything with height, decks included, each
   small enough to have one honest key. That is what has to survive the
   overpass: a deck piece, a car under it, a car on it, the ground under
   all three. verify-paint.mjs sweeps it at every rotation.

   CODE-DRAWN BOXES, AND THE SPRITE PREMISE IS RETIRED (13 November, Jay: wary of sprite stacking, on depth at different levels, speeds and angles).
   A car is two boxes the code builds, and that is now the direction and not a stand-in: PROCEDURAL GEOMETRY, a vehicle kind being dimensions, colours
   and proportions in a table. Asset art multiplies (vehicle types x headings x damage states x tilt) and every item on the roster makes it worse;
   procedural geometry multiplies by nothing. Stacked sprites tilt only by sliding layers, which fails at real angles (a leaning motorcycle, a car on
   a crest), and sort as layers. The two lines this paragraph used to carry, that the heading is quantised to 32 steps to match "what a 32-heading
   sprite set will give" and that cars are drawn level because "a sprite set has no pitch", were written for a premise that no longer exists. The
   heading is STILL quantised (see `quantise`): that is now a loss of smoothness with no reason behind it, left as it is until somebody decides
   (DECISIONS 10.70). Cars are level on the stage-0 roads unless the tilt toggle is on; the map screen's cars lean and dive through body motion (body.js).
   ===================================================================== */
import { viewOf } from "./project.js";
import { reliefLight, reliefFactor } from "./relief.js";
import { lightAt, arrowAt, movementLight } from "../sim/signal.js";
import { HONK_FOR } from "../sim/horn.js";
import { CHECKS } from "../sim/checks.js";
import { poseAt, groundAt as stage0Ground, LANE } from "./road.js";
import { C } from "../theme.js";
import * as GL from "./gamelook.js";

/* Below this many pixels a metre the view is FAR (drawFrame): the whole
   city at once, drawn simply: a car is then under seven pixels long. */
export const LOD_K = 1.5;
/* Below this the road's paint, signs and arrows are too small to read and
   the ground is one quad: roads are drawn as ribbons (drawFrame, `flat`). */
export const FLAT_K = 2.5;
const CAR_LEN = 4.5;

/* Light from high, behind-left of the viewer, so tops are bright and
   the two faces that show are a little darker than each other. */
const LIGHT = norm({ x: -0.9, y: 0.35, z: 0.9 });
function norm(v) { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; }
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/* A colour shaded by how a face meets the light. `amt` is the share of
   full brightness kept in shadow. */
function shade(hex, n, amt = 0.55, mul = 1) { return shadeN(hex, n.x, n.y, n.z, amt, mul); }
/* The same, from a normal's components: no vector, no array, only the
   string the canvas is handed. Every face of every box goes through it.
   The arithmetic is norm() then dot() written out, in the same order. */
const HEX = new Map();
function shadeN(hex, nx, ny, nz, amt = 0.55, mul = 1) {
  const l = Math.hypot(nx, ny, nz) || 1;
  const lit = (amt + (1 - amt) * Math.max(0, (nx / l) * LIGHT.x + (ny / l) * LIGHT.y + (nz / l) * LIGHT.z)) * mul;
  let v = HEX.get(hex);
  if (v === undefined) HEX.set(hex, (v = parseInt(hex.slice(1), 16)));
  return `rgb(${Math.round(((v >> 16) & 255) * lit)},${Math.round(((v >> 8) & 255) * lit)},${Math.round((v & 255) * lit)})`;
}

/* Blend two hex colours by t. */
function mix(h1, h2, t) {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const ch = [16, 8, 0].map((sh) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t));
  return `#${((ch[0] << 16) | (ch[1] << 8) | ch[2]).toString(16).padStart(6, "0")}`;
}

const HEADINGS = 32;
const quantise = (deg) => Math.round(deg / (360 / HEADINGS)) * (360 / HEADINGS);

const BODY = { l: 4.5, w: 1.8, h: 0.75 };
/* A signal's lenses: the lit one, and the same colour asleep. Dark
   enough to read as off at a glance and light enough that the head
   still reads as three lenses rather than a black slab. */
const LENS = { red: "#e4483c", amber: "#f2b84b", green: "#4fd07a" };
const DARK = { red: "#4a2622", amber: "#4a3d22", green: "#22402e" };
/* A signal's stop line in its light, and the halo round a lit lens. */
const LINE_LIT = { red: "#ff3b30", amber: "#ffa600", green: "#2fd468" };
const GLOW = { red: "rgba(255,59,48,0.35)", amber: "rgba(255,176,32,0.35)", green: "rgba(47,212,104,0.35)" };
const CABIN = { l: 2.3, w: 1.55, h: 0.62, back: 0.25 };
const CAR_COLOURS = [C.red, C.green, C.amber, C.blue, "#F2E8D5"];
const PED_COLOURS = ["#3a6fd8", "#d85a3a", "#2e9a5a", "#9a4fd0", "#d8b43a"];

/* The eight corners of a box centred at `at`, heading `deg`, pitched by
   `grade` (rise over run) about its lateral axis, resting on its base --
   as ONE flat array, x y z for corner 0, then 1, and so on: a box was
   nine objects, and every car is two boxes every frame. */
const CORNER = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
function boxCorners(at, deg, grade, box, lift = 0, bm = null) {
  const out = new Float64Array(24), T = frameOf(deg, grade, bm);
  for (let i = 0; i < 8; i++) {
    const u = CORNER[3 * i], v = CORNER[3 * i + 1], w = CORNER[3 * i + 2];
    placeInto(out, 3 * i, at, T, (u * box.l) / 2 - (box.back ?? 0), (v * box.w) / 2, lift + w * box.h);
  }
  return out;
}
/* THE BODY'S TRANSFORM, ONE FUNCTION (13 November, DECISIONS 10.70): a point in the body's own frame (forward, right, up from its base) to the world, through
   a roll about the forward axis at the roll centre's height (right side down for a positive roll), then a pitch about the lateral axis (nose up positive: the
   grade's, and the body's), then the heading. `bm` = { roll, pitch, pivot, drop }: `drop` lifts the whole body so its lowest corner rests on the road (the
   wheels are on the ground and the body turns about the axle line; without it a pitched nose or a rolled side would sink into the road). With no `bm` the
   arithmetic is the old pitch-and-heading one, exactly. Boxes and lamps both go through it, or a lamp would float off a body that leans. */
function frameOf(deg, grade, bm) {
  const a = (deg * Math.PI) / 180, pitch = Math.atan(grade) + (bm ? bm.pitch : 0);
  return { c: Math.cos(a), s: Math.sin(a), cp: Math.cos(pitch), sp: Math.sin(pitch), cr: bm ? Math.cos(bm.roll) : 1, sr: bm ? Math.sin(bm.roll) : 0, pv: bm ? bm.pivot : 0, drop: bm ? bm.drop ?? 0 : 0, roll: !!bm };
}
function placeInto(out, o, at, T, fx, fy, fz) {
  let ry = fy, rz = fz;
  if (T.roll) { const dz = fz - T.pv; ry = fy * T.cr + dz * T.sr; rz = T.pv + dz * T.cr - fy * T.sr; }
  const px = fx * T.cp - rz * T.sp, pz = fx * T.sp + rz * T.cp;
  out[o] = at.x + px * T.c - ry * T.s; out[o + 1] = at.y + px * T.s + ry * T.c; out[o + 2] = at.z + pz + T.drop;
}
const BP = new Float64Array(3);
/* One point of a body, for what is drawn ON it (lamps, the driver's head). */
export function bodyPoint(at, deg, grade, bm, fx, fy, fz) { placeInto(BP, 0, at, frameOf(deg, grade, bm), fx, fy, fz); return { x: BP[0], y: BP[1], z: BP[2] }; }
/* How far to lift a leaning body so that its lowest point rests on the road (the corners of the boxes given, lifted by `lifts`). */
export function dropFor(at, deg, grade, bm, boxes) {
  const T = frameOf(deg, grade, { ...bm, drop: 0 }), o = new Float64Array(3);
  let low = 0;
  for (const [box, lift] of boxes) for (let i = 0; i < 8; i++) {
    placeInto(o, 0, at, T, (CORNER[3 * i] * box.l) / 2 - (box.back ?? 0), (CORNER[3 * i + 1] * box.w) / 2, lift + CORNER[3 * i + 2] * box.h);
    low = Math.min(low, o[2] - at.z);
  }
  return -low;
}
export { boxCorners };
/* What the game look borrows from this file (gamelook.js cannot import it back). */
const GAME_HELPERS = { boxCorners, paintBox, paintShadow };
/* Corner i of a box as a point, for the few places that want one. */
const cornerOf = (b, i) => ({ x: b[3 * i], y: b[3 * i + 1], z: b[3 * i + 2] });
/* Faces as corner indices, wound so the normal points outward. */
const FACES = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

/* Scratch for paintBox, which is never re-entered: the faces that show,
   their keys and normals, and one projected point. */
const FACE_I = [0, 0, 0, 0, 0], FACE_KEY = [0, 0, 0, 0, 0], FACE_N = new Float64Array(15), PT = [0, 0], PT2 = [0, 0];
function paintBox(ctx, view, b, colour, edge = "rgba(0,0,0,0.55)") {
  const e = view.eye;
  let m = 0;
  for (let fi = 0; fi < FACES.length; fi++) {
    const f = FACES[fi], i0 = 3 * f[0], i1 = 3 * f[1], i2 = 3 * f[2], i3 = 3 * f[3];
    /* cross(sub(p1, p0), sub(p2, p0)), written out */
    const ux = b[i1] - b[i0], uy = b[i1 + 1] - b[i0 + 1], uz = b[i1 + 2] - b[i0 + 2];
    const vx = b[i2] - b[i0], vy = b[i2 + 1] - b[i0 + 1], vz = b[i2 + 2] - b[i0 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * e.x + ny * e.y + nz * e.z <= 0) continue;
    const key = view.key((0 + b[i0] + b[i1] + b[i2] + b[i3]) / 4, (0 + b[i0 + 1] + b[i1 + 1] + b[i2 + 1] + b[i3 + 1]) / 4, (0 + b[i0 + 2] + b[i1 + 2] + b[i2 + 2] + b[i3 + 2]) / 4);
    /* insertion by key, stable, as the sort it replaces */
    let j = m;
    while (j > 0 && FACE_KEY[j - 1] > key) { FACE_KEY[j] = FACE_KEY[j - 1]; FACE_I[j] = FACE_I[j - 1]; FACE_N[3 * j] = FACE_N[3 * j - 3]; FACE_N[3 * j + 1] = FACE_N[3 * j - 2]; FACE_N[3 * j + 2] = FACE_N[3 * j - 1]; j--; }
    FACE_KEY[j] = key; FACE_I[j] = fi; FACE_N[3 * j] = nx; FACE_N[3 * j + 1] = ny; FACE_N[3 * j + 2] = nz;
    m++;
  }
  for (let q = 0; q < m; q++) {
    const f = FACES[FACE_I[q]];
    ctx.beginPath();
    for (let i = 0; i < 4; i++) { const c = 3 * f[i]; view.into(b[c], b[c + 1], b[c + 2], PT); i ? ctx.lineTo(PT[0], PT[1]) : ctx.moveTo(PT[0], PT[1]); }
    ctx.closePath();
    ctx.fillStyle = shadeN(colour, FACE_N[3 * q], FACE_N[3 * q + 1], FACE_N[3 * q + 2]);
    ctx.fill();
    ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke();
  }
}

/* A VEHICLE'S SHADOW (13 November, DECISIONS 10.79): what makes a box sit ON the road instead of hovering over it. A flat quad on the ground under the
   body, pushed a fraction of the way along the light's own horizontal direction (the same LIGHT the faces are shaded by, so the two cannot disagree about where
   the sun is), a little larger than the footprint so it reads as a soft edge. Heading only, no roll or pitch: the wheels are on the ground and the shadow is the
   ground's. One path, four projected points, a car. */
const EDGE_VEHICLE = "rgba(0,0,0,0.30)";
const SHADOW = { grow: 0.35, shift: 0.45, alpha: "rgba(0,0,0,0.30)" };
const SH_DX = -LIGHT.x / LIGHT.z, SH_DY = -LIGHT.y / LIGHT.z;
function paintShadow(ctx, view, at, deg, L, W) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), hl = L / 2 + SHADOW.grow, hw = W / 2 + SHADOW.grow;
  const ox = at.x + SH_DX * SHADOW.shift, oy = at.y + SH_DY * SHADOW.shift;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const u = i === 0 || i === 3 ? -hl : hl, v = i < 2 ? -hw : hw;
    view.into(ox + u * c - v * s, oy + u * s + v * c, at.z, PT);
    i ? ctx.lineTo(PT[0], PT[1]) : ctx.moveTo(PT[0], PT[1]);
  }
  ctx.closePath(); ctx.fillStyle = SHADOW.alpha; ctx.fill();
}

/* A VEHICLE'S LAMPS, as map symbols (6 October, the maintainer: "world
   needs signals and brake lights"). Threading traffic is reading what the
   drivers round you are about to do, and a real lamp is a pixel at these
   zooms, so these are drawn larger than life with a floor in pixels -- as
   signs are. On the top of the body at its corners, where a camera above
   always sees them. Tail lamps are always there, dim, and BRIGHT with a
   halo while braking, so the change is what reads; a turn signal blinks
   amber at both corners of its side, a second and a half a cycle out of
   step from car to car so a queue does not blink in unison. `a` carries
   `brakeLamp` and `blinker` (sim/crossing.js); `L`, `W` the footprint,
   `rearZ`/`frontZ` the height of the top at each end. */
export const LAMP_Z = 1.0;
export function paintLamps(ctx, view, a, at, deg, L, W, rearZ, frontZ, k, t, bm = null) {
  const h = (deg * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h), rx = -fy, ry = fx;   // forward, and the right of travel
  const r = Math.max(2.2, 0.28 * k);
  const T = frameOf(deg, 0, bm), spot = (along, across, z) => { placeInto(BP, 0, at, T, along, across, z); return view.into(BP[0], BP[1], BP[2], PT); };   // through the body's transform (one frame a car, no garbage a lamp), which with no body motion is the heading alone
  const dot = (p, rad, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, 2 * Math.PI); ctx.fill(); };
  const back = -L / 2 + 0.35, front = L / 2 - 0.35, side = W / 2 - 0.3;
  /* LAMPS SIT LOW (17 Nov 2026, Jay: a truck's tail lights were on top of the box): the caller's heights are the TOPS of the vehicle (the cabin's roof is
     where the driver's eye is, for the check wedge below), and a lamp on a truck or a bus is about a metre up whatever the roof is. A car's body is lower than that. */
  const lampRear = Math.min(rearZ, LAMP_Z), lampFront = Math.min(frontZ, LAMP_Z);
  /* Unrolled: an array literal and its destructuring per lamp, per car, per frame was garbage for nothing. */
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    const p = spot(back, sgn * side, lampRear);
    if (a.brakeLamp) { dot(p, r * 2.1, "rgba(255,40,30,0.35)"); dot(p, r, "#ff2a1e"); }
    else dot(p, r * 0.8, "#5c1714");
    if (a.reversing) { dot(p, r * 1.9, "rgba(255,255,255,0.4)"); dot(p, r, "#ffffff"); }
  }
  /* A CHECK, MADE VISIBLE (sim/checks.js, 27 October; the maintainer: a
     driver checking has to be something you can watch). From the driver's
     seat -- the left front of the cabin -- a pale wedge toward what they are
     looking at: behind for the rear-view mirror, the rear quarter for a side
     mirror, the blind spot over the shoulder, along the cross road from a
     line. A map symbol, a fixed reach on the ground with a floor in pixels,
     like the lamps. */
  if (a.look && CHECKS[a.look.kind]) {
    const head = spot(L * 0.05, -W * 0.25, frontZ);
    const reach = Math.max(6, 22 / Math.max(k, 0.1));
    const b = ((deg + CHECKS[a.look.kind].bearing) * Math.PI) / 180, spread = 0.32;
    const tip = (da) => view.into(at.x + fx * L * 0.05 + rx * -W * 0.25 + Math.cos(b + da) * reach, at.y + fy * L * 0.05 + ry * -W * 0.25 + Math.sin(b + da) * reach, at.z + frontZ, PT);
    const p1 = tip(-spread), p2 = tip(spread);
    ctx.fillStyle = "rgba(255,236,150,0.32)"; ctx.strokeStyle = "rgba(255,236,150,0.85)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(head[0], head[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    dot(head, r * 0.9, "rgba(255,236,150,0.95)");
  }
  if (a.blinker && Math.floor((t + ((a.n ?? 0) % 7) * 0.09) * 3) % 2 === 0) {
    const sgn = a.blinker === "right" ? 1 : -1;
    let p = spot(front, sgn * (W / 2 - 0.15), lampFront);
    dot(p, r * 1.9, "rgba(255,176,32,0.4)"); dot(p, r, "#ffb020");
    p = spot(back, sgn * (W / 2 - 0.15), lampRear);
    dot(p, r * 1.9, "rgba(255,176,32,0.4)"); dot(p, r, "#ffb020");
  }
}

/* A HORN, MADE VISIBLE (the maintainer, 8 October: "a visual indicator of
   honking would be helpful since 360 degree audio will be difficult to
   portray on phone speakers"). It has to say WHO and roughly WHERE:
   - over the honking car, a BADGE: a white disc with a black rim and bold
     black sound arcs pointed at its target, a ring pulsing out over the
     1.5 s it shows -- never under 11 px, a map symbol rather than a scale
     picture of sound (the first version, thin white arcs for 0.8 s, was
     easy to miss: 8 October);
   - a bold POINTER from the badge to the car it is aimed at, so who honked
     at whom reads at a glance;
   - and when it is aimed at the player from off the screen, the badge on
     the screen's edge on the line toward the honker, still pointing.
   White on black, colours no lamp or light uses. Drawn over the world, as
   information is: a horn is not hidden by a building. */
function paintHorns(ctx, canvas, view, scene, k) {
  const t = scene.t ?? 0;
  const W = canvas.w ?? canvas.width, H = canvas.h ?? canvas.height, m = 22;
  const roof = (a, out) => view.into(a.x, a.y, (a.z ?? 0) + (a.height ?? 1.5) + 1.6, out);
  /* WHO IS AIMED AT, looked up only when somebody is honking: a table of
     every road user in the city, parked cars included, built every frame
     for nobody was half the draw's garbage (15 October, draw-alloc.mjs). */
  let byId = null;
  for (const a of scene.actors ?? []) {
    if (a.honkAt == null || t - a.honkAt < 0 || t - a.honkAt >= HONK_FOR) continue;
    if (!byId) { byId = new Map(); for (const b of scene.actors) byId.set(b.id, b); }
    const u = (t - a.honkAt) / HONK_FOR;
    let [x, y] = roof(a, PT).slice();
    const tgt = byId.get(a.honkTo);
    const tp = tgt ? roof(tgt, PT2).slice() : null;
    const off = x < 0 || y < 0 || x > W || y > H;
    if (off) {
      if (a.honkTo !== "player") continue;
      /* ON THE SCREEN'S EDGE, on the line from its middle toward the honker. */
      const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
      const s = Math.min((W / 2 - m) / Math.max(1e-6, Math.abs(dx)), (H / 2 - m) / Math.max(1e-6, Math.abs(dy)));
      x = cx + dx * s; y = cy + dy * s;
    }
    const R = Math.max(11, 0.75 * k);
    /* THE POINTER, to whoever it is aimed at: bold, white on a dark edge. */
    if (tp) {
      const dx = tp[0] - x, dy = tp[1] - y, d = Math.hypot(dx, dy);
      if (d > 2.2 * R) {
        const ux = dx / d, uy = dy / d, x0 = x + ux * R * 1.15, y0 = y + uy * R * 1.15, x1 = tp[0] - ux * R * 0.6, y1 = tp[1] - uy * R * 0.6;
        for (const [wd, col] of [[6, "rgba(10,10,12,0.85)"], [3, "#ffffff"]]) {
          ctx.lineWidth = wd; ctx.strokeStyle = col; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          const h = R * 0.55;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * h - uy * h * 0.6, y1 - uy * h + ux * h * 0.6); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * h + uy * h * 0.6, y1 - uy * h - ux * h * 0.6); ctx.stroke();
        }
      }
    }
    /* THE BADGE: a white disc with a black rim and bold black sound arcs
       pointed at the target, a pulse ring opening out over the honk. */
    const dir = tp ? Math.atan2(tp[1] - y, tp[0] - x) : -Math.PI / 2;
    ctx.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - u)).toFixed(2)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, R * (1.2 + u * 1.2), 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, R, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = "#111114"; ctx.lineWidth = Math.max(2, R * 0.16); ctx.stroke();
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x - Math.cos(dir) * R * 0.35, y - Math.sin(dir) * R * 0.35, R * 0.14, 0, 2 * Math.PI); ctx.fillStyle = "#111114"; ctx.fill();
    for (const f of [0.38, 0.66]) {
      ctx.lineWidth = Math.max(2, R * 0.16);
      ctx.beginPath(); ctx.arc(x - Math.cos(dir) * R * 0.35, y - Math.sin(dir) * R * 0.35, R * f, dir - 0.75, dir + 0.75); ctx.stroke();
    }
  }
}

/* A COURTESY GAP, MADE VISIBLE (sim/courtesy.js). The player has a second
   or two to act on it, and a real driver's cue -- a flash of the lights, a
   hand, a car dropping back a few metres -- is invisible at these zooms,
   so it is a map symbol in the horn's family, read the same way:
   - over the car letting them in, a BADGE: a green disc with a black rim
     and two bold white chevrons pointing into the gap, a ring pulsing
     out once a second for as long as the offer stands -- never under
     11 px, exactly the horn's size;
   - ON THE ROAD, THE GAP ITSELF: a green patch a car and a half long in
     front of that car's nose, in its lane, outlined in white -- where to
     go, not only who is offering.
   Green and white, which nothing else drawn on the road uses together
   (a green light is a lamp, never a disc with a rim); over the world, as
   the horn is. */
/* A RIVAL'S NAME (sim/rivals.js), over their car: a pill in their colour,
   bold, never under 12 px of type -- a map label, so they can be picked out
   from across the screen before their driving gives them away. Higher than
   the horn and courtesy badges, which sit just over the roof. */
/* THE WAY TO GO (sim/route.js): the route ahead as a bold line along the
   lanes the player is to drive, and a pin where they are going -- drawn
   over the world, as information is, so a building cannot hide the way.
   Width never under 4 px; the pin is the horn badge's size. */
export function paintRoute(ctx, view, scene, k) {
  const pts = scene.route, dest = scene.dest;
  if (pts?.length > 1) {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const [wd, col] of [[Math.max(7, 0.9 * k), "rgba(10,10,12,0.45)"], [Math.max(4, 0.55 * k), "rgba(127,211,255,0.8)"]]) {
      ctx.lineWidth = wd; ctx.strokeStyle = col; ctx.beginPath();
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = view.into(p.x, p.y, (p.z ?? 0) + 0.05, PT); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
      ctx.stroke();
    }
  }
  if (dest) {
    const [x, y] = view.into(dest.x, dest.y, (dest.z ?? 0) + 3, [0, 0]), [gx, gy] = view.into(dest.x, dest.y, dest.z ?? 0, [0, 0]);
    const R = Math.max(11, 0.75 * k);
    ctx.strokeStyle = "#111114"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(x, y + R); ctx.stroke();
    ctx.fillStyle = "#7fd3ff"; ctx.beginPath(); ctx.arc(x, y, R, 0, 2 * Math.PI); ctx.fill();
    ctx.lineWidth = Math.max(2, R * 0.16); ctx.stroke();
    ctx.fillStyle = "#111114"; ctx.beginPath(); ctx.arc(x, y, R * 0.35, 0, 2 * Math.PI); ctx.fill();
  }
}

export function paintNames(ctx, view, scene, k) {
  for (const a of scene.actors ?? []) {
    if (!a.name) continue;
    const [x, y] = view.into(a.x, a.y, (a.z ?? 0) + (a.height ?? 1.5) + 3.4, [0, 0]);
    const size = Math.max(12, Math.min(18, 0.6 * k));
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    const w = ctx.measureText(a.name).width + size, h = size * 1.5;
    ctx.fillStyle = a.colour ?? "#ffffff";
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#111114"; ctx.stroke();
    const c = (a.colour ?? "#ffffff").replace("#", ""), lum = (0.299 * parseInt(c.slice(0, 2), 16) + 0.587 * parseInt(c.slice(2, 4), 16) + 0.114 * parseInt(c.slice(4, 6), 16)) / 255;
    ctx.fillStyle = lum > 0.6 ? "#111114" : "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(a.name, x, y + 1);
  }
}

export function paintCourtesy(ctx, canvas, view, scene, k) {
  const t = scene.t ?? 0;
  for (const a of scene.actors ?? []) {
    if (!a.courtesy) continue;
    const h = ((a.heading ?? 0) * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h), rx = -fy, ry = fx;
    const L = a.length ?? 4.5, z = (a.z ?? 0) + 0.05;
    const n0 = L / 2 + 1, n1 = n0 + 7, half = 1.25;
    const corner = (u, v) => view.into(a.x + fx * u + rx * v, a.y + fy * u + ry * v, z, [0, 0]);
    const q = [corner(n0, -half), corner(n1, -half), corner(n1, half), corner(n0, half)];
    const pulse = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI);
    ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (const p of q.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath();
    ctx.fillStyle = `rgba(34,190,84,${(0.35 + 0.25 * pulse).toFixed(2)})`; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(10,10,12,0.85)"; ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    /* The badge, and the direction the gap lies in on the screen. */
    const [x, y] = view.into(a.x, a.y, (a.z ?? 0) + (a.height ?? 1.5) + 1.6, [0, 0]);
    const g = view.into(a.x + fx * (n0 + n1) / 2, a.y + fy * (n0 + n1) / 2, z, [0, 0]);
    const dir = Math.atan2(g[1] - y, g[0] - x);
    const R = Math.max(11, 0.75 * k);
    const u = t % 1;
    ctx.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - u)).toFixed(2)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, R * (1.2 + u * 1.2), 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = "#22be54"; ctx.beginPath(); ctx.arc(x, y, R, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = "#111114"; ctx.lineWidth = Math.max(2, R * 0.16); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2.5, R * 0.2); ctx.lineCap = "round"; ctx.lineJoin = "round";
    const c = Math.cos(dir), s = Math.sin(dir), w = R * 0.42;
    for (const off of [-0.28, 0.22]) {
      const tx = x + c * R * off, ty = y + s * R * off;
      ctx.beginPath();
      ctx.moveTo(tx - c * w * 0.6 - s * w, ty - s * w * 0.6 + c * w);
      ctx.lineTo(tx + c * w * 0.4, ty + s * w * 0.4);
      ctx.lineTo(tx - c * w * 0.6 + s * w, ty - s * w * 0.6 - c * w);
      ctx.stroke();
    }
  }
}

/* Through the view's `into` where it has one (project.js viewOf hangs it
   on P): the same point, written into scratch rather than a new array. */
const QP = [0, 0], QQ = [0, 0];
const proj = (P, x, y, z, o) => (P.into ? P.into(x, y, z, o) : P(x, y, z));
function quad(ctx, P, a, b, c, d) {
  ctx.beginPath();
  let p = proj(P, a.x, a.y, a.z, QP); ctx.moveTo(p[0], p[1]);
  p = proj(P, b.x, b.y, b.z, QP); ctx.lineTo(p[0], p[1]);
  p = proj(P, c.x, c.y, c.z, QP); ctx.lineTo(p[0], p[1]);
  p = proj(P, d.x, d.y, d.z, QP); ctx.lineTo(p[0], p[1]);
  ctx.closePath();
}
function seg(ctx, P, a, b) {
  const p = proj(P, a.x, a.y, a.z, QP), q = proj(P, b.x, b.y, b.z, QQ);
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
}
/* A SEGMENT ADDED TO THE PATH BEING BUILT, not stroked: the lane markings of one road piece are one path per style and one stroke (17-18 Nov 2026, the lead's second candidate for the frame's 33 ms: the markings were 1,696 of a frame's 3,944 canvas calls, a beginPath, moveTo, lineTo and stroke apiece). The same segments, the same style, the same order; only the strokes are fewer. */
function segAdd(ctx, P, a, b) {
  const p = proj(P, a.x, a.y, a.z, QP), q = proj(P, b.x, b.y, b.z, QQ);
  ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
}

/* =====================================================================
   ONE FRAME.

   `scene` is { roads: [{ road, cars: [{ s, v, weave, id, dir }] }],
   terrain, cam, k, tilt } -- positions in metres, from the sim, with `s`
   already carried forward by the time since the last tick so motion is
   smooth at the display's rate rather than at the sim's.
   ===================================================================== */
/* A SIDEWALK PIECE IS THE SAME POLYGON EVERY FRAME, so it is built once
   per sidewalk and piece size and kept: rebuilt per frame it was three
   arrays and a dozen points for every piece in the city, on screen or
   not. Kept on the sidewalk object itself, so a new map's are new. */
const piecesOf = new WeakMap();
/* Geometry that never changes, kept on the object it belongs to: a sign's
   boxes, a building's, a bus stop's. */
const FAR_SIDE = new WeakMap();
function farSideOf(s, j) {
  let f = FAR_SIDE.get(s);
  if (!f) {
    const h = (s.heading * Math.PI) / 180, ux = Math.cos(h), uy = Math.sin(h);
    const d = (s.at.x - j.at.x) * ux + (s.at.y - j.at.y) * uy;
    f = { ...s, at: { ...s.at, x: s.at.x - 2 * d * ux, y: s.at.y - 2 * d * uy }, farSide: true };
    FAR_SIDE.set(s, f);
  }
  return f;
}
const SIGN_GEOM = new WeakMap(), PROP_BOX = new WeakMap(), STOP_BOX = new WeakMap();
function sidewalkPiece(w, i0, i1) {
  let byStart = piecesOf.get(w);
  if (!byStart) piecesOf.set(w, (byStart = new Map()));
  const id = i0 * 100003 + i1;
  let poly = byStart.get(id);
  if (!poly) {
    poly = [...w.inner.slice(i0, i1 + 1), ...w.outer.slice(i0, i1 + 1).reverse()].map((q) => ({ x: q.x, y: q.y, z: q.z ?? 0 }));
    byStart.set(id, poly);
  }
  return poly;
}

/* `skip` (DECISIONS 10.138) is a bisect for the device: the canvas's cost is rasterising, which a main-thread timeline cannot see, so a debug chip leaves part of the scene undrawn and the counter's `other` says what that part cost. null draws everything (the default, and what every check sees); "ground" leaves out the terrain cells; "height" paints only the floor (layer 0: ground and road surfaces), no cars, buildings or props; "all" paints no item at all. */
/* `look: "game"` (WORK-game-slice10) turns on the game's own paint for people, signs and intersections (iso/gamelook.js). Only Game.jsx passes it; absent or null, every branch below is skipped and the frame is what it always was. */
export function drawFrame(ctx, canvas, scene, { audit = false, batchMarkings = true, skip = null, look = null } = {}) {
  const game = look === "game";
  const { roads, terrain, cam, k, tilt, props = [], actors = [], junctions = [], sidewalks = [], stops = [] } = scene;
  /* THE GROUND IS THE SCENE'S, not stage 0's hill: a map supplies its
     own (flat, for now), and a deck is wherever a road stands more than
     a metre above whatever ground the scene has. */
  const groundAt = scene.groundAt ?? stage0Ground;
  /* A DECK IS DECLARED, NOT INFERRED FROM HEIGHT. A loaded map says
     which points of which road span another (load.js), which is the
     quantity that actually matters; height above the ground was a
     proxy for it, and it read a road CLIMBING a hill as a bridge in
     the air the moment the land under it was flat. Roads that carry no
     declaration -- anything hand-built rather than loaded -- keep the
     height test. */
  const isDeck = (road, i) => (typeof road.pts[i].bridge === "boolean" ? road.pts[i].bridge : road.pts[i].z - groundAt(road.pts[i].x, road.pts[i].y) > 1.0);
  /* WHERE THE DRAW'S TIME GOES (15 October): building the list of what is
     on screen (the cull and the items), sorting it, painting it, and the
     overlays -- and what was drawn against what exists, so a cull that
     reports right but saves nothing would show. */
  const clock = typeof performance !== "undefined" ? () => performance.now() : () => 0;
  const tStart = clock();
  const counts = { cells: 0, segments: 0, cars: 0, props: 0 };
  /* The view: rotated by `scene.rot` degrees about the camera when a
     chase camera asks for it, and the depth key with it. */
  const view = viewOf(k, cam, scene.rot ?? 0, canvas, { centreY: scene.centreY ?? 0.55 });
  const P = view.P, depthOf = view.key;
  const rotDeg = scene.rot ?? 0;
  const margin = 40 * k;
  const onScreen = (x, y, z) => view.onScreen(x, y, z, margin);
  const items = [];
  /* The largest depth key over a polygon, without an array of keys. */
  const maxKey = (poly) => { let m = -Infinity; for (const q of poly) { const d = depthOf(q.x, q.y, q.z); if (d > m) m = d; } return m; };
  /* FAR: THE WHOLE CITY AT ONCE (the free camera, iso/freecam.js). Below
     LOD_K a lane is under three pixels, and drawing a car as two shaded
     boxes, a road's paint, a sign's post or a flat cell of grass buys
     nothing anybody can see -- measured, the whole stand-in city was
     297,000 canvas calls and 38 ms of script a frame on a desktop
     (tools/measure/freecam-perf.mjs). So a car is one dot in its colour,
     markings and signs are left out, a road is one filled ribbon, a
     building its roof, and flat grass one quad under the lot. Nothing's
     depth key changes, so the painter's order is the one verify-paint
     holds at every zoom. Never a zoom cap: seeing the whole city is the
     point. */
  const far = k < LOD_K, flat = k < FLAT_K;
  /* RELIEF (relief.js, DECISIONS 10.87): the brightness multiplier of a surface from its own gradient, lit from the viewer's side. Not in the flat tier. */
  const RL = flat ? null : reliefLight(view.rot);
  const relief = (n) => (RL && n.z !== 0 ? reliefFactor(-n.x / n.z, -n.y / n.z, RL) : 1);
  /* The same for a polygon, from Newell's normal (any winding, any number of corners), with no object made. */
  const reliefOfPoly = (poly) => {
    if (!RL) return 1;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0, m = poly.length; i < m; i++) {
      const p = poly[i], q = poly[(i + 1) % m], pz = p.z ?? 0, qz = q.z ?? 0;
      nx += (p.y - q.y) * (pz + qz); ny += (pz - qz) * (p.x + q.x); nz += (p.x - q.x) * (p.y + q.y);
    }
    return nz === 0 ? 1 : reliefFactor(-nx / nz, -ny / nz, RL);
  };
  if (flat && terrain.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    if (terrain.xs) { x0 = terrain.xs[0]; x1 = terrain.xs[terrain.xs.length - 1]; y0 = terrain.ys[0]; y1 = terrain.ys[terrain.ys.length - 1]; }   // a grid terrain: its first and last vertex are the extremes the walk over every corner found
    else for (const c of terrain) for (const q of c) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    const g = [{ x: x0, y: y0, z: 0 }, { x: x1, y: y0, z: 0 }, { x: x1, y: y1, z: 0 }, { x: x0, y: y1, z: 0 }];
    items.push({ layer: 0, key: -Infinity, tag: audit && { kind: "cell", poly: g }, paint: () => { quad(ctx, P, g[0], g[1], g[2], g[3]); ctx.fillStyle = shade(C.grass, { x: 0, y: 0, z: 1 }, 0.35); ctx.fill(); } });
  }

  ctx.fillStyle = "#1b1e23";
  ctx.fillRect(0, 0, canvas.w, canvas.h);

  /* The ground, culled to the view. Slightly lighter where it faces the
     light so the hill's shape is visible as shape and not only as a road
     that climbs. */
  /* ONE CELL ON SCREEN, past the cull -- a closure in the loop body was a scope built for every cell in the city. */
  const cellItem = (a, b, c, d) => {
    const n = cross(sub(b, a), sub(d, a));
    /* KEYED BY ITS FARTHEST CORNER. Ground cells are big and the road
       lies on them, so a cell keyed by its centre could land after a
       road segment it overlaps and paint the grass over the tarmac --
       which is what the first frame did. Keyed by the far corner a cell
       only follows things that are wholly nearer than all of it. */
    const key = Math.min(depthOf(a.x, a.y, a.z), depthOf(b.x, b.y, b.z), depthOf(c.x, c.y, c.z), depthOf(d.x, d.y, d.z));
    /* Height reads two ways at once: slopes facing the light are
       brighter, and the ground pales as it rises, the way a map tints
       its contours. A ten-metre hill on a flat colour is invisible. */
    const zc = (a.z + b.z + c.z + d.z) / 4;
    const tone = mix(C.grass, "#9fb86a", Math.min(1, zc / 14));
    counts.cells++;
    if (skip !== "ground") items.push({ layer: 0, key, tag: audit && { kind: "cell", poly: [a, b, c, d] }, paint: () => { quad(ctx, P, a, b, c, d); ctx.fillStyle = shade(tone, n, 0.35, relief(n)); ctx.fill(); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.5; ctx.stroke(); } });
  };
  /* THE TERRAIN WALK IS THE SIZE OF THE VIEW, NOT OF THE MAP (17 Nov 2026; Jay's counter: a frame 33 ms past the step, the same at 100 and 160 cars; measured: this loop was 95% of the draw's script, 13 ms a frame on the desk, because it tested all 329,208 cells of the generated road
     to find about 89, as SIMULATOR 1.2.12 had written down on 15 October for a map a tenth the size). A terrain built by `terrain()` carries its grid; the cells a canvas can show lie inside `view.groundRect` of the terrain's own heights, so only that index range is visited, in the same row-major order, with the SAME on-screen test inside it, so the items, their order and every pixel are what the full walk made
     (tools/verify-terrainindex.mjs holds that cell for cell). The flat (far) tier, and any terrain without a grid, walk everything as before. */
  const visitCell = (cell) => {
    const a = cell[0], b = cell[1], c = cell[2], d = cell[3];   // not destructured: that is an iterator per cell in the city, on screen or not
    if (flat && Math.abs(a.z) < 0.05 && Math.abs(b.z) < 0.05 && Math.abs(c.z) < 0.05 && Math.abs(d.z) < 0.05) return;   // flat: the quad under the lot
    if (onScreen(a.x, a.y, a.z) || onScreen(c.x, c.y, c.z)) cellItem(a, b, c, d);
  };
  /* A GRID TERRAIN IS VISITED FROM ITS ARRAYS: a cell's two test corners (its first and far ones) and its four heights are read from the typed arrays and the cell is BUILT only if it is drawn, so a frame allocates for the hundred cells it shows and not for the three hundred thousand it considers (iso/road.js GridTerrain). The test is `visitCell`'s own, term for term. */
  let visited = 0;
  const visitIdx = (idx) => {
    visited++;
    const nx = terrain.xs.length - 1, j = Math.floor(idx / nx), i = idx - j * nx, w = nx + 1, xs = terrain.xs, ys = terrain.ys, zs = terrain.zs;
    const za = zs[j * w + i], zb = zs[j * w + i + 1], zc = zs[(j + 1) * w + i + 1], zd = zs[(j + 1) * w + i];
    if (flat && Math.abs(za) < 0.05 && Math.abs(zb) < 0.05 && Math.abs(zc) < 0.05 && Math.abs(zd) < 0.05) return;   // flat: the quad under the lot
    if (onScreen(xs[i], ys[j], za) || onScreen(xs[i + 1], ys[j + 1], zc)) { const cell = terrain.cellAt(idx); cellItem(cell[0], cell[1], cell[2], cell[3]); }
  };
  const grid = terrain.grid;
  if (grid && terrain.xs) {
    let j0 = 0, j1 = grid.ny - 1, i0 = 0, i1 = grid.nx - 1;
    if (!flat) {
      const r = view.groundRect(grid.zMin, grid.zMax, margin), cs = grid.cell;
      /* A cell shows if its first corner (x, y) or its far corner (x + cs, y + cs) is on the canvas: both lie in the rectangle, so the first corner's index runs from one cell before the rectangle to its far edge, plus slack for the accumulated float steps. */
      i0 = Math.max(0, Math.floor((r.x0 - grid.x0) / cs) - 2); i1 = Math.min(grid.nx - 1, Math.ceil((r.x1 - grid.x0) / cs) + 1);
      j0 = Math.max(0, Math.floor((r.y0 - grid.y0) / cs) - 2); j1 = Math.min(grid.ny - 1, Math.ceil((r.y1 - grid.y0) / cs) + 1);
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) visitIdx(j * grid.nx + i);
  } else if (grid && !flat) {
    const r = view.groundRect(grid.zMin, grid.zMax, margin), cs = grid.cell;
    const i0 = Math.max(0, Math.floor((r.x0 - grid.x0) / cs) - 2), i1 = Math.min(grid.nx - 1, Math.ceil((r.x1 - grid.x0) / cs) + 1);
    const j0 = Math.max(0, Math.floor((r.y0 - grid.y0) / cs) - 2), j1 = Math.min(grid.ny - 1, Math.ceil((r.y1 - grid.y0) / cs) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { visited++; visitCell(terrain[j * grid.nx + i]); }
  } else for (const cell of terrain) { visited++; visitCell(cell); }
  counts.visited = visited;

  /* THE FLOOR IS ITS OWN LAYER (22 September). The maintainer: "traffic
     disappears under the intersections and occasionally under the road
     while traveling." Every car used to carry a fixed pad of 10 past its
     own centre so it would sort after the segment it stood on, whose
     key is that segment's nearest corner. The pad was sized, without
     anybody saying so, for a 7.2 m road: a two-lane road across the
     view puts its nearest corner 10.2 key units past a car in its
     middle, a junction surface 20 or more, and the sort put the car
     first and the tarmac over it. Measured before the fix in
     verify-paint.mjs: 706 misdrawn car-frames in 96, and 46 of them at
     the fixed view, so the camera's rotation was not the cause, only
     the thing that made every orientation happen. A bigger pad would
     break at the next width.

     So: a flat surface at ground level can never hide a thing standing
     on or above it, whatever its size, and it is painted first. Ground
     cells, ground-level road segments and junction surfaces are layer
     0, sorted among themselves by the rules that keep tarmac over grass
     and the box over the ribbons; everything with height -- cars,
     signs, props, piers, and DECKS, which can hide what is under them
     -- is layer 1, sorted by depth. A deck is cut into pieces no wider
     than a lane and half a segment long, so its nearest corner is never
     far from a car on it, and a car on a deck is keyed past the widest
     piece's own key span, measured from the pieces as built rather than
     typed. A car under a deck needs nothing: the piece over it is a
     deck's height further into the screen by construction. */
  /* SIDEWALKS (map/sidewalks.js): flat, at the road's height, beside its
     curb and never on any road's surface, so among the flat things they
     only ever overlap the grass -- keyed like a road segment, by the
     nearest corner, they follow every cell under them. A few segments to
     a piece, so a long street is not a hundred canvas calls; far out,
     one piece a sidewalk. */
  /* A sidewalk piece on screen -- its own function so the closure's
     scope is built only for the pieces that are drawn (segment, below). */
  const UP = { x: 0, y: 0, z: 1 };
  const sidewalkFill = shade(C.sidewalk, UP, 0.4);
  const sidewalkItem = (w, i0, poly) => {
    counts.segments++;
    items.push({ layer: 0, key: maxKey(poly) + 0.005, tag: audit && { kind: "sidewalk", id: `${w.id}@${i0}`, poly }, paint: () => {
      ctx.beginPath();
      for (let j = 0; j < poly.length; j++) { const q = poly[j]; view.into(q.x, q.y, q.z, PT); if (j) ctx.lineTo(PT[0], PT[1]); else ctx.moveTo(PT[0], PT[1]); }
      ctx.closePath();
      ctx.fillStyle = RL ? shade(C.sidewalk, UP, 0.4, reliefOfPoly(poly)) : sidewalkFill; ctx.fill();
      if (!flat) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke(); }
    } });
  };
  for (const w of sidewalks) {
    const per = flat ? w.pts.length : 4;
    for (let i0 = 0; i0 + 1 < w.pts.length; i0 += per) {
      const i1 = Math.min(w.pts.length - 1, i0 + per);
      const poly = sidewalkPiece(w, i0, i1);
      let seen = false;
      for (let j = 0; j < poly.length && !seen; j++) seen = onScreen(poly[j].x, poly[j].y, poly[j].z);
      if (seen) sidewalkItem(w, i0, poly);
    }
  }
  if (game && !flat) GL.curbItems(items, { sidewalks, view, onScreen, audit, ctx, k, asphalt: shade(C.asphalt, UP, 0.45) });
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
  let deckSpan = 0;   // the largest key span of any deck piece in view: how far past its centre a car on a deck must be keyed
  /* ONE ROAD SEGMENT ON SCREEN. A function of its own, called only past
     the cull, because a loop body that makes closures has V8 build their
     scope on every pass -- for every segment in the city, on screen or
     not, before the cull could skip it (tools/measure/draw-alloc.mjs). */
  const segment = (road, i) => {
    const { pts, left, right } = road;
    const a = left[i], b = left[i + 1], c = right[i + 1], d = right[i];
    const n = cross(sub(b, a), sub(d, a));
    const deck = isDeck(road, i) && isDeck(road, i + 1);
    counts.segments++;
    /* The paint on the segment: its edges, the centre line with its
       gaps, and the lines between lanes going the same way. */
    const linesEach = () => {
      ctx.lineWidth = Math.max(1, 0.15 * k);
      ctx.strokeStyle = "rgba(250,250,242,0.8)";
      /* A ONE-WAY ROAD has no centre line: its LEFT edge is yellow and its
         right edge white, as on a real one-way carriageway -- which also
         says which way it runs. */
      /* ...on a road with a shoulder (map/load.js), the white and yellow edges are where the lanes end (`edgeR`, `edgeL`), the shoulder's asphalt beyond them. */
      if (road.oneWay) { seg(ctx, P, road.edgeR?.[i] ?? d, road.edgeR?.[i + 1] ?? c); ctx.strokeStyle = C.yellow; seg(ctx, P, road.edgeL?.[i] ?? a, road.edgeL?.[i + 1] ?? b); }
      else { seg(ctx, P, a, b); seg(ctx, P, d, c); }
      /* THE CENTRE LINE SAYS WHAT KIND OF ROAD THIS IS, the way it does
         on a real one: an arterial carries a solid double yellow, a
         collector the broken single, a residential street nothing at
         all. The cheapest of the cues that make three roads feel like
         three kinds of place (SIMULATOR.md 1.1.10). */
      /* Where a turn bay opens the median, the line moves to its far
         side (map/bays.js `centre`); elsewhere it is the centreline. */
      const mid = road.centre ?? pts;
      if (road.oneWay) { /* no centre line */ }
      else if (road.kind === "arterial" || road.kind === "highway") {
        const p0 = mid[i], p1 = mid[i + 1], len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
        const ox = (-(p1.y - p0.y) / len) * 0.14, oy = ((p1.x - p0.x) / len) * 0.14;
        ctx.strokeStyle = C.yellow;
        for (const s of [-1, 1]) seg(ctx, P, { x: p0.x + s * ox, y: p0.y + s * oy, z: p0.z }, { x: p1.x + s * ox, y: p1.y + s * oy, z: p1.z });
      } else if (road.kind !== "residential" && i % 3 !== 2) { ctx.strokeStyle = C.yellow; seg(ctx, P, mid[i], mid[i + 1]); }
      /* A null point is a stretch where the lanes either side are not
         yet apart -- a bay lying on its neighbour before its taper. */
      if (road.laneLines && i % 2 === 0) { ctx.strokeStyle = "rgba(250,250,242,0.75)"; for (const line of road.laneLines) if (line[i] && line[i + 1]) seg(ctx, P, line[i], line[i + 1]); }
    };
    /* THE MARKINGS, BATCHED (the same lines `linesEach` strokes one at a time, in the same order and styles): the edge lines in one stroke, the centre line(s) in one, the lane lines in one. `verify-markings` holds the two to the same segments, style by style. */
    const lines = () => {
      ctx.lineWidth = Math.max(1, 0.15 * k);
      ctx.strokeStyle = "rgba(250,250,242,0.8)";
      ctx.beginPath();
      if (road.oneWay) { segAdd(ctx, P, road.edgeR?.[i] ?? d, road.edgeR?.[i + 1] ?? c); ctx.stroke(); ctx.strokeStyle = C.yellow; ctx.beginPath(); segAdd(ctx, P, road.edgeL?.[i] ?? a, road.edgeL?.[i + 1] ?? b); ctx.stroke(); }
      else { segAdd(ctx, P, a, b); segAdd(ctx, P, d, c); ctx.stroke(); }
      const mid = road.centre ?? pts;
      if (road.oneWay) { /* no centre line */ }
      else if (road.kind === "arterial" || road.kind === "highway") {
        const p0 = mid[i], p1 = mid[i + 1], len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
        const ox = (-(p1.y - p0.y) / len) * 0.14, oy = ((p1.x - p0.x) / len) * 0.14;
        ctx.strokeStyle = C.yellow; ctx.beginPath();
        for (const s of [-1, 1]) segAdd(ctx, P, { x: p0.x + s * ox, y: p0.y + s * oy, z: p0.z }, { x: p1.x + s * ox, y: p1.y + s * oy, z: p1.z });
        ctx.stroke();
      } else if (road.kind !== "residential" && i % 3 !== 2) { ctx.strokeStyle = C.yellow; ctx.beginPath(); segAdd(ctx, P, mid[i], mid[i + 1]); ctx.stroke(); }
      if (road.laneLines && i % 2 === 0) {
        let any = false;
        for (const line of road.laneLines) if (line[i] && line[i + 1]) { if (!any) { ctx.strokeStyle = "rgba(250,250,242,0.75)"; ctx.beginPath(); any = true; } segAdd(ctx, P, line[i], line[i + 1]); }
        if (any) ctx.stroke();
      }
    };
    const fill = (p, q, r, s) => {
      quad(ctx, P, p, q, r, s);
      ctx.fillStyle = shade(C.asphalt, n, 0.45, relief(n)); ctx.fill();
      if (!flat) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke(); }   // hide the hairline between pieces
    };
    if (!deck) {
      /* KEYED BY ITS NEAREST CORNER, the mirror of the ground's rule:
         a segment follows every cell that reaches under it. */
      const key = Math.max(depthOf(a.x, a.y, a.z), depthOf(b.x, b.y, b.z), depthOf(c.x, c.y, c.z), depthOf(d.x, d.y, d.z)) + 0.01;
      items.push({ layer: 0, key, tag: audit && { kind: "road", id: `${road.id}#${i}`, poly: [a, b, c, d] }, paint: () => { fill(a, b, c, d); if (!flat) { if (batchMarkings) lines(); else linesEach(); } } });
    } else {
      const across = Math.max(1, Math.round(Math.hypot(d.x - a.x, d.y - a.y) / LANE));
      const pieces = [];
      for (let s = 0; s < across; s++) for (let h = 0; h < 2; h++) {
        const L0 = lerp(a, b, h / 2), L1 = lerp(a, b, (h + 1) / 2), R0 = lerp(d, c, h / 2), R1 = lerp(d, c, (h + 1) / 2);
        const pa = lerp(L0, R0, s / across), pb = lerp(L1, R1, s / across), pc = lerp(L1, R1, (s + 1) / across), pd = lerp(L0, R0, (s + 1) / across);
        const keys = [pa, pb, pc, pd].map((p) => depthOf(p.x, p.y, p.z));
        pieces.push({ pa, pb, pc, pd, key: Math.max(...keys) + 0.01, span: Math.max(...keys) - Math.min(...keys), outerL: s === 0, outerR: s === across - 1 });
      }
      for (const p of pieces) deckSpan = Math.max(deckSpan, p.span);
      const last = pieces.reduce((m, p) => (p.key > m.key ? p : m), pieces[0]);
      for (const p of pieces) {
        items.push({ layer: 1, key: p.key, tag: audit && { kind: "deck", id: `${road.id}#${i}`, poly: [p.pa, p.pb, p.pc, p.pd] }, paint: () => {
          /* The slab: its outer sides, a metre deep, so the deck reads as
             a thing with thickness standing in the air rather than a
             ribbon floating. */
          const drop = (q) => ({ ...q, z: q.z - 1.0 });
          for (const [e0, e1, out] of [...(p.outerL ? [[p.pa, p.pb, -1]] : []), ...(p.outerR ? [[p.pd, p.pc, 1]] : [])]) {
            quad(ctx, P, e0, e1, drop(e1), drop(e0));
            const t = sub(e1, e0);
            ctx.fillStyle = shade("#3b3f47", { x: -t.y * out, y: t.x * out, z: 0 }, 0.45); ctx.fill();
          }
          fill(p.pa, p.pb, p.pc, p.pd);
          if (p === last) lines();
        } });
      }
      /* Piers at the ends of the span, so the deck visibly stands on
         something -- and only at the ends, because the road it crosses
         runs under the middle. */
      const spanEnd = !(isDeck(road, i - 1) && i > 0) || !(i + 2 < pts.length && isDeck(road, i + 2));
      if (spanEnd) {
        const ground = { x: pts[i].x, y: pts[i].y, z: 0 };
        for (const side of [left, right]) {
          const top = { x: side[i].x * 0.85 + pts[i].x * 0.15, y: side[i].y * 0.85 + pts[i].y * 0.15, z: pts[i].z - 1.0 };
          const foot = { x: top.x, y: top.y, z: ground.z };
          const pier = boxCorners({ x: top.x, y: top.y, z: foot.z }, 0, 0, { l: 1.2, w: 1.2, h: top.z - foot.z });
          items.push({ layer: 1, key: depthOf(top.x, top.y, foot.z) + 0.01, tag: audit && { kind: "pier", at: foot }, paint: () => paintBox(ctx, view, pier, "#8a8d93") });
        }
      }
    }
  };
  for (const { road } of roads) {
    const { pts, left, right } = road;
    /* FAR: each ground-level stretch of road is ONE ribbon, its points
       thinned to about two pixels apart -- seven canvas calls a segment
       was most of the whole city's frame. Markings are not drawn this far
       out, so where two ribbons meet at a junction the tarmac is one
       colour whichever lands on top; decks keep their pieces below. */
    if (flat) {
      const stride = Math.max(1, Math.floor(2 / (k * Math.max(0.5, (road.at?.[1] ?? 5) - (road.at?.[0] ?? 0)))));
      let run = [];
      const flush = () => {
        if (run.length < 2) { run = []; return; }
        const L = run.map((i) => left[i]), R = run.map((i) => right[i]).reverse();
        const poly = [...L, ...R];
        if (poly.some((q) => onScreen(q.x, q.y, q.z))) {
          const key = maxKey(poly) + 0.01;
          counts.segments += run.length - 1;
          items.push({ layer: 0, key, tag: audit && { kind: "road", id: `${road.id}@far`, poly }, paint: () => {
            ctx.beginPath();
            for (let j = 0; j < poly.length; j++) { const q = poly[j]; view.into(q.x, q.y, q.z, PT); if (j) ctx.lineTo(PT[0], PT[1]); else ctx.moveTo(PT[0], PT[1]); }
            ctx.closePath(); ctx.fillStyle = shade(C.asphalt, { x: 0, y: 0, z: 1 }, 0.45); ctx.fill();
          } });
        }
        run = [];
      };
      for (let i = 0; i < pts.length; i++) {
        const deckHere = i + 1 < pts.length && isDeck(road, i) && isDeck(road, i + 1);
        if (deckHere) { run.push(i); flush(); continue; }
        if (i % stride === 0 || i === pts.length - 1 || (i + 1 < pts.length && isDeck(road, i + 1))) run.push(i);
      }
      flush();
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      if (flat && !(isDeck(road, i) && isDeck(road, i + 1))) continue;   // drawn above as a ribbon
      if (!onScreen(left[i].x, left[i].y, left[i].z) && !onScreen(right[i + 1].x, right[i + 1].y, right[i + 1].z)) continue;
      segment(road, i);
    }
  }

  /* JUNCTIONS: the surface where legs meet, painted over the ribbons
     that run into the node so their centre lines stop at the box; the
     stop lines where the sim holds a car; a sign beside each. Keyed a
     hair past the nearest of its corners, which is past every ribbon
     segment under it. */
  for (const j of junctions) {
    if (!j.surface.length || !onScreen(j.at.x, j.at.y, j.at.z ?? 0)) continue;
    let key = -Infinity;
    for (const p of j.surface) { const d = depthOf(p.x, p.y, p.z ?? 0); if (d > key) key = d; }
    key += 0.05;
    counts.segments++;
    items.push({ layer: 0, key, tag: audit && { kind: "junction", id: j.node, poly: j.surface.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 })) }, paint: () => {
      ctx.beginPath();
      for (let i = 0; i < j.surface.length; i++) { const p = j.surface[i]; view.into(p.x, p.y, p.z ?? 0, PT); if (i === 0) ctx.moveTo(PT[0], PT[1]); else ctx.lineTo(PT[0], PT[1]); }
      ctx.closePath();
      ctx.fillStyle = shade(C.asphalt, UP, 0.45, reliefOfPoly(j.surface)); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.lineCap = "butt";
      if (!flat) for (const l of j.lines) {
        /* MAP SYMBOLS, NOT SCALE MODELS (6 October, the maintainer: "it's
           very hard to see the state of the traffic light and the stop
           lines in general"). A real stop line is 0.45 m of paint -- two
           pixels at street zoom -- so lines are drawn the way signs are,
           larger than life with a floor in pixels.

           A SIGNAL'S LINE IS PAINTED IN ITS LIGHT: red, amber or green
           across the lane, from `movementLight` -- the call the drivers
           obey, so a left bay under its arrow shows the arrow and the
           screen cannot show a light the rules are not holding. The state
           reads off the road itself, at any zoom, without finding the
           head. Dark edges keep it off the asphalt. */
        if (l.kind === "signal") {
          const lit = movementLight(j.signal, l.base, l.intent ?? "straight", scene.t ?? 0, scene.lights?.[j.k]?.live) ?? "red";
          const w = game ? GL.stopLineWidth(k) : Math.min(20, Math.max(5, 0.9 * k));
          ctx.lineWidth = w + 2; ctx.strokeStyle = "rgba(10,10,12,0.85)"; seg(ctx, P, l.a, l.b);
          ctx.lineWidth = w; ctx.strokeStyle = LINE_LIT[lit] ?? LINE_LIT.red; seg(ctx, P, l.a, l.b);
          continue;
        }
        if (game && l.kind === "yield") { GL.paintTeeth(ctx, view, l, j, k); continue; }
        if (l.kind === "stop" || l.kind === "yield") {
          ctx.lineWidth = game ? GL.stopLineWidth(k) : Math.min(14, Math.max(3.5, 0.7 * k));
          ctx.strokeStyle = "rgba(252,252,246,0.98)";
          /* A yield line is broken -- the line a driver may roll over -- where a stop line is solid. */
          if (l.kind === "yield") ctx.setLineDash([Math.max(3, 0.6 * k), Math.max(3, 0.5 * k)]);
          seg(ctx, P, l.a, l.b);
          if (l.kind === "yield") ctx.setLineDash([]);
          continue;
        }
        /* A crosswalk bar is half a metre of paint. */
        ctx.lineWidth = game ? GL.crossBarWidth(view, l, GL.neighbourLine(j.lines, l)) : Math.max(1.5, 0.5 * k);
        ctx.strokeStyle = "rgba(250,250,242,0.95)";
        seg(ctx, P, l.a, l.b);
      }
    } });
    /* LANE ARROWS (graph.js junctionsOf): white road paint, one glyph per
       restricted lane -- a stem, and a head for each movement the lane
       may make, bent the way it goes. Painted after the whole floor
       (layer 0.5) because they lie on a road segment whose own key can
       be nearer than any point of the arrow. */
    if (!flat) for (const ar of j.arrows ?? []) {
      const h = (ar.heading * Math.PI) / 180, fx = Math.cos(h), fy = Math.sin(h), rx = -Math.sin(h), ry = Math.cos(h);
      const pt = (f, r) => ({ x: ar.at.x + fx * f + rx * r, y: ar.at.y + fy * f + ry * r, z: ar.at.z ?? 0 });
      items.push({ layer: 0.5, key: depthOf(ar.at.x, ar.at.y, ar.at.z ?? 0), paint: () => {
        ctx.strokeStyle = "rgba(250,250,242,0.9)"; ctx.fillStyle = "rgba(250,250,242,0.9)";
        ctx.lineWidth = Math.max(1.2, 0.22 * k); ctx.lineCap = "round";
        seg(ctx, P, pt(-2.2, 0), pt(0.6, 0));
        for (const m of ar.moves) {
          const side = m === "left" ? -1 : m === "right" ? 1 : 0;
          const tip = side ? pt(1.6, side * 1.1) : pt(2.4, 0);
          const from = side ? pt(0.6, 0) : pt(0.6, 0);
          seg(ctx, P, from, tip);
          /* the head: two short strokes back from the tip */
          const dx = tip.x - from.x, dy = tip.y - from.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
          const back = (a) => ({ x: tip.x - (ux * Math.cos(a) - uy * Math.sin(a)) * 0.7, y: tip.y - (uy * Math.cos(a) + ux * Math.sin(a)) * 0.7, z: tip.z });
          seg(ctx, P, tip, back(0.6)); seg(ctx, P, tip, back(-0.6));
        }
      } });
    }
    if (!flat) for (const s0 of j.signs) {
      /* FAR-SIDE SIGNALS, under the game look (Jay, 2 December: "the positioning of the lights themselves should be on the other side of the intersection, not hanging
         above the heads of drivers"). A North American signal head stands across the intersection, facing the driver it governs. The sim's sign stays where graph.js
         put it, at the approach's own corner (it is the rule at that approach, and nothing in the sim reads its position for a signal); only the drawn head moves: the
         same point reflected across the line through the intersection's centre square to the approach's travel, so it keeps its side of the road and lands past the
         box. One head per corner still: each approach's far-right corner is a different one. */
      const s = game && s0.kind === "signal" ? farSideOf(s0, j) : s0;
      /* A post and a face: the face a flat box at eye height, red for a
         stop, turned to the driver it faces. Drawn as a map symbol, a
         little larger than life, as every sign here is.

         A SIGNAL IS THE SAME POST WITH THREE LENSES, and the lit one is
         read from the clock -- `lightAt` on the node's own plan, the
         same call the sim's drivers obey, so the screen cannot show a
         green to a driver the rules are holding. A state the engine can
         produce and the screen cannot express is a lie about what
         happened (CLAUDE.md), and a red nobody can see is exactly that. */
      /* A SIGN'S GEOMETRY NEVER CHANGES: built once per sign and kept (it was
         a dozen boxes per signal head, every frame, on screen or not
         visible -- tools/measure/draw-alloc.mjs). */
      let geom = SIGN_GEOM.get(s);
      if (!geom) {
        const isLight = s.kind === "signal";
        const postH = isLight ? 2.6 : 1.7;
        const post = boxCorners({ x: s.at.x, y: s.at.y, z: s.at.z ?? 0 }, s.heading, 0, { l: 0.12, w: 0.12, h: postH });
        const lens = isLight ? ["red", "amber", "green"].map((c, i) => ({
          c,
          box: boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + postH + 1.5 - i * 0.68 }, s.heading + 90, 0, { l: 0.6, w: 0.14, h: 0.6 }),
          mid: { x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + postH + 1.8 - i * 0.68 },
        })) : null;
        /* The head as a map symbol: lenses 0.6 m (life is about 0.3), the housing round them. */
        const housing = isLight ? boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + postH + 0.06 }, s.heading + 90, 0, { l: 0.8, w: 0.18, h: 2.1 }) : null;
        /* A PROTECTED LEFT has its own lens beside the stack, toward the
           road -- lit green or amber by `arrowAt`, the same call the
           left-turners obey (signal.js). */
        const hasArrow = isLight && !!j.signal?.arrows?.[s.base];
        const hr = ((s.heading + 90) * Math.PI) / 180;
        const arrowLens = hasArrow ? boxCorners({ x: s.at.x - Math.cos(hr) * 0.45, y: s.at.y - Math.sin(hr) * 0.45, z: (s.at.z ?? 0) + postH + 0.06 }, s.heading + 90, 0, { l: 0.34, w: 0.12, h: 0.34 }) : null;
        const face = isLight ? null : boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + 1.7 }, s.heading + 90, 0, { l: 0.9, w: 0.12, h: 0.9 });
        /* The ALL-WAY plate: a white tab under the octagon (graph.js). */
        /* NO LEFT TURN: a white face crossed by a red band -- a map symbol. */
        /* SPEED LIMIT: a white board, taller than wide, the number drawn on it. */
        const speedBoard = s.kind === "speed-limit" ? boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + 1.6 }, s.heading + 90, 0, { l: 0.75, w: 0.1, h: 0.9 }) : null;
        /* ONE WAY: a black board along the road with a white bar (graph.js
           derives it from the road's `oneWay`); DO NOT ENTER: red, white bar. */
        const oneWay = s.kind === "one-way" ? boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + 1.9 }, s.heading + 90, 0, { l: 1.3, w: 0.1, h: 0.45 }) : null;
        const oneWayBar = s.kind === "one-way" ? boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + 2.06 }, s.heading + 90, 0, { l: 1.0, w: 0.14, h: 0.12 }) : null;
        const band = s.kind === "no-left-turn" || s.kind === "do-not-enter" ? boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + 2.08 }, s.heading + 90, 0, { l: 0.95, w: 0.14, h: 0.14 }) : null;
        const plate = s.allWay ? boxCorners({ x: s.at.x, y: s.at.y, z: (s.at.z ?? 0) + 1.3 }, s.heading + 90, 0, { l: 0.7, w: 0.1, h: 0.3 }) : null;
        geom = { isLight, postH, post, lens, housing, hasArrow, arrowLens, face, speedBoard, oneWay, oneWayBar, band, plate };
        SIGN_GEOM.set(s, geom);
      }
      const { isLight, postH, post, lens, housing, arrowLens, face, speedBoard, oneWay, oneWayBar, band, plate } = geom;
      if (game) { if (s.farSide) GL.armItems(items, { s, near: s0, j, ctx, view, scene, k, audit, depthOf }); else GL.signItems(items, GAME_HELPERS, { s, j, geom, ctx, view, canvas, scene, k, audit, depthOf }); continue; }
      items.push({ layer: 1, key: depthOf(s.at.x, s.at.y, s.at.z ?? 0) + 0.01, tag: audit && { kind: "sign", at: s.at }, paint: () => {
        paintBox(ctx, view, post, "#9a9da3");
        if (s.kind === "speed-limit") {
          paintBox(ctx, view, speedBoard, "#f4f4ee");
          /* The number, projected onto the board's centre and sized to it. */
          const [cx, cy] = view.P(s.at.x, s.at.y, (s.at.z ?? 0) + 2.0);
          const [, ty] = view.P(s.at.x, s.at.y, (s.at.z ?? 0) + 2.35);
          const px = Math.max(6, Math.abs(cy - ty) * 1.1);
          ctx.fillStyle = "#1c1d20"; ctx.font = `700 ${px.toFixed(0)}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(String(s.kmh), cx, cy);
          return;
        }
        if (s.kind === "do-not-enter") { paintBox(ctx, view, face, "#c8322b"); paintBox(ctx, view, band, "#f4f4ee"); return; }
        if (s.kind === "one-way") { paintBox(ctx, view, oneWay, "#1c1d20"); paintBox(ctx, view, oneWayBar, "#f4f4ee"); return; }
        if (s.kind === "no-left-turn") { paintBox(ctx, view, face, "#f4f4ee"); paintBox(ctx, view, band, "#c8322b"); return; }
        if (!isLight) { if (plate) paintBox(ctx, view, plate, "#f4f4ee"); paintBox(ctx, view, face, s.kind === "stop" ? "#c8322b" : "#f2b84b"); return; }
        paintBox(ctx, view, housing, "#2a2d33");
        const lit = lightAt(j.signal, s.base, scene.t ?? 0, scene.lights?.[j.k]?.live);
        for (const l of lens) paintBox(ctx, view, l.box, l.c === lit ? LENS[l.c] : DARK[l.c]);
        /* THE LIT LENS GLOWS: a disc in its colour round it, never under a few pixels, so the state reads from across the screen. */
        let on = null;
        for (const l of lens) if (l.c === lit) on = l;
        if (on) {
          view.into(on.mid.x, on.mid.y, on.mid.z, PT);
          const r = Math.max(4, 0.55 * k);
          ctx.fillStyle = GLOW[lit]; ctx.beginPath(); ctx.arc(PT[0], PT[1], r * 1.6, 0, 2 * Math.PI); ctx.fill();
          ctx.fillStyle = LENS[lit]; ctx.beginPath(); ctx.arc(PT[0], PT[1], r, 0, 2 * Math.PI); ctx.fill();
          ctx.strokeStyle = "rgba(10,10,12,0.8)"; ctx.lineWidth = 1; ctx.stroke();
        }
        if (arrowLens) { const a = arrowAt(j.signal, s.base, scene.t ?? 0, scene.lights?.[j.k]?.live); paintBox(ctx, view, arrowLens, a ? LENS[a] : DARK.green); }
        /* THE LOOP HAS SEEN YOU (the maintainer, 8 October: "a small
           indicator on the thing that is interacting with you well"): a
           cyan mark on top of the head of the approach whose loop detects
           the player -- standing on the stop-line loop, or coming on over
           the advance loop (actuated.js). Not a signal colour, so it can
           never be read as the light. */
        if (scene.lights?.[j.k]?.saw?.[s.base]) {
          view.into(s.at.x, s.at.y, (s.at.z ?? 0) + postH + 2.45, PT);
          const r = Math.max(3.5, 0.42 * k);
          ctx.fillStyle = "rgba(63,208,255,0.35)"; ctx.beginPath(); ctx.arc(PT[0], PT[1], r * 1.7, 0, 2 * Math.PI); ctx.fill();
          ctx.fillStyle = "#3fd0ff"; ctx.beginPath(); ctx.arc(PT[0], PT[1], r, 0, 2 * Math.PI); ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.5; ctx.stroke();
        }
      } });
    }
  }

  /* CARS GIVEN AS POSES: a car on a map is somewhere on a path through
     a node, not at a distance along one road, so the sim hands the
     renderer where it is and which way it faces. Drawn exactly as the
     others, keyed the same way. */
  /* A CAR'S KEY: its own centre, a hair past -- the floor is painted
     already, so nothing at ground level needs allowing for. A car on a
     deck is keyed past the widest deck piece's span, so it follows the
     piece it stands on whatever the piece's orientation to the view. */
  const carKey = (at) => depthOf(at.x, at.y, at.z) + (at.z - groundAt(at.x, at.y) > 1.0 ? deckSpan + 0.02 : 0.01);
  /* ONE ROAD USER ON SCREEN, past the cull: as for a segment, so the
     city's parked cars off screen build nothing (draw-alloc.mjs). */
  const actorItem = (a, px, py) => {
    counts.cars++;
    const at = { x: a.x, y: a.y, z: a.z ?? 0 };
    /* Quantised RELATIVE TO THE VIEW, to 32 steps. This was for a 32-heading sprite set, a premise retired on 13 November; for a box the code builds it
       is only a loss of smoothness (an 11.25 degree snap), and it also hides the path polyline's sub-degree heading staircase. Kept, not decided. */
    const deg = quantise(a.heading + rotDeg) - rotDeg;
    /* Far: a person is under a pixel -- except somebody struck, who is a
       dot that flashes, so it is never missed. A car is one dot. */
    if (far) {
      if (a.ped && !a.struck) return;
      const colour = a.struck ? (Math.floor((scene.t ?? 0) * 2) % 2 ? "#ff8a1e" : "#5a2a08") : a.colour ?? CAR_COLOURS[(a.n ?? 0) % CAR_COLOURS.length];
      const r = Math.max(1.5, (a.length ?? CAR_LEN) * k * 0.6);
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: a.ped ? "ped" : "car", id: a.id ?? a.n, at }, paint: () => { ctx.fillStyle = colour; ctx.fillRect(px - r / 2, py - r / 2, r, r); } });
      return;
    }
    /* A PERSON: a narrow upright box, 0.5 m square and 1.7 m tall. */
    if (a.ped) {
      if (game) { items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "ped", id: a.id, at }, paint: GL.personPaint(GAME_HELPERS, { ctx, view, a, at, deg, t: scene.t ?? 0, k }) }); return; }
      /* Struck: lying on the road, flashing like a wreck's hazards. */
      const person = a.struck ? boxCorners(at, deg, 0, { l: 1.7, w: 0.5, h: 0.3 }) : boxCorners(at, deg, 0, { l: 0.5, w: 0.5, h: 1.7 });
      const colour = a.struck ? (Math.floor((scene.t ?? 0) * 2) % 2 ? "#ff8a1e" : "#5a2a08") : PED_COLOURS[(a.n ?? 0) % PED_COLOURS.length];
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "ped", id: a.id, at }, paint: () => paintBox(ctx, view, person, colour) });
      return;
    }
    const colour = a.colour ?? CAR_COLOURS[(a.n ?? 0) % CAR_COLOURS.length];
    /* A TRUCK (sim/traffic.js VEHICLES): a cargo box behind a cab, both
       from the vehicle's own length and width. Two boxes side by side in
       plan, so they are painted far one first, by the same depth key the
       world is sorted by. */
    /* A BUS (sim/buses.js): one long box in its livery, a dark band of
       windows along it, from the vehicle's own dimensions. */
    /* SLICE 34, THE RIG (game/rigdraw.js): the trailer one long white box; the tractor a tall cab in its paint at the front of its own length, the rest under the trailer's nose. */
    if (a.kind === "trailer" || a.kind === "rigcab") {
      const L = a.length ?? 6.5, W = a.width ?? 2.6, H = a.height ?? 3.6, cabL = 3.0;
      const box = boxCorners(at, deg, 0, a.kind === "trailer" ? { l: L, w: W, h: H } : { l: cabL, w: W - 0.1, h: H, back: -(L - cabL) / 2 }, 0, null);
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "car", id: a.id ?? a.n, at }, paint: () => { paintShadow(ctx, view, at, deg, L, W); paintBox(ctx, view, box, a.kind === "trailer" ? "#f2f2ee" : colour, EDGE_VEHICLE); } });
      return;
    }
    if (a.kind === "bus") {
      const L = a.length ?? 12.2, W = a.width ?? 2.6, H = a.height ?? 3.2;
      const bmx = a.body ? { ...a.body, drop: dropFor(at, deg, 0, a.body, [[{ l: L, w: W, h: H }, 0]]) } : null;
      const body = boxCorners(at, deg, 0, { l: L, w: W, h: H }, 0, bmx);
      const glass = boxCorners(at, deg, 0, { l: L - 0.6, w: W + 0.04, h: 0.9 }, H - 1.4, bmx);
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "car", id: a.id ?? a.n, at }, paint: () => { paintShadow(ctx, view, at, deg, L, W); paintBox(ctx, view, body, a.crashed ? colour : C.bus, EDGE_VEHICLE); if (!flat) paintBox(ctx, view, glass, "#2a3340"); if (!a.crashed) paintLamps(ctx, view, a, at, deg, L, W, H, H, k, scene.t ?? 0, bmx); } });
      return;
    }
    if (a.kind === "plow") {   // a snow plow (game/plow.js): an orange cab and box, the yellow blade across the front, wider than either
      const L = a.length ?? 9.4, W = a.width ?? 2.8, H = a.height ?? 3.3, w = 2.45;
      const boxes = [[{ l: L - 4.4, w, h: H * 0.75, back: 2 }, 0, a.crashed ? colour : "#e8641b"], [{ l: 3.2, w: w - 0.1, h: H * 0.85, back: -(L / 2 - 2.7) }, 0, a.crashed ? colour : "#e8641b"], [{ l: 0.5, w: W, h: 1.1, back: -(L / 2 - 0.4) }, 0, "#e2b51c"]];
      const rad = (deg * Math.PI) / 180, bmx = a.body ? { ...a.body, drop: dropFor(at, deg, 0, a.body, boxes.map(([b]) => [b, 0])) } : null;
      const parts = boxes.map(([b, z, col]) => [boxCorners(at, deg, 0, b, z, bmx), col, depthOf(at.x - Math.cos(rad) * b.back, at.y - Math.sin(rad) * b.back, at.z)]).sort((p, q) => p[2] - q[2]);
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "car", id: a.id ?? a.n, at }, paint: () => { paintShadow(ctx, view, at, deg, L, W); for (const [c, col] of parts) paintBox(ctx, view, c, col, EDGE_VEHICLE); if (!a.crashed) paintLamps(ctx, view, a, at, deg, L - 1, w, H, H * 0.8, k, scene.t ?? 0, bmx); } });
      return;
    }
    if (a.kind === "truck") {
      const L = a.length ?? 9, W = a.width ?? 2.55, H = a.height ?? 3.4;
      const cabL = 2.2, boxL = L - cabL - 0.2;
      const box = { l: boxL, w: W, h: H, back: (L - boxL) / 2 }, cab = { l: cabL, w: W - 0.1, h: H * 0.8, back: -(L - cabL) / 2 };
      const rad = (deg * Math.PI) / 180, along = (d) => ({ x: at.x + Math.cos(rad) * d, y: at.y + Math.sin(rad) * d, z: at.z });
      const bmx = a.body ? { ...a.body, drop: dropFor(at, deg, 0, a.body, [[box, 0], [cab, 0]]) } : null;
      const parts = [[boxCorners(at, deg, 0, box, 0, bmx), "#e9e6df", along(-box.back)], [boxCorners(at, deg, 0, cab, 0, bmx), colour, along(-cab.back)]]
        .sort((p, q) => depthOf(p[2].x, p[2].y, p[2].z) - depthOf(q[2].x, q[2].y, q[2].z));
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "car", id: a.id ?? a.n, at }, paint: () => { paintShadow(ctx, view, at, deg, L, W); for (const [c, col] of parts) paintBox(ctx, view, c, col, EDGE_VEHICLE); if (!a.crashed) paintLamps(ctx, view, a, at, deg, L, W, H, H * 0.8, k, scene.t ?? 0, bmx); } });
      return;
    }
    const bmx = a.body ? { ...a.body, drop: dropFor(at, deg, 0, a.body, [[BODY, 0], [CABIN, BODY.h]]) } : null;
    const body = boxCorners(at, deg, 0, BODY, 0, bmx);
    const cabin = boxCorners(at, deg, 0, CABIN, BODY.h, bmx);
    /* Between the two tiers a car is its body alone: the cabin is a few pixels. */
    items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "car", id: a.id ?? a.n, at }, paint: () => { paintShadow(ctx, view, at, deg, a.length ?? BODY.l, a.width ?? BODY.w); paintBox(ctx, view, body, colour, EDGE_VEHICLE); if (!flat) paintBox(ctx, view, cabin, colour, EDGE_VEHICLE); if (!a.crashed) paintLamps(ctx, view, a, at, deg, a.length ?? BODY.l, a.width ?? BODY.w, BODY.h, BODY.h, k, scene.t ?? 0, bmx); } });
  };
  for (const a of actors) {
    if (!onScreen(a.x, a.y, a.z ?? 0)) continue;
    const q = view.into(a.x, a.y, a.z ?? 0, PT);
    actorItem(a, q[0], q[1]);
  }

  for (const { road, cars = [] } of roads) {
    for (const car of cars) {
      const along = car.dir > 0 ? car.s : road.length - car.s;
      const p = poseAt(road, along);
      const roadHeading = car.dir > 0 ? p.heading : p.heading + 180;
      /* Right of travel in plan, y down: (-sin, cos) of the heading. */
      const h = (roadHeading * Math.PI) / 180;
      const off = LANE / 2 + (car.weave ?? 0);
      const at = { x: p.x - Math.sin(h) * off, y: p.y + Math.cos(h) * off, z: p.z };
      /* A driven car points where its wheel says, not where the road does. */
      const deg = quantise(roadHeading + (car.yaw ?? 0) + rotDeg) - rotDeg;
      const grade = tilt ? (car.dir > 0 ? p.grade : -p.grade) : 0;
      const [px, py] = P(at.x, at.y, at.z);
      if (px < -margin || px > canvas.w + margin || py < -margin || py > canvas.h + margin) continue;
      counts.cars++;
      const colour = car.colour ?? CAR_COLOURS[car.n % CAR_COLOURS.length];
      const body = boxCorners(at, deg, grade, BODY);
      const cabin = boxCorners(at, deg, grade, CABIN, BODY.h);
      items.push({ layer: 1, key: carKey(at), tag: audit && { kind: "car", id: car.n, at }, paint: () => { paintBox(ctx, view, body, colour); paintBox(ctx, view, cabin, colour); } });
    }
  }

  /* BUS STOPS (map/load.js `stops`): a post with a flag at the curb,
     where a bus pulls up. Too small to read far out. */
  const stopItem = (st, z) => {
    let sb = STOP_BOX.get(st);
    if (!sb) { const at0 = { x: st.at.x, y: st.at.y, z }; sb = { at: at0, post: boxCorners(at0, st.heading, 0, { l: 0.12, w: 0.12, h: 2.6 }), flag: boxCorners(at0, st.heading, 0, { l: 0.08, w: 0.6, h: 0.45 }, 2.1) }; STOP_BOX.set(st, sb); }
    const { at, post, flag } = sb;
    items.push({ layer: 1, key: depthOf(at.x, at.y, z) + 0.01, tag: audit && { kind: "stop", at }, paint: () => { paintBox(ctx, view, post, "#3b3f47"); paintBox(ctx, view, flag, C.bus); } });
  };
  if (!far) for (const st of stops) {
    const z = groundAt(st.at.x, st.at.y);
    if (onScreen(st.at.x, st.at.y, z)) stopItem(st, z);
  }

  /* Stand-in buildings, for the budget ramp: boxes on the ground, keyed
     like cars. */
  /* Past the cull only: a loop body that makes a closure has V8 build
     its scope on every pass, for every building in the city. */
  const propItem = (b, z) => {
    counts.props++;
    let box = PROP_BOX.get(b);
    if (!box || box.z !== z) { box = boxCorners({ x: b.x, y: b.y, z }, b.heading, 0, { l: b.l, w: b.w, h: b.h }); box.z = z; PROP_BOX.set(b, box); }
    items.push({ layer: 1, key: depthOf(b.x, b.y, z) + 0.01, tag: audit && { kind: "prop", at: { x: b.x, y: b.y, z } }, paint: far
      ? () => { quad(ctx, P, cornerOf(box, 4), cornerOf(box, 5), cornerOf(box, 6), cornerOf(box, 7)); ctx.fillStyle = "#8a8f9c"; ctx.fill(); }
      : () => paintBox(ctx, view, box, "#7d8290") });
  };
  for (const b of props) {
    const z = groundAt(b.x, b.y);
    if (onScreen(b.x, b.y, z)) propItem(b, z);   // P's test without P's array
  }

  /* The floor first, then everything with height; each by depth. */
  const tBuilt = clock();
  items.sort((a, b) => a.layer - b.layer || a.key - b.key);
  const tSorted = clock();
  for (const it of items) { if (skip === "all" || (skip === "height" && it.layer >= 0.5)) continue; it.paint(); }
  const tPainted = clock();
  paintRoute(ctx, view, scene, k);
  paintNames(ctx, view, scene, k);
  paintCourtesy(ctx, canvas, view, scene, k);
  paintHorns(ctx, canvas, view, scene, k);
  const tEnd = clock();
  let segAll = 0;
  for (const { road } of roads) segAll += Math.max(0, road.pts.length - 1);
  counts.of = { cells: terrain.length, segments: segAll, cars: actors.length, props: props.length };
  counts.ms = { build: tBuilt - tStart, sort: tSorted - tBuilt, paint: tPainted - tSorted, overlay: tEnd - tPainted };
  return { items: items.length, ...counts, ...(audit ? { order: items.map((it) => ({ ...it.tag, key: it.key })) } : {}) };
}
