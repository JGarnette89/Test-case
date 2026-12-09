/* The page tools/measure/slice35-render.mjs loads: the game's own Endless loop (src/game/HighwayRun.js) on a canvas over a WebGL one, as Game.jsx lays them out, with a few handles for the script that drives it. Not part of the game. */
import { runHighwayDrive } from "../../../src/game/HighwayRun.js";
import { newEndless, withLowCam } from "../../../src/game/endless.js";
import { createStage } from "../../../src/game/three/stage.js";
import { timeOf } from "../../../src/game/daynight.js";

window.__s35 = {
  timeOf,
  last: null,
  stop: null,
  /* opts: { seed, car, wave, low, beams (false strips the stage's beams), plain (no WebGL: the classic look) } */
  start(opts) {
    window.__s35.stop?.();
    const gl = document.getElementById("gl"), c2 = document.getElementById("c2");
    const fresh = (el) => { const n = el.cloneNode(false); el.replaceWith(n); return n; };
    const glc = opts.plain ? null : fresh(gl), cv = fresh(c2);
    if (!opts.plain) glc.id = "gl"; else { gl.style.display = "none"; }
    cv.id = "c2";
    const es0 = newEndless(opts.seed, { car: opts.car ?? "fastback", wave: opts.wave ?? 1 }), hs0 = opts.low ? withLowCam(es0) : es0;
    const makeStage = (g) => { const st = createStage(g); if (!st) return st; window.__s35.stage = st; const f = st.frame; st.frame = (p) => { window.__s35.last = p; return f(opts.beams === false ? { ...p, beams: null } : p); }; return st; };
    window.__s35.stop = runHighwayDrive({ canvas: cv, gl: glc, hs0, low: !!opts.low, makeStage, onEnd: () => {} });
    return { time: timeOf(opts.seed) };
  },
  /* what is on screen now: the cues and the blinkers among the actors the stage was last given */
  look() {
    const p = window.__s35.last;
    if (!p) return null;
    const a = p.actors;
    return { notice: a.filter((x) => x.hornCue?.kind === "notice").length, over: a.filter((x) => x.hornCue?.kind === "over").length, brake: a.filter((x) => x.brakeLamp).length, blink: a.filter((x) => x.blinker).length, n: a.length };
  },
  key(k) { window.dispatchEvent(new KeyboardEvent("keydown", { key: k })); window.dispatchEvent(new KeyboardEvent("keyup", { key: k })); },
};
