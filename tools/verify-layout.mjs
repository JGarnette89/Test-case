/* =====================================================================
   THE CONTROLS, UPRIGHT AND SIDEWAYS (src/game/layout.js; Jay, 21 December: in landscape "the signal buttons can't sit where they do now, that's exactly where the player wants to control the car from", and the
   shorter landscape throttle "actually helps a lot with making quick speed changes"; he picked two tuned layouts first). What is held:
     1. UPRIGHT AS BEFORE: on four upright phones the signals, the horn, the look row, AGAIN and SCORE, the fast-car warning and the speed stand exactly where they stood before (the old formulas, stated here).
     2. THE THROTTLE: both ways up the track is at most THROTTLE_LEN px and ends 24 px above the foot; sideways on a screen 368 px tall or less it is the whole track Jay played (SLIDER_TOP to the foot's margin);
        upright on a tall phone it is shorter than the old full-height track (the case arose). The pointer reads the same ends: the track's top is full throttle, its foot full brake, its middle neutral; upright a
        touch at the right edge well above the shortened track steers and does not move the throttle; sideways a touch at the top of the track takes it.
     3. SIDEWAYS, on seven screens from 667 x 320 to 1024 x 768: the left 45% of the screen holds no button but the LOOK toggle in its top corner, so the left thumb only steers; every button (the signals, the horn,
        all three looks, AGAIN and SCORE) is at least 44 px each way, on the screen, clear of the throttle's column, the LOOK toggle and PAUSE; the signals, the horn and the looks touch none of each other;
        AGAIN and SCORE stand in the signals' row; the warning, the car anywhere across, is on the screen and clear of every button, the throttle's column, the toggle and PAUSE; on screens 340 px tall or more no
        button and no warning reaches into the score's band (on 667 x 320 the look row comes up to 120 px and is not held clear of it); the speed is under the toggle and the frame counter and clear of every button.
     4. THE SCREEN (source text): HighwayRun gives the pointer THROTTLE_LEN and draws the slider on throttleTrack; both HUDs draw the speed at speedSpot.
   SABOTAGE (21 December): layout.js `sideways` made to answer false: section 3 failed 16 times (the buttons sat on the left 45%). The sideways warning put back above the look row: the score band line failed on 6 screens.
   Usage: node tools/verify-layout.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/nightraster/hud.js
import { readFileSync } from "node:fs";
import { sideways, THROTTLE_LEN, throttleTrack, speedSpot, clusterRight } from "../src/game/layout.js";
import { signalRects, hornRect, SIGNAL_BUTTON, HORN_BUTTON } from "../src/game/signalbuttons.js";
import { lookRects, lookToggleRect, warnRect, LOOK_BUTTON, WARN_BOX, WARN_SHIFT } from "../src/game/glance.js";
import { watchRects, WATCH_BUTTON } from "../src/game/watch.js";
import { pauseRect } from "../src/game/pause.js";
import { controls, sliderTrack, SLIDER_W, SLIDER_TOP } from "../src/iso/controls.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const same = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const ACROSS = Array.from({ length: 49 }, (_, i) => -12 + i * 0.5);

console.log("1. UPRIGHT AS BEFORE");
const UP = [{ w: 360, h: 640 }, { w: 390, h: 844 }, { w: 412, h: 915 }, { w: 768, h: 1024 }];
for (const size of UP) {
  check(!sideways(size), `${size.w} x ${size.h} is upright`);
  /* The old places, as they stood on main before 21 December. */
  const rowY = size.h - SIGNAL_BUTTON.bottom - SIGNAL_BUTTON.h;
  const oldSig = [0, 1].map((i) => ({ x: SIGNAL_BUTTON.margin + i * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: rowY, w: SIGNAL_BUTTON.w, h: SIGNAL_BUTTON.h }));
  const oldHorn = { x: SIGNAL_BUTTON.margin + 2 * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: rowY, w: HORN_BUTTON.w, h: HORN_BUTTON.h };
  const oldLook = [0, 1, 2].map((i) => ({ x: LOOK_BUTTON.margin + i * (LOOK_BUTTON.w + LOOK_BUTTON.gap), y: size.h - LOOK_BUTTON.bottom, w: LOOK_BUTTON.w, h: LOOK_BUTTON.h }));
  const oldWatch = [0, 1].map((i) => ({ x: SIGNAL_BUTTON.margin + i * (WATCH_BUTTON.w + SIGNAL_BUTTON.gap), y: rowY, w: WATCH_BUTTON.w, h: SIGNAL_BUTTON.h }));
  const oldWarn = (across) => { const want = size.w / 2 + Math.max(-1, Math.min(1, across / 7)) * size.w * WARN_SHIFT, cx = Math.max(WARN_BOX.gap + WARN_BOX.w / 2, Math.min(size.w - SLIDER_W - WARN_BOX.gap - WARN_BOX.w / 2, want)); return { x: cx - WARN_BOX.w / 2, y: size.h - LOOK_BUTTON.bottom - WARN_BOX.gap - WARN_BOX.h, w: WARN_BOX.w, h: WARN_BOX.h }; };
  const S = signalRects(size), L = lookRects(size), W = watchRects(size), sp = speedSpot(size);
  check(S.every((r, i) => same(r, oldSig[i])) && same(hornRect(size), oldHorn) && L.every((r, i) => same(r, oldLook[i])) && W.every((r, i) => same(r, oldWatch[i])) && ACROSS.every((a) => same(warnRect(size, a), oldWarn(a))) && sp.x === 8 && sp.y === size.h - 132,
    "signals, horn, look row, AGAIN and SCORE, the warning at every place across, and the speed stand where they stood");
}

console.log("2. THE THROTTLE");
const SIDE = [{ w: 667, h: 320 }, { w: 740, h: 340 }, { w: 800, h: 360 }, { w: 844, h: 390 }, { w: 915, h: 412 }, { w: 932, h: 430 }, { w: 1024, h: 768 }];
for (const size of [...UP, ...SIDE]) {
  const t = throttleTrack(size), full = sliderTrack(size);
  check(t.bottom === size.h - 24 && t.bottom - t.top <= THROTTLE_LEN && t.top >= SLIDER_TOP, `${size.w} x ${size.h}: the track runs ${t.top} to ${t.bottom} px, ${t.bottom - t.top} px long (at most ${THROTTLE_LEN})`);
  if (sideways(size) && size.h <= 368) check(t.top === full.top && t.bottom === full.bottom, "  sideways and 368 px tall or less: the whole track, as Jay played it");
}
check(UP.filter((s) => s.h >= 640).every((s) => throttleTrack(s).top > sliderTrack(s).top), "the case arose: upright on every phone tried the track is shorter than the old full-height one");
{
  const size = { w: 412, h: 915 }, t = throttleTrack(size), c = controls({ maxLen: THROTTLE_LEN }), x = size.w - SLIDER_W / 2;
  const at = (y) => { c.pointer("down", 1, x, y, size, 0); const v = c.state.slider, role = c.state.touches[1]?.role; c.pointer("up", 1, x, y, size, 50); return { v, role }; };
  const top = at(t.top), foot = at(t.bottom), mid = at((t.top + t.bottom) / 2);
  check(top.v === 1 && foot.v === -1 && Math.abs(mid.v) < 1e-9 && top.role === "slider", `upright: the track's top is full throttle (${top.v}), its foot full brake (${foot.v}), its middle neutral (${mid.v.toFixed(3)})`);
  c.state.slider = 0.4;
  const high = at(200);
  check(high.role === "steer" && c.state.slider === 0.4, "upright: a touch at the right edge 200 px down, far above the track, steers and leaves the throttle where it was");
  const s2 = { w: 800, h: 360 }, c2 = controls({ maxLen: THROTTLE_LEN }), t2 = throttleTrack(s2);
  c2.pointer("down", 2, s2.w - SLIDER_W / 2, t2.top, s2, 0);
  check(c2.state.touches[2]?.role === "slider" && c2.state.slider === 1, "sideways: a touch at the top of the track takes the throttle, full");
}

console.log("3. SIDEWAYS");
for (const size of SIDE) {
  check(sideways(size), `${size.w} x ${size.h} is sideways`);
  const S = signalRects(size), H = hornRect(size), L = lookRects(size), W = watchRects(size), tg = lookToggleRect(), pz = pauseRect(size);
  const col = { x: size.w - SLIDER_W, y: 0, w: SLIDER_W, h: size.h }, all = [...S, H, ...L, ...W];
  check(all.every((r) => r.x >= size.w * 0.45), `the left 45% (to ${Math.round(size.w * 0.45)} px) holds no button: the cluster starts at ${Math.min(...all.map((r) => r.x))} px`);
  check(all.every((r) => r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 && r.x + r.w <= size.w && r.y + r.h <= size.h), "every button is at least 44 px each way and on the screen");
  check(all.every((r) => !overlap(r, col) && !overlap(r, tg) && !overlap(r, pz)), `every button is clear of the throttle's column, the LOOK toggle and PAUSE (cluster's right edge ${clusterRight(size)} px)`);
  const live = [...S, H, ...L];
  check(live.every((a, i) => live.every((b, j) => i === j || !overlap(a, b))), "the signals, the horn and the three looks touch none of each other");
  check(W.every((r) => r.y === S[0].y && r.h === S[0].h) && !overlap(W[0], W[1]), "AGAIN and SCORE stand in the signals' row, apart");
  const bad = [];
  for (const a of ACROSS) { const r = warnRect(size, a); if (r.x < 0 || r.y < 0 || r.x + r.w > size.w) bad.push(`${a} off`); for (const o of [...live, col, tg, pz]) if (overlap(r, o)) bad.push(`${a} on ${o.kind ?? "throttle"}`); }
  check(bad.length === 0, `the warning, at ${ACROSS.length} places across, is on the screen and clear of every button${bad.length ? `: ${bad.slice(0, 4).join(", ")}` : ""}`);
  /* THE SCORE'S BAND, stated here from HighwayRun and nightraster/hud.js: the score panel from 74 px down, the chain's word under it to 140, across the middle with the multiplier at its left and the wave sign at its right. */
  if (size.h >= 340) { const band = { x: size.w / 2 - 170, y: 74, w: 340, h: 66 }, on = [...live, ...ACROSS.map((a) => warnRect(size, a))].filter((r) => overlap(r, band)); check(on.length === 0, `340 px tall or more: no button and no warning reaches into the score's band${on.length ? `: ${on.map((r) => r.kind).join(", ")}` : ""}`); }
  const sp = speedSpot(size), spBox = { x: sp.x, y: sp.y, w: 200, h: 16 };
  check(sp.y >= tg.y + tg.h + 22 && all.every((r) => !overlap(r, spBox)) && !overlap(spBox, col), `the speed (${sp.x}, ${sp.y}) is under the toggle and the frame counter and clear of every button`);
}

console.log("4. THE SCREEN (source text)");
{
  const run = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), nr = readFileSync(new URL("../src/game/nightraster/hud.js", import.meta.url), "utf8");
  check(/controls\(\{ maxLen: THROTTLE_LEN \}\)/.test(run) && /drawSlider\([^;]*throttleTrack\(size\)\);/.test(run), "HighwayRun gives the pointer THROTTLE_LEN and draws the slider on throttleTrack");
  check(/const sp = speedSpot\(size\); drawReadout\([\s\S]{0,300}sp\.x, sp\.y/.test(run) && /const sp = speedSpot\(size\); drawPixelText\(ctx, s\.speed, sp\.x \+ 2, sp\.y/.test(nr), "both HUDs draw the speed at speedSpot");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
