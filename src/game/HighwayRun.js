/* =====================================================================
   THE HIGHWAY DRIVE ON THE SCREEN (slice 19): the loop that draws highway.js's drive and carries the player's hands into it. The shape is Game.jsx's runRound: a canvas
   (and a WebGL one under it in the 3D look), a 20 Hz accumulator, the chase camera, everything on the canvas and nothing in React state from a frame.

   The controls are the map screen's (iso/controls.js): a horizontal drag steers, the right-hand slider is the pedal, the corner taps are the stalk; three CHECK buttons
   (LEFT, MIRROR, RIGHT) at the bottom left are what lifts the fog. THE FOG IS A DRAWING: the world is stepped whole, `fogFilter` (highway.js) decides what is drawn, and a
   haze is laid over the picture with the clear cone and the zones a check lifted cut out of it.
   ===================================================================== */
import { sceneFor, actorsOf } from "../apps/MapRoad.jsx";
import { withGameBody } from "./look.js";
import { sceneArgs } from "./round.js";
import { hwTick, hwCheck, highwayVerdict, newFog, fogFilter, liftedAt, zonePolygon, CONE, LIFT_S, EXIT_NO, toExit, laneState } from "./highway.js";
import { DT } from "../sim/crossing.js";
import { pageMore, pageLeft } from "../sim/pace.js";
import { driverPose, carriedPlayer } from "../sim/drive.js";
import { poseOnGraph, limitAt } from "../sim/graph.js";
import { CAR } from "../sim/traffic.js";
import { drawFrame } from "../iso/draw.js";
import { createStage } from "./three/stage.js";
import { overlayContext, drawOverlays } from "./three/overlay.js";
import { viewOf } from "../iso/project.js";
import { newChase, chaseStep, zoomFor } from "../iso/chase.js";
import { newBody } from "../iso/body.js";
import { controls } from "../iso/controls.js";
import { drawSlider, drawWheelBar, drawSignals, drawReadout } from "../iso/hud.js";

const DPR_CAP = 2;
const AFTER_END = 600;                       // ms the drive keeps drawing after it ends [invented, the round's own]
export const CHECK_BUTTON = { w: 92, h: 56, gap: 8, margin: 16 };   // px: the three CHECK buttons, over the 44 px floor
const HAZE = "rgba(190,202,216,0.62)";       // [invented, for Jay]
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const AMBER = "#F2B84B";
export const checkRects = (size) => ["left", "mirror", "right"].map((kind, i) => ({ kind, label: kind.toUpperCase(), x: CHECK_BUTTON.margin + i * (CHECK_BUTTON.w + CHECK_BUTTON.gap), y: size.h - CHECK_BUTTON.margin - CHECK_BUTTON.h, w: CHECK_BUTTON.w, h: CHECK_BUTTON.h }));
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function gameScene(def) {
  const sc = sceneFor(...sceneArgs(def));
  if (!def.map().roads.every((r) => r.oneWay)) return sc;
  return { ...sc, junctions: sc.junctions.map((j) => (j.signs.some((s) => s.kind === "do-not-enter") ? { ...j, signs: j.signs.filter((s) => s.kind !== "do-not-enter") } : j)) };
}

/* THE EXIT'S SIGNS, in the world: the board at the gore and the advance board a kilometre out, each a green board on its posts at the right of the road, drawn with the picture. */
export function exitSigns(world, ex) {
  if (!ex?.route) return [];
  const out = [];
  for (const [d, text] of [[10, `EXIT ${EXIT_NO}`], [1000, `EXIT ${EXIT_NO}  1 KM`]]) {
    const s = Math.max(0, ex.gore - d), pose = poseOnGraph(world.course, ex.k, ex.route, s);
    const h = ((pose.heading ?? 0) * Math.PI) / 180, side = 6.5;
    out.push({ x: pose.x + Math.cos(h + Math.PI / 2) * side, y: pose.y + Math.sin(h + Math.PI / 2) * side, z: pose.z ?? 0, text });
  }
  return out;
}

export function runHighwayDrive({ canvas, gl = null, hs0, onEnd, raf: schedule = requestAnimationFrame, cancel = cancelAnimationFrame, win = typeof window !== "undefined" ? window : null }) {
  const ctx = canvas.getContext("2d"), def = hs0.def, sc = gameScene(def);
  const stage = gl ? createStage(gl) : null, over = overlayContext(ctx);
  if (stage) stage.setScene(sc);
  let hs = hs0, owed = 0, lastAt = 0, handle = 0, endAt = null, stopped = false, chase = null, haze = null;
  sc.world = hs.world; sc.me = hs.me;
  const body = newBody(), ctl = controls(), fog = newFog(), held = new Set(), btnIds = new Set();
  let flash = { kind: null, at: -1e9 };

  const fit = () => {
    const dpr = Math.min(DPR_CAP, (win && win.devicePixelRatio) || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, dpr };
  };
  const check = (kind, now) => { hs = hwCheck(hs, kind); flash = { kind, at: now }; };
  const local = (e) => { const b = canvas.getBoundingClientRect(); return { id: e.pointerId, x: e.clientX - b.left, y: e.clientY - b.top }; };
  const onDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    if (stopped || hs.end) return;
    const q = local(e), size = { w: canvas.clientWidth, h: canvas.clientHeight };
    const b = checkRects(size).find((r) => inRect(r, q.x, q.y));
    if (b) { btnIds.add(q.id); check(b.kind, performance.now()); return; }
    ctl.pointer("down", q.id, q.x, q.y, size, performance.now());
  };
  const onMove = (e) => { if (stopped || btnIds.has(e.pointerId)) return; const q = local(e); ctl.pointer("move", q.id, q.x, q.y, { w: canvas.clientWidth, h: canvas.clientHeight }, performance.now()); };
  const onUp = (e) => { if (btnIds.delete(e.pointerId)) return; const q = local(e); ctl.pointer("up", q.id, q.x, q.y, { w: canvas.clientWidth, h: canvas.clientHeight }, performance.now()); };
  const onKey = (e) => {
    if (stopped) return;
    if (e.type === "keyup") { held.delete(e.key); return; }
    if (e.repeat) return;
    if (e.key === "q") ctl.signal("left"); else if (e.key === "e") ctl.signal("right");
    else if (e.key === "1") check("left", performance.now()); else if (e.key === "2") check("mirror", performance.now()); else if (e.key === "3") check("right", performance.now());
    else if (e.key.startsWith("Arrow") || "wasd ".includes(e.key)) held.add(e.key);
    else return;
    e.preventDefault();
  };
  canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerup", onUp); canvas.addEventListener("pointercancel", onUp);
  win?.addEventListener("keydown", onKey); win?.addEventListener("keyup", onKey);
  const stop = () => {
    stopped = true; cancel(handle); stage?.dispose();
    canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp);
    win?.removeEventListener("keydown", onKey); win?.removeEventListener("keyup", onKey);
  };

  const tick = (now) => {
    if (stopped) return;
    const size = fit(), dt = lastAt ? Math.min(0.25, Math.max(0, (now - lastAt) / 1000)) : 0;
    lastAt = now;
    if (held.size) ctl.keys(held, dt);
    owed += dt;
    const sp0 = performance.now();
    for (let steps = 0; !hs.end && pageMore(owed, steps, performance.now() - sp0); steps++) {
      owed -= DT;
      const sent = ctl.state.signal;
      hs = hwTick(hs, { steer: ctl.state.steer, slider: ctl.state.slider, signal: sent });
      if (sent && !hs.me.signal) ctl.state.signal = null;   // a lane change cancels the stalk, as a car's does
      if (hs.end && endAt == null) endAt = now;
    }
    owed = hs.end ? 0 : pageLeft(owed);
    sc.world = hs.world; sc.me = hs.me;
    if (endAt != null && now - endAt >= AFTER_END) { stop(); onEnd(highwayVerdict(hs), { tape: null, def }); return; }

    const me = hs.me, world = hs.world, t = world.t + owed;
    const all = actorsOf(withGameBody(sc), owed, body).map((a) => (a.name ? { ...a, name: undefined } : a));
    const p = driverPose(carriedPlayer(me, owed), world.course);
    const { shown, ghosts } = fogFilter(fog, hs, all, p, t);
    chase = chase ? chaseStep(chase, { ...p, v: me.v }, dt, { rotate: true }) : newChase({ x: p.x, y: p.y, z: p.z ?? 0 }, p.heading);
    const k = zoomFor(size.w, size.h, chase.lead, 0.55, 30), cam = { x: chase.x, y: chase.y, z: chase.z, rot: chase.rot };
    if (stage) ctx.clearRect(0, 0, size.w, size.h);
    const frameScene = { roads: sc.roads, terrain: sc.terrain, cam: { ...cam, id: null }, rot: cam.rot, k, tilt: false, actors: shown, groundAt: sc.ground, junctions: sc.junctions, sidewalks: sc.sidewalks, stops: sc.stops, props: sc.props, t, lights: world.lights };
    if (stage) { stage.frame({ size, k, cam, rot: cam.rot, offset: null, actors: shown, t, lights: world.lights }); drawOverlays(over, size, frameScene); }
    else drawFrame(ctx, size, frameScene, { look: "game" });
    const view = viewOf(k, { ...cam, id: null }, cam.rot, size);
    const poly = (c, pts) => { c.beginPath(); pts.forEach((q, i) => { const [x, y] = view.P(q.x, q.y, p.z ?? 0); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); };

    /* THE EXIT'S SIGNS, in the world (before the haze: a sign a long way ahead is in the cone). */
    for (const sg of exitSigns(world, hs.ex)) {
      const [x, y] = view.P(sg.x, sg.y, sg.z);
      if (x < -80 || x > size.w + 80 || y < -80 || y > size.h + 80) continue;
      const w = Math.max(54, 9 * k), h = Math.max(24, 3.4 * k);
      ctx.font = `700 ${Math.max(11, Math.round(h * 0.42))}px ${FONT}`;
      ctx.fillStyle = "#3b3f46"; ctx.fillRect(x - w * 0.34, y - h * 0.2, 3, h * 0.9); ctx.fillRect(x + w * 0.34 - 3, y - h * 0.2, 3, h * 0.9);
      ctx.fillStyle = "#0b6b3a"; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x - w / 2, y - h * 1.25, w, h, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(sg.text, x, y - h * 0.75);
    }
    /* THE GHOSTS: a car seen in a check, where it was seen, fading over GHOST_S. */
    for (const g of ghosts) {
      const h = ((g.pose.heading ?? 0) * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), L = CAR.length / 2, W = CAR.width / 2;
      const pts = [[L, W], [L, -W], [-L, -W], [-L, W]].map(([a, b]) => ({ x: g.pose.x + a * c - b * s, y: g.pose.y + a * s + b * c }));
      ctx.save(); ctx.globalAlpha = 0.55 * g.alpha; ctx.fillStyle = "#dfe9ff"; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
      poly(ctx, pts.map((q) => ({ ...q }))); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    /* THE HAZE: laid over everything the road behind and beside is, with the clear cone and the zones a check lifted cut out of it, and a ring about the player's own car. */
    const hz = (haze = haze ?? (win?.document ? win.document.createElement("canvas") : null));
    if (hz) {
      if (hz.width !== canvas.width || hz.height !== canvas.height) { hz.width = canvas.width; hz.height = canvas.height; }
      const hc = hz.getContext("2d"), dpr = canvas.width / size.w;
      hc.setTransform(dpr, 0, 0, dpr, 0, 0); hc.globalCompositeOperation = "source-over"; hc.clearRect(0, 0, size.w, size.h);
      hc.fillStyle = HAZE; hc.fillRect(0, 0, size.w, size.h);
      hc.globalCompositeOperation = "destination-out"; hc.fillStyle = "#000";
      for (const z of [CONE, ...liftedAt(hs.checks, t)]) { poly(hc, zonePolygon(z, p)); hc.fill(); }
      const [px, py] = view.P(p.x, p.y, p.z ?? 0); hc.beginPath(); hc.arc(px, py, Math.max(24, 4.2 * k), 0, Math.PI * 2); hc.fill();
      ctx.drawImage(hz, 0, 0, size.w, size.h);
    }

    /* THE HUD, on the canvas. */
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    const say = hs.said[hs.said.length - 1]?.text ?? "";
    ctx.font = `700 19px ${FONT}`;
    const bw = Math.min(size.w - 32, ctx.measureText(say).width + 32);
    ctx.fillStyle = "rgba(20,22,26,0.72)"; ctx.beginPath(); ctx.roundRect((size.w - bw) / 2, 78, bw, 34, 17); ctx.fill();
    ctx.fillStyle = AMBER; ctx.textBaseline = "middle"; ctx.fillText(say, size.w / 2, 95); ctx.textBaseline = "top";
    const lim = limitAt(world.course, me) ?? 27.8, kmh = Math.round(me.v * 3.6), left = toExit(me, world, hs.ex), lane = laneState(me, world);
    drawReadout(ctx, `${kmh} km/h · limit ${Math.round(lim * 3.6)}${left > 0 && hs.n >= 3 ? ` · exit ${left > 950 ? (left / 1000).toFixed(1) + " km" : Math.round(left / 10) * 10 + " m"}` : ""}`, 8, size.h - 96 - 36, { maxW: size.w - 80 });
    drawSlider(ctx, size, ctl.state.slider, me.v, me.grade ?? 0, null, null);
    drawWheelBar(ctx, size, ctl.state.steer);
    drawSignals(ctx, size, ctl.state.signal, now);
    for (const r of checkRects(size)) {
      const lit = hs.checks.some((c) => c.kind === r.kind && t - c.t >= 0 && t - c.t < LIFT_S);
      ctx.fillStyle = lit ? AMBER : "rgba(20,22,26,0.72)"; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lit ? "#1a1c20" : "#ffffff"; ctx.font = `700 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
    }
    if (lane.accel && hs.n === 0) { ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.font = `13px ${FONT}`; ctx.textBaseline = "top"; ctx.fillText("Signal, check, and move over when there is room.", size.w / 2, 120); }
    handle = schedule(tick);
  };
  handle = schedule(tick);
  return stop;
}
