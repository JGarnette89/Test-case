/* =====================================================================
   THE NIGHT CLIMB'S TEST PAGE (climb.js; Jay, 29 December 2026: "Build it"). A page opened with ?climb is this and nothing else (main.jsx): pick a free car, a middle one or a supercar, all stock and all already yours here, and
   drive one clear night with the climb's racers on the road and two gas stations a lap to bank at (station.js; Jay, 30 December: "Build the gas station"). The game's own screens don't know it is there.

   NOTHING IS KEPT: no best, no credits, no ghost, no last car. All it writes is the look, under the game's own keys: the player picks it here too (Jay, 30 December: "Try to keep this option on all test builds").
   ===================================================================== */
import React, { useEffect, useRef, useState } from "react";
import "./menu/menu.css";
import { CARS } from "./cars.js";
import { newEndless, withLowCam, kmOf, END_WORDS } from "./endless.js";
import { runHighwayDrive } from "./HighwayRun.js";
import { hasWebGL } from "./three/stage.js";
import { pointsText } from "./chain.js";
import { statsOf } from "./carstats.js";
import { conditionsFor } from "./conditions.js";
import { inkOn } from "./menu/onroad.js";
import { noUps } from "./upgrades.js";
import { GROUPS, CLIMB, PICKS, metWords } from "./climb.js";
import { threader } from "../../tools/lib/threader.mjs";
import { LAP } from "./sections.js";
import { atFork, toSide } from "../../tools/lib/side-start.mjs";
import { SIGHTS } from "./lot.js";
import { PLAY, SHOWN, SHELF, fillAt, startsAt, perkWords } from "./stopplay.js";
import { shopSounds } from "./benchsound.js";
import { lookOf, LOOK_LABEL } from "./dashcam.js";
import { readJSON, writeJSON } from "../storage.js";

const PLURAL = { green: "Green racers", pink: "Pink racers", named: "Victor, Mason, Hannah", old: "Your old car" };
const LOOK_KEYS = { raster: "yourturn.raster", sixteen: "yourturn.sixteen", dash: "yourturn.dashcam" };
const LOOKS = ["raster", "sixteen", "smooth", "dashcam"], CAP = (s) => s[0].toUpperCase() + s.slice(1);

const WORDS = { night: "You called it a night." };
/* What the night kept and what it lost (station.js `settled`): the big number over it is what was banked. */
const bankWords = ({ banked, lost, stops, kept }) => kept ? `Your crash cover saved ${pointsText(kept)}. You lost ${pointsText(lost)}.` : lost >= 1 ? `${banked >= 1 ? "Banked." : "Nothing banked."} You lost ${pointsText(lost)} points you hadn't banked.` : stops ? "Banked, all of it." : "Nothing banked.";

/* THE TRAVEL CENTER'S SCREEN, under the live picture: what was banked, the five things to look at (a finger on the picture turns it) with something to do at each (stopplay.js), and on or home. A press in its first moments is the thumb that was driving, and does nothing. */
const FILLED = { full: "Full tank, right on the line.", good: "Close. A little short of the line.", half: "Half a tank. No head start.", spill: "Too long, it spilled. No head start." };
const still = (e) => e.preventDefault();
/* Held with a thumb, or with a key: `down` and `up`, once each. */
const held = (down, up) => ({ onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); down(); }, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up, onContextMenu: still, onKeyDown: (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { still(e); down(); } }, onKeyUp: up, onBlur: up });

/* THE PUMP: hold, and let go on the line. The gauge is moved by hand, not by React. */
function Pump({ stop, view, set }) {
  const bar = useRef(null), say = useRef(null), run = useRef(null), done = view.did.fill, had = done ? Math.min(1.1, done.level) : 0;
  useEffect(() => () => cancelAnimationFrame(run.current?.id), []);
  const show = (v) => { if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, v / 1.1)})`; if (say.current) say.current.textContent = `${Math.round(Math.min(v, 1.1) * PLAY.LITRES)} L`; };
  const up = () => { const r = run.current; if (!r) return; run.current = null; cancelAnimationFrame(r.id); const v = fillAt((performance.now() - r.at) / 1000); show(v); shopSounds.clunk(); set(stop.fill(v)); };
  const down = () => { if (done || run.current) return; const r = { at: performance.now(), id: 0, n: 0 }; run.current = r; const step = () => { if (run.current !== r) return; const v = fillAt((performance.now() - r.at) / 1000); show(v); if (Math.floor(v * 24) > r.n) { r.n = Math.floor(v * 24); shopSounds.tick(); } if (v >= 1.1) up(); else r.id = requestAnimationFrame(step); }; step(); };
  return <div className="do"><div className="gauge" aria-hidden="true"><i ref={bar} style={{ transform: `scaleX(${had / 1.1})` }} /><em style={{ left: `${PLAY.FULL / 0.011}%`, width: `${(1 - PLAY.FULL) / 0.011}%` }} /><b ref={say}>{Math.round(had * PLAY.LITRES)} L</b></div>
    {done ? <p className="told" data-did={`fill-${done.kind}`}>{FILLED[done.kind]}{view.perks.links ? ` You start at x${startsAt(view.perks.links).toFixed(1)}.` : ""}</p> : <button className="act" data-do="fill" {...held(down, up)}>Hold to fill, let go on the line</button>}</div>;
}
/* THE PIT: the needle kept in the band by holding and letting go, while it wanders. */
function Pit({ stop, view, set, busy, setBusy }) {
  const band = useRef(null), pin = useRef(null), warm = useRef(null), left = useRef(null), was = view.did.pit;
  const start = () => { setBusy(true); stop.turn((T, end) => {
    if (pin.current) { pin.current.style.left = `${T.rev * 100}%`; if (T.band != null) { band.current.style.left = `${(T.band - PLAY.WIDE) * 100}%`; band.current.dataset.good = T.good ? "1" : ""; } warm.current.style.transform = `scaleX(${T.warm})`; left.current.textContent = Math.max(0, Math.ceil(PLAY.PIT_S - T.t)); }
    if (end) { setBusy(false); set(end); }
  }); };
  if (busy) return <div className="do"><div className="crowd"><span>The crowd</span><div className="gauge thin"><i ref={warm} /></div><span ref={left}>{PLAY.PIT_S}</span></div>
    <div className="gauge revs" aria-hidden="true"><em ref={band} style={{ width: `${PLAY.WIDE * 200}%` }} /><u ref={pin} /></div>
    <button className="act big" data-do="hold" {...held(() => stop.hold(true), () => stop.hold(false))}>Hold for revs, keep it in the band</button></div>;
  return <div className="do">{was ? <p className="told" data-did={`pit-${was.how}`}>{was.how === "won" ? "They loved it." : was.how === "spun" ? "You hit the limiter and spun out." : "Time's up."} {was.points ? `+${pointsText(was.points)} banked.` : "Nobody clapped."}</p>
    : <button className="act" data-do="pit" onClick={start}>Take your car in for a turn</button>}</div>;
}
/* THE SHOW ROW: one car at a time. */
function Row({ stop, view, set, i, setI }) {
  const c = SHOWN[i], on = view.perks.call && c.race && view.perks.call.g === c.race.g && view.perks.call.name === c.race.name, near = (by) => () => { const n = (i + by + SHOWN.length) % SHOWN.length; setI(n); stop.show(n); };
  return <div className="do"><p className="told" data-shown={c.id}><b>{c.car}</b> {c.who ? `${c.who}, races at ${c.kmh} km/h` : "Only here to be looked at"}</p>
    <div className="three"><button className="act" data-do="next" onClick={near(1)}>Next car</button><button className="act" data-do="rev" onClick={stop.rev}>Rev it</button>
      {c.race && <button className="act" data-do="call" aria-pressed={!!on} onClick={() => set(stop.call(on ? null : i))}>{on ? "Called out" : "Race them"}</button>}</div></div>;
}
/* THE STORE: paid for with what is banked. */
function Shelf({ stop, view, set }) {
  return <div className="do shelf">{SHELF.map((x) => { const got = view.did[x.id], can = got || view.banked >= x.costs;
    return <button key={x.id} data-buy={x.id} aria-pressed={!!got} disabled={!can} onClick={() => { if (got) return; shopSounds.click(); set(stop.buy(x.id)); }}><b>{x.say}</b><span>{x.line}</span><em>{got ? "Got it" : pointsText(x.costs)}</em></button>; })}</div>;
}

function Pumps({ stop, paint, left }) {
  const [at, setAt] = useState(0), [view, set] = useState(() => stop.till()), [busy, setBusy] = useState(false), [car, setCar] = useState(0), [pic, setPic] = useState(null);
  const press = (f) => () => { if (performance.now() - stop.since < 600) return; left(); f(); }, S = SIGHTS[at], all = perkWords(view.perks);
  const go = (by) => () => { const i = (at + by + SIGHTS.length) % SIGHTS.length; setAt(i); if (SIGHTS[i].id === "row") stop.show(car); else stop.look(i); };
  const snap = () => { shopSounds.click(); stop.snap((src) => setPic(src ?? "none")); }, away = () => { setPic(null); setBusy(false); stop.look(at); };
  const back = <button className="home" data-go="night" onClick={press(stop.end)}>Call it a night</button>;
  return <div className="mn climb pumps" data-pumps={stop.n} style={{ "--paint": paint, "--on": inkOn(paint) }}><div className="ui"><div className="low">
    {pic && <div className="photo" data-photo=""><div className="flash" />{pic === "none" ? <p className="told">This browser won't give me the picture.</p> : <img src={pic} alt="Your car under the moose" />}<p className="told">Press and hold the picture to save it.</p><div className="two"><button className="act" data-do="again" onClick={() => setPic(null)}>Take another</button><button className="act" data-do="done" onClick={away}>Done</button></div></div>}
    {!busy && <div className="sights"><button data-look="back" aria-label="Look at the last one" onClick={go(-1)}>‹</button><p><b data-sight={S.id}>{S.say}</b><span>{S.line || "Drag to look around"}</span></p><button data-look="next" aria-label="Look at the next one" onClick={go(1)}>›</button></div>}
    {S.id === "car" && <Pump stop={stop} view={view} set={set} />}
    {S.id === "pit" && <Pit stop={stop} view={view} set={set} busy={busy} setBusy={setBusy} />}
    {S.id === "row" && <Row stop={stop} view={view} set={set} i={car} setI={setCar} />}
    {S.id === "store" && <Shelf stop={stop} view={view} set={set} />}
    {S.id === "sign" && (busy ? <div className="do"><p className="told">Drag to frame it.</p><div className="two"><button className="act" onClick={away}>Back</button><button className="act" data-do="snap" onClick={snap}>Take it</button></div></div> : <div className="do"><button className="act" data-do="photo" onClick={() => { setBusy(true); stop.pose(); }}>Take a photo with your car</button></div>)}
    {!busy && <><div className="till"><h1 data-banked="">{pointsText(view.banked)}</h1><p className="sub" data-got="">{stop.n > 1 ? `Banked tonight. +${pointsText(stop.got)} here.` : "Banked. Yours, even if you crash."}</p></div>
    <div className="leave">{back}<button className="slab" data-go="on" onClick={press(stop.go)}><b>Back on the road{all && <small data-perks="">{all}</small>}</b><i aria-hidden="true">→</i></button></div></>}
  </div></div></div>;
}

export default function ClimbTest() {
  const [car, setCar] = useState(PICKS[0][0]), [phase, setPhase] = useState("pick"), [run, setRun] = useState(0), [end, setEnd] = useState(null), [pics, setPics] = useState({}), [look, setLook] = useState(null), [able, setAble] = useState(null), [stop, setStop] = useState(null);
  const canvas = useRef(null), gl = useRef(null);
  useEffect(() => {
    let off = false; const ok = hasWebGL(); setAble(ok);
    Promise.all([readJSON(LOOK_KEYS.raster, true), readJSON(LOOK_KEYS.sixteen, false), readJSON(LOOK_KEYS.dash, false)]).catch(() => [true, false, false]).then(([raster, sixteen, dash]) => { if (!off) setLook({ raster: raster !== false, sixteen: sixteen === true, dash: dash === true }); });
    if (ok) {
      import("./three/rigmodel.js").then((m) => m.pickRigModel(true)).catch(() => {});
      import("./three/carmodels.js").then((m) => m.pickCarModels(true)).catch(() => {});
      import("./three/showroom.js").then((m) => m.thumbsOf(PICKS.map(([id]) => ({ id, ups: noUps(), colour: CARS[id].colour })), true, 720, 396)).then((t) => { if (!off) setPics(t); }).catch(() => {});
    }
    return () => { off = true; };
  }, []);
  const pickLook = (k) => { const n = { raster: k === "raster", sixteen: k === "sixteen", dash: k === "dashcam" }; setLook(n); for (const q of Object.keys(n)) writeJSON(LOOK_KEYS[q], n[q]).catch(() => {}); };
  /* Built after the screen has said so, as Game.jsx builds a run. */
  useEffect(() => {
    if (phase !== "drive" || !look) return undefined;
    let halt = null; setStop(null);
    const h = setTimeout(() => {
      const seed = 2, cond = conditionsFor(seed, { time: "night", season: "summer", weather: "clear" });
      const ask = { car, race: false, sections: true, vary: true, sides: true, cond, reckless: true, keep: true, pace: true, climb: true, stations: true }, lay = newEndless(seed, ask).lay, side = lay.sides.map((s, i) => [s.station ? (((s.fork - lay.startAt) % LAP) + LAP) % LAP : 1e9, i]).sort((a, b) => a[0] - b[0])[0][1];
      const hs0 = withLowCam(newEndless(seed, { car, sections: true, vary: true, sides: true, ...ask })), to = toSide(side), drv = threader(CARS[car], { nerve: 1.3, goal: (e) => (e.sec >= 100 ? null : to(e)) });
      window.__bot = (e) => (window.__wild ? { slider: 1, steer: 0.5 } : drv(e));
      halt = runHighwayDrive({ canvas: canvas.current, gl: able ? gl.current : null, hs0, low: able, raster: able && look.raster, sixteen: able && look.sixteen && !look.raster, dash: able && look.dash && !look.raster,
        onStop: (at, hand) => setStop({ ...at, ...hand, since: performance.now() }),
        onEnd: (v) => { if (v.again) setRun((n) => n + 1); else { setEnd({ ...v, car, at: performance.now() }); setPhase("pick"); } } });
    }, 60);
    return () => { clearTimeout(h); halt?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, run, look]);

  if (phase === "drive") return <div key={run} style={{ position: "fixed", inset: 0, background: "#08090b" }}>
    <canvas ref={gl} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }} />
    <canvas ref={canvas} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none", opacity: stop && able ? 0 : 1, transition: "opacity 0.3s" }} />{/* the panel and the controls, out of the station's way */}
    {stop && <Pumps stop={stop} paint={CARS[car].colour} left={() => setStop(null)} />}
  </div>;

  const met = end ? Object.keys(GROUPS).map((g) => [g, metWords(end.climb?.[g])]).filter(([, w]) => w) : [], paint = CARS[car].colour;
  return <div className="mn climb" style={{ "--paint": paint, "--on": inkOn(paint) }}>
    <div className="ui">{pics[car] && <img className="hero" src={pics[car]} alt="" />}<div className="low">
      {end ? <><p className="sub" data-why="">{WORDS[end.why] ?? END_WORDS[end.why] ?? end.why} {CARS[end.car].name}, {kmOf(end.m).toFixed(1)} km.</p><h1 data-score="">{pointsText(end.stop.banked)}</h1>
        <p className="sub" data-bank="">{bankWords(end.stop)}</p>
        <div className="met">{met.length ? met.map(([g, w]) => <p key={g} data-met={g}><i style={{ background: GROUPS[g].paint ?? "#fff" }} /><b>{PLURAL[g]}</b> {w}</p>) : <p>No racer reached you this time.</p>}</div></>
        : <><h1>Night climb</h1><p className="sub">Racers drive at their own speed tonight, whatever you drive. Stay close to one for {CLIMB.HOLD_S} seconds and it's a race, first to {CLIMB.RACE_M / 1000} km. Victor, Mason and Hannah each bring a crew. Your old car comes by too.</p><p className="sub">Your score only counts once you bank it. Take the exit to Monte's to bank it, and look around while you're there. If you crash, you lose what you haven't banked.</p></>}
      <div className="rungs" role="group" aria-label="Car">{PICKS.map(([id, what]) => <button key={id} data-car={id} aria-pressed={car === id} onClick={() => setCar(id)}>
        {pics[id] ? <img src={pics[id]} alt="" /> : <span className="shape" />}<b>{CARS[id].name}</b><span>{what}</span><span>{statsOf(CARS[id]).top} km/h</span></button>)}</div>
      {able && look && <div className="lookrow" role="group" aria-label="Look">{LOOKS.map((k) => <button key={k} data-looks={k} aria-pressed={lookOf(look.raster, look.dash, look.sixteen) === k} onClick={() => pickLook(k)}>{CAP(LOOK_LABEL[k])}</button>)}</div>}
      <button className="slab" data-go="drive" onClick={() => { if (end && performance.now() - end.at < 600) return; /* a second tap on the pause menu's End run, which stands in the same place */ setRun((n) => n + 1); setPhase("drive"); }}><b>{end && end.car === car ? "Again" : `Drive the ${CARS[car].name}`}</b><i aria-hidden="true">→</i></button>
      <p className="note">A test. Nothing here changes your garage, credits or bests.</p>
    </div></div></div>;
}
