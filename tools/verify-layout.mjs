/* =====================================================================
   THE CONTROLS, UPRIGHT AND SIDEWAYS (src/game/layout.js; Jay, 21 December: in landscape "the signal buttons can't sit where they do now, that's exactly where the player wants to control the car from", and the
   shorter landscape throttle "actually helps a lot with making quick speed changes"; he picked two tuned layouts first). What is held:
     1. UPRIGHT: on four upright phones the horn, BACK, AGAIN and SCORE, the speed and the score's lines stand exactly where they stood before (the old formulas, stated here); the steering gauge (Jay, 21 December:
        "a visual steer indicator in the place of where they are now") stands exactly where the signals stood, and HighwayRun draws it upright in place of the wheel bar. The signals (Jay, 23 December, the space he
        circled) stand right of BACK, beside it, above the horn and left of the throttle, 44 to 96 px wide, clear of every other button, the warning, the speed and the gauge; ◀ LOOK and LOOK ▶ a row above BACK, clear of
        them; the warning clear of all of these; the ghost's readout left-aligned under the LOOK toggle, above the score, clear of the pace word (the case arose: where it stood it ran across it).
     2. THE THROTTLE: upright the whole track again (Jay, 23 December: "Make the portrait throttle long again"); sideways at most THROTTLE_LEN px, ending 24 px above the foot, and on a screen 368 px tall or less the
        whole track Jay played (SLIDER_TOP to the foot's margin). The pointer reads the same ends, and follows the screen when it turns. What follows in this paragraph is the 21 December text:
        upright on a tall phone it is shorter than the old full-height track (the case arose). The pointer reads the same ends: the track's top is full throttle, its foot full brake, its middle neutral; upright a
        touch at the right edge well above the shortened track steers and does not move the throttle; sideways a touch at the top of the track takes it.
     3. SIDEWAYS, on seven screens from 667 x 320 to 1024 x 768: the left 45% of the screen holds no button but the LOOK toggle in its top corner, so the left thumb only steers; every button (the signals, the horn,
        all three looks, AGAIN and SCORE) is at least 44 px each way, on the screen, clear of the throttle's column, the LOOK toggle and PAUSE; the signals, the horn and the looks touch none of each other;
        AGAIN and SCORE stand in the signals' row; the warning, the car anywhere across, is on the screen and clear of every button, the throttle's column, the toggle and PAUSE; on screens 340 px tall or more no
        button and no warning reaches into the score's band (on 667 x 320 the look row comes up to 120 px and is not held clear of it); the speed is under the toggle and the frame counter and clear of every button.
     4. THE SCREEN (source text): HighwayRun gives the pointer THROTTLE_LEN and draws the slider on throttleTrack; both HUDs draw the speed at speedSpot, on its panel sideways; both draw the score, the pace word, the
        chain's word, the ghost's readout, the test drive's line and the race at hudRows; the frame counter is drawn only where counterShown; the ghost's readout at hudRows' gap and gapX, not while paused; BACK off the screen; a touch asks for full screen through wantsFullscreen, once a run.
     5. SIDEWAYS HUD (the same day: the score, "LEVEL WITH BEST" and "SPEED UP" were "right where the player needs to look", and the timing line sat over the road): on every sideways screen the HUD's lines all end in the
        top half; no two that can show together share a line (the chain's word and the pace word are side by side, apart); the score panel, at the widest the game draws it, is clear of the LOOK toggle and PAUSE; the
        frame counter shows only while paused; full screen is asked for sideways only, only where the page can have it and does not already. The case arose: on phones 400 px tall or less the upright lines would reach past the top half.
   SABOTAGE (21 December): layout.js `sideways` made to answer false: section 3 failed 16 times (the buttons sat on the left 45%). The sideways warning put back above the look row: the score band line failed on 6 screens.
     Upright signals put back in the bottom row: section 1's signals line failed on all four phones (on the gauge, AGAIN and SCORE). hudRows sideways given the upright lines: 12 FAIL in sections 3 and 5.
     23 December: the upright ghost's readout put back at 150 px, centred: its line failed on all four phones; the upright signals started at 150 px (over BACK): their placement and clearance lines failed.
   Usage: node tools/verify-layout.mjs
   ===================================================================== */
// check-input: ../src/game/HighwayRun.js
// check-input: ../src/game/nightraster/hud.js
import { readFileSync } from "node:fs";
import { sideways, THROTTLE_LEN, throttleTrack, speedSpot, clusterRight, hudRows, counterShown, wantsFullscreen } from "../src/game/layout.js";
import { signalRects, hornRect, steerGaugeRect, SIGNAL_BUTTON, HORN_BUTTON } from "../src/game/signalbuttons.js";
import { lookRects, lookToggleRect, warnRect, LOOK_BUTTON, WARN_BOX, WARN_SHIFT } from "../src/game/glance.js";
import { watchRects, WATCH_BUTTON } from "../src/game/watch.js";
import { pauseRect } from "../src/game/pause.js";
import { controls, sliderTrack, SLIDER_W, SLIDER_TOP } from "../src/iso/controls.js";

let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const same = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const ACROSS = Array.from({ length: 49 }, (_, i) => -12 + i * 0.5);

console.log("1. UPRIGHT");
const UP = [{ w: 360, h: 640 }, { w: 390, h: 844 }, { w: 412, h: 915 }, { w: 768, h: 1024 }];
for (const size of UP) {
  check(!sideways(size), `${size.w} x ${size.h} is upright`);
  /* The old places, as they stood on main before 21 December. */
  const rowY = size.h - SIGNAL_BUTTON.bottom - SIGNAL_BUTTON.h;
  const oldSig = [0, 1].map((i) => ({ x: SIGNAL_BUTTON.margin + i * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: rowY, w: SIGNAL_BUTTON.w, h: SIGNAL_BUTTON.h }));
  const oldHorn = { x: SIGNAL_BUTTON.margin + 2 * (SIGNAL_BUTTON.w + SIGNAL_BUTTON.gap), y: rowY, w: HORN_BUTTON.w, h: HORN_BUTTON.h };
  const oldLook = [0, 1, 2].map((i) => ({ x: LOOK_BUTTON.margin + i * (LOOK_BUTTON.w + LOOK_BUTTON.gap), y: size.h - LOOK_BUTTON.bottom, w: LOOK_BUTTON.w, h: LOOK_BUTTON.h }));
  const oldWatch = [0, 1].map((i) => ({ x: SIGNAL_BUTTON.margin + i * (WATCH_BUTTON.w + SIGNAL_BUTTON.gap), y: rowY, w: WATCH_BUTTON.w, h: SIGNAL_BUTTON.h }));
  const S = signalRects(size), L = lookRects(size), W = watchRects(size), sp = speedSpot(size), back = L.find((r) => r.kind === "back");
  const R = hudRows(size);
  check(same(hornRect(size), oldHorn) && same(back, oldLook[1]) && W.every((r, i) => same(r, oldWatch[i])) && sp.x === 8 && sp.y === size.h - 132 && !sp.panel
    && R.top === 74 && R.pop === 118 && R.test === 140 && R.pace === 164 && R.race === 180,
    "the horn, BACK, AGAIN and SCORE, the speed and the score's lines (all but the ghost's readout) stand where they stood");
  const g = steerGaugeRect(size), oldPair = { x: oldSig[0].x, y: rowY, w: oldSig[1].x + oldSig[1].w - oldSig[0].x, h: SIGNAL_BUTTON.h };
  check(g && same(g, oldPair), `the steering gauge stands exactly where the two signals stood (${g?.x}, ${g?.y}, ${g?.w} by ${g?.h})`);
  /* THE SIGNALS BESIDE BACK (Jay, 23 December, the space he circled: right of BACK, above the horn, left of the throttle). The speed's box is its widest Endless reading, "888 km/h" (130 px is wider than either HUD draws it). */
  const col = { x: size.w - SLIDER_W, y: 0, w: SLIDER_W, h: size.h }, spBox = { x: sp.x, y: sp.y, w: 130, h: 16 }, H0 = hornRect(size);
  const clash = S.flatMap((r) => [H0, ...L, ...W.map((w) => ({ ...w, kind: "watch" })), g, col, spBox, lookToggleRect(), pauseRect(size), ...ACROSS.map((a) => warnRect(size, a))].filter((o) => o !== r && overlap(r, o)).map((o) => o.kind ?? "box"))
    .filter((k) => k !== "watch");   // AGAIN and SCORE are drawn only in the watch, when the signals are not
  check(S.every((r) => r.x >= back.x + back.w + 8 && r.x + r.w <= col.x - 8 && r.y + r.h <= H0.y - 8 && r.y < back.y + back.h && r.y + r.h > back.y) && S[0].x + S[0].w <= S[1].x,
    `the signals stand right of BACK, beside it, above the horn and left of the throttle (${S[0].x} to ${S[1].x + S[1].w} px, ${S[0].y} to ${S[0].y + S[0].h} px)`);
  check(S.every((r) => r.w >= 44 && r.h >= 44 && r.w <= SIGNAL_BUTTON.w) && clash.length === 0, `each ${S[0].w} by ${S[0].h} px (44 to ${SIGNAL_BUTTON.w} wide), clear of every other button, the warning, the speed, the gauge and the throttle${clash.length ? `: on ${clash.join(", ")}` : ""}`);
  const sides = L.filter((r) => r.kind !== "back"), others = [...S, H0, back, g, col, spBox, lookToggleRect(), pauseRect(size)];
  check(sides.every((r) => r.w >= 44 && r.h >= 44 && r.y + r.h <= back.y && !others.some((o) => overlap(r, o))) && sides[0].x < sides[1].x, "◀ LOOK and LOOK ▶ stand a row above BACK, left and right, clear of the signals, the horn, the gauge, the speed and the throttle");
  check(ACROSS.every((a) => { const r = warnRect(size, a); return r.y >= 0 && r.x >= 0 && r.x + r.w <= col.x && ![...L, ...S, H0, g].some((o) => overlap(r, o)); }), "the warning, the car anywhere across, is on the screen and clear of all three looks, the signals, the horn and the gauge");
  /* THE GHOST'S READOUT (Jay, the same day: "Ahead of best ... it's overlapping with the flat out bonus indicator, it could be moved to" the top left, under LOOK). Its box stated from HighwayRun: 22 px tall, as wide as
     "120 M BEHIND BEST" in 12 px pixel type and 12 px (216 px); the pace word's box, centred, 22 tall, up to 156 px; the score panel from 74 px. */
  const gb = { x: R.gapX, y: R.gap, w: 216, h: 22 }, tg = lookToggleRect(), pace = { x: size.w / 2 - 78, y: R.pace, w: 156, h: 22 };
  check(R.gapX === 12 && gb.y >= tg.y + tg.h && gb.y + gb.h <= R.top && !overlap(gb, pace), `the ghost's readout stands left-aligned under the LOOK toggle (${gb.x}, ${gb.y}), above the score and clear of the pace word`);
  const oldGap = { x: size.w / 2 - 108, y: 150, w: 216, h: 22 };
  check(overlap(oldGap, pace), "  the case arose: where it stood (150 px, centred) it ran across the pace word");
}

console.log("2. THE THROTTLE");
const SIDE = [{ w: 667, h: 320 }, { w: 740, h: 340 }, { w: 800, h: 360 }, { w: 844, h: 390 }, { w: 915, h: 412 }, { w: 932, h: 430 }, { w: 1024, h: 768 }];
for (const size of UP) {
  const t = throttleTrack(size), full = sliderTrack(size);
  check(t.top === full.top && t.bottom === full.bottom && t.top === SLIDER_TOP && t.bottom === size.h - 24, `${size.w} x ${size.h} upright: the whole track again, ${t.top} to ${t.bottom} px (Jay, 23 December)`);
}
for (const size of SIDE) {
  const t = throttleTrack(size), full = sliderTrack(size);
  check(t.bottom === size.h - 24 && t.bottom - t.top <= THROTTLE_LEN && t.top >= SLIDER_TOP, `${size.w} x ${size.h} sideways: the track runs ${t.top} to ${t.bottom} px, ${t.bottom - t.top} px long (at most ${THROTTLE_LEN})`);
  if (size.h <= 368) check(t.top === full.top && t.bottom === full.bottom, "  368 px tall or less: the whole track, as Jay played it");
}
check(SIDE.some((s) => throttleTrack(s).top > sliderTrack(s).top), "the case arose: on a tall sideways screen the track is shorter than the full one");
{
  const size = { w: 412, h: 915 }, t = throttleTrack(size), c = controls({ trackOf: throttleTrack }), x = size.w - SLIDER_W / 2;
  const at = (y, box = size) => { c.pointer("down", 1, x - size.w + box.w, y, box, 0); const v = c.state.slider, role = c.state.touches[1]?.role; c.pointer("up", 1, x - size.w + box.w, y, box, 50); return { v, role }; };
  const top = at(t.top), foot = at(t.bottom), mid = at((t.top + t.bottom) / 2), high = at(200);
  check(top.v === 1 && foot.v === -1 && Math.abs(mid.v) < 1e-9 && top.role === "slider" && high.role === "slider", `upright: the track's top is full throttle (${top.v}), its foot full brake (${foot.v}), its middle neutral (${mid.v.toFixed(3)}), and the right edge 200 px down is the throttle's`);
  /* The same controls turned sideways mid-run (the phone rotated): the track's ends follow the screen. */
  const s2 = { w: 1024, h: 768 }, t2 = throttleTrack(s2);
  c.state.slider = 0.4;
  const top2 = at(t2.top, s2), above = at(200, s2);
  check(top2.role === "slider" && top2.v === 1 && above.role === "steer" && c.state.slider === 1, `turned sideways, the same controls read the short track: its top (${t2.top} px) is full throttle, and a touch at the right edge 200 px down, far above it, steers`);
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
  check(sp.y - 5 >= tg.y + tg.h && sp.panel && all.every((r) => !overlap(r, spBox)) && !overlap(spBox, col), `the speed (${sp.x}, ${sp.y}), on its panel, is under the toggle and clear of every button (the frame counter shows there only while paused, section 5)`);
}

console.log("4. THE SCREEN (source text)");
{
  const run = readFileSync(new URL("../src/game/HighwayRun.js", import.meta.url), "utf8"), nr = readFileSync(new URL("../src/game/nightraster/hud.js", import.meta.url), "utf8");
  check(/controls\(\{ trackOf: throttleTrack \}\)/.test(run) && /drawSlider\([^;]*throttleTrack\(size\), sixOn \? sayAt\(skin, size\) : null\);/.test(run), "HighwayRun gives the pointer throttleTrack and draws the slider on it");
  check(/const sp = speedSpot\(size\), say = [\s\S]{0,300}if \(sp\.panel\) \{[^}]*roundRect\(sp\.x - 6, sp\.y - 5,[\s\S]{0,80}drawReadout\(ctx, say, sp\.x, sp\.y/.test(run) && /const sp = speedSpot\(size\); if \(sp\.panel\) box\(ctx, sp\.x - 4, sp\.y - 5,[^;]*; text\(ctx, s\.speed, sp\.x \+ 2, sp\.y/.test(nr), "both HUDs draw the speed at speedSpot, on its panel where speedSpot asks");
  check(/T = hudRows\(size\)\.top/.test(run) && /left = side \? side\.scoreX : \(size\.w - bw\) \/ 2[^\n]*\n[^\n]*roundRect\(left, T \+ 4,/.test(run) && /fillText\(pw, size\.w \/ 2, hudRows\(size\)\.pace\)/.test(run) && /fillText\(hs\.pop\.word, xr, hudRows\(size\)\.pop\)/.test(run) && /size\.w \/ 2, hudRows\(size\)\.test\)/.test(run) && /const GAP_Y = hudRows\(size\)\.gap/.test(run) && (run.match(/hudRows\(size\)\.race/g) || []).length === 5 && ![", 78,", ", 91)", ", 92)", ", 95)", ", 103,", ", 104)", ", 118)", ", 164)"].some((t) => run.slice(run.indexOf("} else if (endless) {"), run.indexOf("A RECKLESS DRIVER")).includes(t)),
    "HighwayRun draws the score, its wave and multiplier, the pace word, the chain's word, the test drive, the ghost's readout and the race at hudRows, with none of the old fixed heights left in the score's block");   // five places the race row is read: the race line in both skins, and the climb's bar (climb.js)
  check(/top = hudRows\(size\)\.top;/.test(nr) && /py = hudRows\(size\)\.pace;/.test(nr), "the Night Raster HUD draws its score panel and pace word at hudRows");
  check(/if \(lowOn && counter && !statsShown && counterShown\(size, paused\)\)/.test(run), "the frame counter is drawn only where counterShown");
  check(/const gap = best && ghostShown && !hs\.end && !paused \?/.test(run) && /bx = gside \? gside\.right - gw : gx \?\? \(size\.w - gw\) \/ 2; if \(sixOn\) skin\.box\(ctx, bx, GAP_Y,[\s\S]{0,90}fillRect\(Math\.round\(bx\), GAP_Y/.test(run) && /const bx = gside \? gside\.right - gw : gx \?\? \(size\.w - gw\) \/ 2;[\s\S]{0,90}roundRect\(bx, GAP_Y/.test(run), "the ghost's readout is drawn at hudRows' gap and gapX in both looks, and not while paused");
  check(!/drawMirrorButton/.test(run) && /export const shownLooks = \(size, looksOn\) => \(looksOn \? lookRects\(size\)\.filter\(\(r\) => r\.kind !== "back"\) : \[\]\);/.test(readFileSync(new URL("../src/game/glance.js", import.meta.url), "utf8")), "BACK is off the screen (Jay, 23 December, with the rear-view mirror): no look shown with the toggle off, the two sides with it on");
  check(/if \(!askedFull && wantsFullscreen\(size, win\?\.document\)\) \{ askedFull = true; win\.document\.documentElement\.requestFullscreen\([^)]*\)\.catch\(/.test(run) && /let paused = false, pauseLeave = null, askedFull = false;/.test(run), "a touch asks for full screen through wantsFullscreen, once a run, and a refusal is caught");
  check(/const sg = steerGaugeRect\(size\);\s*if \(sg\) drawSteerGauge\(ctx, sg, ctl\.state\.steer, nrOn \? skin : null\); else drawWheelBar\(ctx, size, ctl\.state\.steer, sixOn \? sayAt\(skin, size\) : null\);/.test(run), "upright the run draws the steering gauge, from the wheel's own deflection, in place of the wheel bar");
}

console.log("5. SIDEWAYS HUD");
{
  /* The lines' heights, stated here from HighwayRun and nightraster/hud.js: the score panel 44 (Night Raster's, the taller), the chain's word 22, the pace word 22, the ghost's readout 24, the test drive's line 18, the race 26. */
  const H = { top: 44, pop: 22, pace: 22, gap: 24, test: 18, race: 26 };
  for (const size of SIDE) {
    const R = hudRows(size), ends = Object.keys(H).map((k) => R[k] + H[k]);
    check(Math.max(...ends) <= size.h / 2, `${size.w} x ${size.h}: every HUD line ends by ${Math.max(...ends)} px, in the top half (${size.h / 2})`);
    const old = { top: 74, pop: 118, pace: 164, gap: 150, test: 140, race: 180 }, oldEnd = Math.max(...Object.keys(H).map((k) => old[k] + H[k]));
    if (size.h <= 400) check(oldEnd > size.h / 2, `  the case arose: the upright lines would end at ${oldEnd} px, past the top half`);
    const stack = [["top", "pace"], ["pace", "gap"], ["gap", "race"], ["top", "pop"]].every(([a, b]) => R[a] + H[a] <= R[b]);
    check(stack && R.test === R.gap, "the score, the pace word, the ghost's readout (or the test drive's line in its place) and the race stack without sharing a line");
    /* Side by side: the chain's word ends at the multiplier's right edge, 8 px left of the score panel, the pace word is centred, at most 12 characters of 12 px pixel type plus 12 px. */
    const panel = 160, popRight = size.w / 2 - panel / 2 - 8, paceW = 12 * 12 + 12;
    check(popRight <= size.w / 2 - paceW / 2, `the chain's word (ending at ${popRight} px) and the pace word (from ${size.w / 2 - paceW / 2} px) stand apart`);
    const wide = { x: size.w / 2 - 300 / 2, y: R.top, w: 300, h: H.top };   // the panel, the multiplier and the wave sign together [instrument: wider than any score the game has drawn]
    check(!overlap(wide, lookToggleRect()) && !overlap(wide, pauseRect(size)), "the score with its multiplier and wave sign is clear of the LOOK toggle and PAUSE");
    check(!counterShown(size, false) && counterShown(size, true), "the frame counter shows only while paused");
  }
  check(UP.every((s) => !counterShown(s, false) && counterShown(s, true)), "upright too the frame counter shows only while paused (its place is the ghost's readout's)");
  const doc = (o) => ({ fullscreenEnabled: true, fullscreenElement: null, documentElement: { requestFullscreen: () => Promise.resolve() }, ...o });
  check(wantsFullscreen({ w: 800, h: 360 }, doc()) && !wantsFullscreen({ w: 360, h: 800 }, doc()) && !wantsFullscreen({ w: 800, h: 360 }, doc({ fullscreenEnabled: false })) && !wantsFullscreen({ w: 800, h: 360 }, doc({ fullscreenElement: {} })) && !wantsFullscreen({ w: 800, h: 360 }, null),
    "full screen is asked for sideways only, where the page can have it and does not already");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
