/* =====================================================================
   LOOK LEFT, RIGHT AND BACK (slice 34 follow-up; Jay, 14 December, after playing the test build: "a button/way to actually look beside you or backwards (which has never been a feature at all)").

   Endless with the low camera, every vehicle. Three buttons in a row above the signal buttons, ◀ LOOK, BACK and LOOK ▶, each 80 by 48 px (over the 44 px floor, GAME.md rule 7), and three keys, Z, X and C. Held, the
   camera turns and stays turned; let go, it turns back. A tap (shorter than TAP_MS) is a glance: the camera stays turned for TAP_HOLD_S and then turns back, so a phone player can glance with one thumb and steer again.
   The camera swings round the car on the low camera's own circle (lowcam.js: `back` m behind, `up` m above, looking `look` m beyond the car), turned YAW degrees from the car's heading, so looking back puts the camera ahead of
   the car looking back over it. Headings are clockwise in plan (sim/player.js), so left is negative. Looking to the side the camera comes in to SIDE_BACK m at most, so the truck's far-back camera does not stand among the
   houses. The turn eases with a time constant TAU. Nothing here touches the sim: a glance changes the picture only.

   Pure, no three, no React: HighwayRun.js holds one glance, presses and lets go from its buttons and keys, steps it each frame, and hands `yaw` and `back` to the low camera. A check reads it where the screen cannot be imported.
   Every number [invented, for Jay].
   ===================================================================== */
import { SLIDER_W } from "../iso/controls.js";
import { sideways, clusterRight, CLUSTER } from "./layout.js";
import { signalRowY } from "./signalbuttons.js";
export const YAW = Object.freeze({ left: -75, right: 75, back: 180 });   // degrees from the car's heading
export const TAU = 0.1;           // s: the turn's time constant (95% of the way in 0.3 s)
export const TAP_MS = 300;        // ms: a press shorter than this is a tap
export const TAP_HOLD_S = 0.5;    // s: how long a tap keeps the camera turned (1.5 until 23 December; Jay: "the look back button feels sticky, you end up looking backwards much longer than you may want to (usually extremely brief)")
export const SIDE_BACK = 10;      // m: the camera's distance from the car at most, looking to the side

/* THE BUTTONS: one row above the signal buttons (signalbuttons.js), clear of the speed readout between them, at the same left margin. At 360 px wide the row ends at 272 px; the throttle slider's track starts at 296. */
export const LOOK_BUTTON = Object.freeze({ w: 80, h: 48, gap: 8, margin: 16, bottom: 186 });   // px; `bottom`: the row's top this far above the canvas's foot
/* THE FAST-CAR WARNING'S PLACE (hothead.js hotBehind; drawn in HighwayRun): just above the look row, never on it. Since BACK came onto the default screen (16 December) it sat where the warning
   was drawn, 200 px up, and covered it: Jay, the same day, "Drove at 120kmh into wave 3 and never got the warning" [M: the warning came on in wave 2 on 20 of 24 test drives at 120 km/h, seeds 1-8,
   the Wagon, the Hatch and the rig]. Pushed toward the side the car is on, `across` m (+ to the right), at most WARN_SHIFT of the width, and kept clear of the throttle slider. The box holds the two chevrons and the words under them. */
export const WARN_BOX = Object.freeze({ w: 110, h: 50, gap: 12 });   // px [invented]
export const WARN_SHIFT = 0.22;
/* SIDEWAYS (layout.js): the look row is right-aligned in the cluster, and above it on a phone held sideways is the score's band (74 to 140 px down), so the box stands beside the row, on its left at its height,
   leaning WARN_LEAN px toward the car's side. */
export const WARN_LEAN = 30;   // px [invented]
const lookRowW = 3 * LOOK_BUTTON.w + 2 * LOOK_BUTTON.gap;
export const lookRowY = (size) => (sideways(size) ? signalRowY(size) - CLUSTER.rowGap - LOOK_BUTTON.h : size.h - LOOK_BUTTON.bottom);
/* UPRIGHT SIDE LOOKS (23 December, the signals moved in beside BACK, where LOOK ▶ stood): ◀ LOOK and LOOK ▶ stand one row up, ◀ LOOK at the left margin and LOOK ▶ over the signals, against the throttle's side;
   BACK keeps its place. The warning stands above that row, so it is clear of them whether the toggle is on or off. */
export const sideRowY = (size) => size.h - LOOK_BUTTON.bottom - LOOK_BUTTON.gap - LOOK_BUTTON.h;
export const warnRect = (size, across) => {
  const lean = Math.max(-1, Math.min(1, across / 7)), y = sideRowY(size) - WARN_BOX.gap - WARN_BOX.h;
  if (sideways(size)) { const cx = clusterRight(size) - lookRowW - WARN_BOX.gap - WARN_LEAN - WARN_BOX.w / 2 + lean * WARN_LEAN; return { kind: "warn", x: cx - WARN_BOX.w / 2, y: lookRowY(size), w: WARN_BOX.w, h: WARN_BOX.h, cx }; }
  const want = size.w / 2 + lean * size.w * WARN_SHIFT;
  /* ...and never onto the throttle slider's track at the right edge (iso/controls.js SLIDER_W) or off the left. */
  const cx = Math.max(WARN_BOX.gap + WARN_BOX.w / 2, Math.min(size.w - SLIDER_W - WARN_BOX.gap - WARN_BOX.w / 2, want));
  return { kind: "warn", x: cx - WARN_BOX.w / 2, y, w: WARN_BOX.w, h: WARN_BOX.h, cx };
};
export const lookRects = (size) => {
  const x0 = sideways(size) ? clusterRight(size) - lookRowW : LOOK_BUTTON.margin, y = lookRowY(size);
  const row = [["left", "◀ LOOK"], ["back", "BACK"], ["right", "LOOK ▶"]].map(([kind, label], i) => ({ kind, label, x: x0 + i * (LOOK_BUTTON.w + LOOK_BUTTON.gap), y, w: LOOK_BUTTON.w, h: LOOK_BUTTON.h }));
  if (sideways(size)) return row;
  const up = sideRowY(size);
  return [{ ...row[0], y: up }, row[1], { ...row[2], x: size.w - SLIDER_W - CLUSTER.rowGap - LOOK_BUTTON.w, y: up }];
};
export const LOOK_KEYS = Object.freeze({ z: "left", x: "back", c: "right" });

/* THE TOGGLE (Jay, 15 December: "hide them behind a toggle that's somewhere in the top left corner for all vehicles by default"): a LOOK button in the top left, lit while the three buttons are shown. They start hidden, for
   every vehicle (BACK was apart from 16 to 23 December; shownLooks, below); the choice is kept between runs through src/storage.js (Game.jsx LOOKS_KEY). The keys Z, X and C look whether the buttons are shown or not. In the watch after a crash (watch.js) neither the toggle nor
   the buttons are drawn: a finger turns the camera instead (freelook.js). 76 by 44 px, on the 44 px floor; the score's top is 74 px down and the frame counter sits under the toggle. */
export const LOOK_TOGGLE = Object.freeze({ x: 12, y: 8, w: 76, h: 44 });
/* BACK STAYED OUT from 16 December (Jay, with reckless drivers: "Return the look back button to the default screen ... So I can spot the car approaching easier") until the mirror took its job:
   BACK OFF THE SCREEN (Jay, 23 December, after the always-on rear-view mirror, mirror.js: "Mirror works great ... We can remove the mirror/look back button entirely"): no button looks back now; the toggle shows
   the two sides, and the X key still looks back on a keyboard. BACK's rectangle is kept only as the place the signals are set beside (signalbuttons.js UPRIGHT_SIGNALS). */
export const shownLooks = (size, looksOn) => (looksOn ? lookRects(size).filter((r) => r.kind !== "back") : []);
export const lookToggleRect = () => ({ kind: "toggle", label: "LOOK", ...LOOK_TOGGLE });

export const newGlance = () => ({ yaw: 0, back: null, holds: new Map(), tap: null });

/* A press: `who` is a pointer id or a key, `kind` left, right or back, `at` in ms. The newest press wins while several are held. */
export function press(g, who, kind, at) { g.holds.delete(who); g.holds.set(who, { kind, at }); g.tap = null; }
/* Let go: a short press leaves a glance of TAP_HOLD_S. */
export function release(g, who, at) {
  const h = g.holds.get(who);
  if (!h) return;
  g.holds.delete(who);
  if (at - h.at < TAP_MS && !g.holds.size) g.tap = { kind: h.kind, until: at + TAP_HOLD_S * 1000 };
}
/* Where the camera should look now: the newest held press, else a live tap's, else ahead (null). */
export function wanted(g, at) {
  let k = null;
  for (const h of g.holds.values()) k = h.kind;
  if (k) return k;
  if (g.tap && at < g.tap.until) return g.tap.kind;
  g.tap = null;
  return null;
}
/* The signed shortest turn from a to b, degrees. */
export const turn = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;
/* One frame: ease the yaw toward the wanted direction's and the camera's distance toward the lens's (SIDE_BACK at most to the side). `lens` is lowcam.js's for the car. Returns { yaw, back, kind }. */
export function stepGlance(g, dt, at, lens) {
  const kind = wanted(g, at), target = kind ? YAW[kind] : 0;
  const wantBack = kind === "left" || kind === "right" ? Math.min(lens.back, SIDE_BACK) : lens.back;
  const k = dt > 0 ? 1 - Math.exp(-dt / TAU) : 0;
  const d = turn(g.yaw, target);
  g.yaw = Math.abs(d) < 0.05 ? target : g.yaw + d * k;
  g.back = g.back == null ? wantBack : Math.abs(wantBack - g.back) < 0.01 ? wantBack : g.back + (wantBack - g.back) * k;
  return { yaw: g.yaw, back: g.back, kind };
}
/* The lens the low camera is given this frame: the car's own, at the glance's distance. */
export const glanceLens = (lens, back) => (back == null || back === lens.back ? lens : { ...lens, back });
