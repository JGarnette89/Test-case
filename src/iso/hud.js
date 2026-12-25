/* =====================================================================
   THE CONTROLS, DRAWN ON THE CANVAS -- for every screen that drives.

   One drawing for the slider, the wheel bar and the indicators, laid
   out from the same constants controls.js maps touches with, so what
   is drawn is what is touched. Drawn after the world, so it is always
   on top; no DOM changes while the world moves (CLAUDE.md,
   Conventions).
   ===================================================================== */
import { SLIDER_W, SLIDER_TOP, SIGNAL_ZONE, HORN_ZONE, sliderTrack } from "./controls.js";
import { NEUTRAL, holdBand } from "../sim/player.js";

const FONT = "600 10px system-ui, sans-serif";

/* The slider: its track, the neutral band, THE MAINTAIN BAND where
   the car is holding its speed -- drawn where holdBand puts it for
   this speed and grade, so it climbs as the car speeds up and as the
   road climbs, and finding it is a readable act rather than guesswork
   -- and the thumb coloured by what it is doing. `v` and `grade` are
   the car's; without them the band is not drawn. `follow` is the band
   that holds the car ahead's speed (drive.js followTarget): a second,
   violet marker the thumb is steered onto to match them, which comes to
   lie inside the hold band as the speeds converge. */
export function drawSlider(ctx, size, slider, v = null, grade = 0, stop = null, follow = null, track = sliderTrack(size), say = null) {   // `say(ctx, words, x, y, colour, align, baseline)`: a look that writes the words itself (sixteen/skin.js); the track is then solid, in `say.track`: its edge, its own colour
  const x = size.w - SLIDER_W / 2, { top, bottom } = track, mid = (top + bottom) / 2;   // `track`: iso/controls.js sliderTrack, the ends the pointer reads
  const yOf = (u) => mid - (u * (bottom - top)) / 2;
  const tell = say ?? ((c, words, tx, ty, colour, align, base) => { c.fillStyle = colour; c.font = FONT; c.textAlign = align; c.textBaseline = base; c.fillText(words, tx, ty); });
  ctx.lineCap = "round";
  if (say) { ctx.strokeStyle = say.track[0]; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); }
  ctx.strokeStyle = say ? say.track[1] : "rgba(255,255,255,0.14)"; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath(); ctx.moveTo(x, yOf(NEUTRAL)); ctx.lineTo(x, yOf(-NEUTRAL)); ctx.stroke();
  let holding = false, stopping = false, following = false;
  /* THE STOP MARKER takes the hold band's place when there is something
     to stop for (drive.js stopFor): the band is every pressure that
     brings the car to rest at the line, the white bar the pressure that
     puts it exactly there. Hold the thumb on the bar and the bar stays
     still; leave it late and the bar slides down the brake. */
  if (stop) {
    stopping = slider >= stop.lo - 0.005 && slider <= stop.hi + 0.005;
    const y0 = yOf(Math.min(1, stop.hi)), y1 = yOf(Math.max(-1, stop.lo));
    /* Orange to stop, teal to slow for a corner: the same mechanic, two
       reasons, told apart at a glance. */
    const hue = stop.kind === "corner" ? "76,208,190" : "255,138,76";
    ctx.strokeStyle = stopping ? `rgba(${hue},0.95)` : `rgba(${hue},0.6)`; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, Math.max(y0 + 2, y1)); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 16, yOf(stop.at)); ctx.lineTo(x + 16, yOf(stop.at)); ctx.stroke();
    tell(ctx, stop.kind === "corner" ? `corner ${Math.round(stop.vc * 3.6)}` : stop.line ? "stop at line" : "stop behind", x - 22, yOf(stop.at), `rgba(${hue},1)`, "right", "middle");
    if (!stop.can) {
      tell(ctx, stop.kind === "corner" ? "too fast" : "can't stop", x, bottom + 4, "#e0574f", "center", "top");
    }
  } else if (v != null) {
    const band = holdBand(v, grade);
    holding = slider >= band.lo && slider <= band.hi;
    if (band.lo > 1) {
      /* The hill costs more than the engine has: the band is off the top. */
      tell(ctx, "can't hold", x, top - 4, "#f2b84b", "center", "bottom");
    } else {
      const y0 = yOf(Math.min(1, band.hi)), y1 = yOf(Math.max(-1, band.lo));
      ctx.strokeStyle = holding ? "rgba(111,182,255,0.9)" : "rgba(111,182,255,0.55)"; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, Math.max(y0 + 1, y1)); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 14, yOf(band.at)); ctx.lineTo(x + 14, yOf(band.at)); ctx.stroke();
      tell(ctx, "hold", x - 20, yOf(band.at), "rgba(111,182,255,0.9)", "right", "middle");
    }
    /* THE FOLLOW TARGET, drawn over the hold band. Matched -- the two
       overlap -- it says so where "hold" is. */
    if (follow && follow.at <= 1) {
      following = slider >= follow.lo - 0.01 && slider <= follow.hi + 0.01;
      const matched = follow.matched;
      const f0 = yOf(Math.min(1, follow.hi)), f1 = yOf(Math.max(-1, follow.lo));
      ctx.strokeStyle = following ? "rgba(190,140,255,0.95)" : "rgba(190,140,255,0.6)"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x, f0); ctx.lineTo(x, Math.max(f0 + 1, f1)); ctx.stroke();
      ctx.strokeStyle = "rgba(190,140,255,0.95)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 14, yOf(follow.at)); ctx.lineTo(x + 14, yOf(follow.at)); ctx.stroke();
      tell(ctx, matched ? "matched" : follow.can ? "follow" : "too close", x - 20, yOf(follow.at) + (matched ? 12 : 0), "rgba(190,140,255,0.95)", "right", "middle");
    }
  }
  const y = yOf(slider);
  ctx.fillStyle = stopping ? (stop.kind === "corner" ? "#4cd0be" : "#ff8a4c") : holding ? "#6fb6ff" : following ? "#be8cff" : slider > NEUTRAL ? "#6cc070" : slider < -NEUTRAL ? "#e0574f" : "#cfd3da";
  ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
  tell(ctx, stopping ? (stop.kind === "corner" ? "SLOW" : "STOP") : holding ? "HOLD" : following ? "FLW" : slider > NEUTRAL ? "GO" : slider < -NEUTRAL ? "BRK" : "--", x, y, "rgba(0,0,0,0.6)", "center", "middle");
}

/* THE TIME TO THE CAR AHEAD (drive.js headwayOf), top right above the
   throttle bar: the seconds until the player's front reaches where the car
   ahead's rear is now. The maintainer kept it when the gauge it sat on was
   replaced by the follow target (27 October): "keep the current time to
   impact indicator though, I like it". */
export function drawHeadway(ctx, size, hw) {
  if (!hw) return;
  ctx.textAlign = "right"; ctx.textBaseline = "bottom";
  ctx.font = FONT; ctx.fillStyle = "rgba(230,232,236,0.6)";
  ctx.fillText(`${hw.secs.toFixed(1)} s`, size.w - 4, SLIDER_TOP - 2);
}

/* THE STOP, JUDGED (drive.js): manner before position, the maintainer's
   own rule -- a harsh stop is a braking fault wherever it ends; a
   controlled one in the wrong place is short or over the line. */
export function drawStop(ctx, size, y, last, age) {
  if (!last || age >= 3.5) return;
  const word = { clean: "clean stop", harsh: `harsh stop -- ${last.peak.toFixed(1)} m/s² braking`, short: `stopped ${(-last.err).toFixed(1)} m short`, over: `over the line by ${last.err.toFixed(1)} m` }[last.verdict];
  ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillStyle = { clean: "#6cc070", harsh: "#e0574f", short: "#f2b84b", over: "#e0574f" }[last.verdict];
  ctx.fillText(word, size.w / 2, y);
}

/* THE TURN, JUDGED: the corner's speed beside the car's while the turn
   is ahead, and how it went once it is done -- so the player learns
   what a corner wants from what it gave them. `last` is the car's
   `lastTurn`, `age` seconds since it was judged. */
export function drawCorner(ctx, size, y, kmh, cornerSpeed, last, age) {
  ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = "600 13px system-ui, sans-serif";
  if (cornerSpeed != null) {
    const want = Math.round(cornerSpeed * 3.6);
    ctx.fillStyle = kmh > want * 1.15 ? "#e0574f" : kmh > want ? "#f2b84b" : "#6cc070";
    ctx.fillText(`corner: ${want} km/h`, size.w / 2, y);
  } else if (last && age < 3.5) {
    const word = { clean: "clean turn", rough: `rough turn — scrubbed ${Math.round(last.scrubbed * 3.6)} km/h`, wide: "ran wide", cut: "cut the corner", slow: "crawled round" }[last.verdict];
    ctx.fillStyle = { clean: "#6cc070", rough: "#f2b84b", wide: "#e0574f", cut: "#e0574f", slow: "rgba(230,232,236,0.6)" }[last.verdict];
    ctx.fillText(word, size.w / 2, y);
  }
}

/* The wheel: a bar along the bottom left that fills left or right of
   centre. */
export function drawWheelBar(ctx, size, steer, say = null) {
  const wx = 24, wy = size.h - 22, ww = Math.min(180, size.w * 0.4);
  if (say) {   // a look with letters of its own (as drawSlider's `say`): solid, square, in its edge
    const at = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }, m = wx + ww / 2, d = (steer * ww) / 2;
    at(say.track[0], wx - 2, wy - 5, ww + 4, 10); at(say.track[1], wx, wy - 3, ww, 6); at("#ffd83c", Math.min(m, m + d) - 1, wy - 3, Math.abs(d) + 2, 6); at("#ffffff", m - 1, wy - 5, 2, 10);
    say(ctx, "steer: drag here", wx, wy - 9, "#ffffff", "left", "bottom"); return;
  }
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + ww, wy); ctx.stroke();
  ctx.strokeStyle = "#cfd3da";
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2 + (steer * ww) / 2, wy); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = FONT; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
  ctx.fillText("steer: drag here", wx, wy - 8);
}

/* THE INDICATORS: a chevron in each top corner, lit and blinking when
   that signal is on, the way the one on the dash is. `now` in ms. */
export function drawSignals(ctx, size, signal, now, { label = true } = {}) {
  const on = signal && Math.floor(now / 400) % 2 === 0;
  for (const side of ["left", "right"]) {
    const lit = signal === side && on, armed = signal === side;
    const cx = side === "left" ? SIGNAL_ZONE.w / 2 : size.w - SIGNAL_ZONE.w / 2, cy = SIGNAL_ZONE.h / 2;
    ctx.fillStyle = lit ? "#f2b84b" : armed ? "rgba(242,184,75,0.35)" : "rgba(255,255,255,0.14)";
    const d = side === "left" ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + d * 22, cy); ctx.lineTo(cx - d * 4, cy - 16); ctx.lineTo(cx - d * 4, cy - 6); ctx.lineTo(cx - d * 22, cy - 6);
    ctx.lineTo(cx - d * 22, cy + 6); ctx.lineTo(cx - d * 4, cy + 6); ctx.lineTo(cx - d * 4, cy + 16); ctx.closePath(); ctx.fill();
    if (label) {
      ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = FONT; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(side === "left" ? "signal left" : "signal right", cx, cy + 20);
    }
  }
}

/* THE HORN BUTTON, top centre between the signals: a disc with the horn's
   sound arcs, white while the player's own horn is sounding. */
export function drawHorn(ctx, size, sounding, { label = true } = {}) {
  const cx = size.w / 2, cy = HORN_ZONE.h / 2, r = 16;
  ctx.fillStyle = sounding ? "#ffffff" : "rgba(255,255,255,0.14)";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = sounding ? "#111114" : "rgba(255,255,255,0.55)"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(cx - 5, cy, 2.5, 0, 2 * Math.PI); ctx.stroke();
  for (const f of [7, 12]) { ctx.beginPath(); ctx.arc(cx - 5, cy, f, -0.75, 0.75); ctx.stroke(); }
  if (label) {
    ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = FONT; ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillText("horn", cx, cy + 20);
  }
}

/* A line of readout at the top left, small and steady. */
export function drawReadout(ctx, text, x = 8, y = 6, { up = false, maxW = Infinity } = {}) {
  ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  /* One line per newline, each wrapped on words to `maxW` (a phone cut the
     instrument's numbers off at the edge); `up`: the last line at y, the
     others above it. */
  const lines = [];
  for (const para of String(text ?? "").split("\n")) {
    let cur = "";
    for (const w of para.split(" ")) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && ctx.measureText && ctx.measureText(next).width > maxW) { lines.push(cur); cur = `  ${w}`; } else cur = next;
    }
    lines.push(cur);
  }
  lines.forEach((l, i) => ctx.fillText(l, x, up ? y - (lines.length - 1 - i) * 15 : y + i * 15));
}

/* A LINE SPOKEN (sim/voice.js): the speaker's name and what they said, in
   a band under the horn, across the top -- where the eye already goes for
   the signal taps -- for SAID_FOR seconds, fading over the last. Never under
   14 px of type; two lines at most on a phone, wrapped on words. */
export const SAID_FOR = 4.5;
const SPEAKER_TINT = { "A.U.T.O.": "#7fd3ff", Jay: "#f2b84b", Victor: "#ff6b6b", Brenda: "#f3b6d6", Mason: "#5fe0f0", Hannah: "#c9a56b" };
export function drawCaption(ctx, size, said, now) {
  if (!said) return;
  const age = now - said.at;
  if (age < 0 || age >= SAID_FOR) return;
  const alpha = age > SAID_FOR - 0.8 ? (SAID_FOR - age) / 0.8 : 1;
  const top = 80, maxW = Math.min(size.w - 32, 520), fs = 15;
  ctx.font = `600 ${fs}px system-ui, sans-serif`;
  const words = `${said.who}: ${said.text}`.split(" "), lines = [];
  let cur = "";
  for (const wd of words) { const next = cur ? cur + " " + wd : wd; if (ctx.measureText(next).width > maxW - 24 && cur) { lines.push(cur); cur = wd; } else cur = next; }
  if (cur) lines.push(cur);
  const h = lines.length * (fs + 5) + 14, w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 24);
  const x = (size.w - w) / 2;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(14,16,20,0.82)";
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, top, w, h, 10) : ctx.rect(x, top, w, h); ctx.fill();
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  lines.forEach((l, i) => {
    const y = top + 7 + i * (fs + 5);
    if (i === 0) {
      const name = `${said.who}:`;
      ctx.fillStyle = SPEAKER_TINT[said.who] ?? "#ffffff"; ctx.fillText(name, x + 12, y);
      ctx.fillStyle = "#eef0f3"; ctx.fillText(l.slice(name.length), x + 12 + ctx.measureText(name).width, y);
    } else { ctx.fillStyle = "#eef0f3"; ctx.fillText(l, x + 12, y); }
  });
  ctx.globalAlpha = 1;
}

/* WHERE TO GO NEXT (sim/route.js): one line, top left under the readout,
   for as long as there is a destination -- "Left at the next
   intersection, 120 m", "Straight on", "Arriving". Never under 14 px. */
export function drawNav(ctx, size, text, { y = 26, colour = "#7fd3ff" } = {}) {
  if (!text) return;
  ctx.font = "600 14px system-ui, sans-serif";
  const w = Math.min(size.w - 16, ctx.measureText(text).width + 20), x = 8;
  ctx.fillStyle = "rgba(14,16,20,0.82)";
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, 26, 8) : ctx.rect(x, y, w, 26); ctx.fill();
  ctx.fillStyle = colour; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText(text, x + 10, y + 13);
}

/* THE FARE, PAID (sim/money.js): what the job paid, what the drive took
   off it and why, the tip, and the balance -- on the canvas for
   RECEIPT_FOR seconds, never React state. `now` and `receipt.at` in seconds. */
export const RECEIPT_FOR = 7;
export function drawReceipt(ctx, size, receipt, now) {
  if (!receipt) return;
  const age = now - receipt.at;
  if (age < 0 || age >= RECEIPT_FOR) return;
  const f = receipt.fare, lines = [];
  lines.push([`Fare ${money(f.base)}`, "#ffffff"]);
  for (const o of f.off) lines.push([`  -${Math.round(o.share * 100)}%  ${o.why}`, "#ff9b8a"]);
  if (f.tip) lines.push([`  tip +${money(f.tip)}  -- a clean drive`, "#8ff0a4"]);
  lines.push([`Paid ${money(f.total)}   balance ${money(receipt.balance)}`, "#ffd34d"]);
  ctx.globalAlpha = age > RECEIPT_FOR - 0.8 ? (RECEIPT_FOR - age) / 0.8 : 1;
  ctx.font = "600 15px system-ui, sans-serif";
  const w = Math.min(size.w - 32, Math.max(...lines.map(([t]) => ctx.measureText(t).width)) + 28), h = 14 + lines.length * 22;
  const x = (size.w - w) / 2, y = size.h * 0.32;
  ctx.fillStyle = "rgba(14,16,20,0.88)";
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 10) : ctx.rect(x, y, w, h); ctx.fill();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  lines.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.fillText(t, x + 14, y + 18 + i * 22); });
  ctx.globalAlpha = 1;
}
const money = (x) => `${(x ?? 0).toFixed(2)}`;

/* =====================================================================
   WHO THIS DRIVER IS (the maintainer's request, 28 October; SIMULATOR IN
   FLIGHT 34): the car tapped, its FIVE AXES AND COMPLIANCE each on its own
   bar -- never a summary score, because the question being asked of the
   screen is WHICH axis is low in a driver behaving badly. Each bar is the
   rating as the driver holds it; confidence, the one axis with a middle
   (core/driver.js CONFIDENT_ENOUGH), is drawn from timid to bold with the
   optimum marked, so a bold driver and a timid one read as different
   failures. The colour is soundness against the project's own lines:
   lacking at or under LACKING_AT, competent at or over COMPETENT_AT.
   ===================================================================== */
export const CARD_W = 204, CARD_H = 132;
const LABELS = { observation: "observation", confidence: "confidence", steering: "steering", braking: "braking", knowledge: "knowledge", compliance: "compliance" };
export function drawDriverCard(ctx, x, y, d, { axes, soundnessOf, lacking, competent, middle }) {
  if (!d?.ratings) return;
  ctx.fillStyle = "rgba(20,22,26,0.88)"; ctx.fillRect(x, y, CARD_W, CARD_H);
  ctx.strokeStyle = "#f2b84b"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, CARD_W - 1, CARD_H - 1);
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.font = "600 11px system-ui, sans-serif"; ctx.fillStyle = "#ffffff";
  ctx.fillText(d.rival ? d.rival : d.id, x + 8, y + 6);
  ctx.font = FONT; ctx.fillStyle = "rgba(230,232,236,0.7)"; ctx.textAlign = "right";
  ctx.fillText(d.weakOn?.length ? `weak: ${d.weakOn.join(", ")}` : "weak on nothing", x + CARD_W - 8, y + 7);
  const bx = x + 74, bw = CARD_W - 74 - 60;
  axes.forEach((a, i) => {
    const ry = y + 26 + i * 17, v = d.ratings[a] ?? 1, s = soundnessOf(d.ratings, a);
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(230,232,236,0.85)"; ctx.font = FONT;
    ctx.fillText(LABELS[a] ?? a, x + 8, ry + 1);
    ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(bx, ry + 2, bw, 8);
    ctx.fillStyle = s <= lacking ? "#e0574f" : s >= competent ? "#6cc070" : "#f2b84b";
    if (a === "confidence") {
      /* from the optimum toward the side they are off on */
      const m = bx + bw * middle, p = bx + bw * v;
      ctx.fillRect(Math.min(m, p), ry + 2, Math.max(2, Math.abs(p - m)), 8);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(m - 0.5, ry, 1, 12);
    } else ctx.fillRect(bx, ry + 2, bw * v, 8);
    ctx.textAlign = "right"; ctx.fillStyle = "rgba(230,232,236,0.85)";
    ctx.fillText(a === "confidence" ? (v < middle - 0.05 ? `timid ${v.toFixed(2)}` : v > middle + 0.05 ? `bold ${v.toFixed(2)}` : v.toFixed(2)) : v.toFixed(2), x + CARD_W - 4, ry + 1);
  });
}

/* THE FRAME METER (17 Nov 2026, Jay's instrument): frames a second, the worst frame and how many were long, and the sim step's median, over the last
   second, drawn top-left in clean mode too. A median hides stutter: a steady 60 with an odd 200 ms frame reads fine on an average and feels terrible,
   so the worst and the count of long frames are the point. Fps and step side by side tell a render problem (fps down, step flat) from a sim one
   (step up). Plain numbers in two arrays; nothing here touches React, and the text is rebuilt four times a second, not every frame. */
export const LONG_FRAME_MS = 50;
export function makeFrameMeter(windowMs = 1000) {
  const frames = [], steps = [];   // frames: [at, gap, cb, stepMs, nSteps] where cb/stepMs/nSteps are what the PREVIOUS frame's callback did (the work that preceded this arrival); steps: [at, ms]
  let text = "", text2 = "", builtAt = -Infinity, last = null, prev = null, acc = { n: 0, ms: 0 };
  const trim = (a, now) => { while (a.length && a[0][0] < now - windowMs) a.shift(); };
  return {
    /** A frame arrived at `now` (the rAF timestamp). */
    frame(now) { if (last != null) frames.push([now, now - last, prev?.cb, prev?.stepMs, prev?.n]); last = now; trim(frames, now); },
    /** A sim step took `ms`. */
    step(now, ms) { steps.push([now, ms]); acc.n++; acc.ms += ms; trim(steps, now); },
    /** This frame's own callback is over: it took `cbMs` in all, and carried the steps counted since the last call (DECISIONS 10.137: a long gap is the work BEFORE it, so the next arrival reads this). */
    work(cbMs) { prev = { cb: cbMs, stepMs: acc.ms, n: acc.n }; acc = { n: 0, ms: 0 }; },
    stats(now) {
      trim(frames, now); trim(steps, now);
      const ds = frames.map((f) => f[1]);
      const span = frames.length ? now - (frames[0][0] - frames[0][1]) : 0;
      const fps = span > 0 ? (frames.length * 1000) / span : 0;
      const sm = steps.map((s) => s[1]).sort((a, b) => a - b);
      /* WHAT MADE EACH LONG GAP (DECISIONS 10.137): the previous frame's callback ran for >= 60% of the gap -> it was OUR script, and it was the sim step if the steps were at least half of it, the draw if not; a callback that was short -> the delay was outside the page's script (raster, GPU, compositor, the browser). A frame with no record of its predecessor is not counted. */
      let ls = 0, ld = 0, lo = 0; for (const f of frames) if (f[1] > LONG_FRAME_MS && f[2] != null) { if (f[2] >= 0.6 * f[1]) { if (f[3] >= 0.5 * f[2]) ls++; else ld++; } else lo++; }
      const cbs = frames.map((f) => f[2]).filter((x) => x != null), sx = steps.map((x) => x[1]);
      return { fps, worst: ds.length ? Math.max(...ds) : 0, long: ds.filter((d) => d > LONG_FRAME_MS).length, step: sm.length ? sm[sm.length >> 1] : null, n: ds.length, stepMax: sx.length ? Math.max(...sx) : null, cbMax: cbs.length ? Math.max(...cbs) : null, cbMed: cbs.length ? cbs.sort((a, b) => a - b)[cbs.length >> 1] : null, longStep: ls, longDraw: ld, longOther: lo };
    },
    text(now) {
      if (now - builtAt >= 250) {
        const s = this.stats(now);
        text = s.n ? `${Math.round(s.fps)} fps · worst ${Math.round(s.worst)} ms · ${s.long} long · step ${s.step == null ? "-" : s.step.toFixed(1)} ms` : "";
        text2 = s.n && s.cbMax != null ? `step max ${s.stepMax == null ? "-" : Math.round(s.stepMax)} · page ${Math.round(s.cbMed)}/${Math.round(s.cbMax)} ms · long by step ${s.longStep} draw ${s.longDraw} other ${s.longOther}` : "";
        builtAt = now;
      }
      return text;
    },
    /** The second line: the tail and what the long gaps were made of. */
    text2() { return text2; },
  };
}
export function drawFrameMeter(ctx, text, text2 = "", x = 8, y = 4) {
  if (!text) return;
  ctx.font = "600 11px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  const w = ctx.measureText ? ctx.measureText(text).width + 10 : 200;
  ctx.fillStyle = "rgba(14,16,20,0.6)"; ctx.fillRect(x, y, w, 16);
  ctx.fillStyle = "#e6e8ec"; ctx.fillText(text, x + 5, y + 2);
  if (text2) { const w2 = ctx.measureText ? ctx.measureText(text2).width + 10 : 200; ctx.fillStyle = "rgba(14,16,20,0.6)"; ctx.fillRect(x, y + 17, w2, 16); ctx.fillStyle = "#e6e8ec"; ctx.fillText(text2, x + 5, y + 19); }
}
