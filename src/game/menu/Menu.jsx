/* =====================================================================
   THE MENU (Jay, 27 December 2026: "I want an overhaul from the very main menu. Whole design philosophy, modern, incorporating the upgrade options sensibly and making buying a new vehicle an exciting moment"; 28 December, of the
   prototype: "Build and install"). THE CAR IS THE MENU: the game opens in the player's garage with their car in front of them, and every screen is that one room with the camera somewhere else in it (scene.js).

     Main menu  what the game is, Play, and the ways to learn it (Jay, 28 December: "I want to begin from the very main menu, and arrive here after that. A new player will have no idea what to do"): the same room in the dark. Play
              turns the lights on. A new player's garage says what each way on is for, and their first Drive stops at How to play once (`g.newcomer`).
     Garage   the car, Drive, and three ways on: Build, Cars, Road. The car being saved for stands behind.
     Build    one job at a time (exhaust, engine, brakes, handling, tires). A part is bought where it is fitted, and only parts that fit this car are shown; tapping one puts it on the car, with the old number beside the new, before a
              credit is spent. There is no parts shop any more, and a job on the exhaust still goes to the lift (Workbench.jsx).
     Cars     a region's cars one at a time, cheapest first. One not owned is a black shape (Jay, 22 December) with its name. Hold to hear it; hold to buy it.
     Road     the look, the road, the time, the season and the weather of the next run.
     Result   the end of a run: the score, the credits it earned and how far they go toward the next car.
     Learn    Learn to drive (Jay, 28 December: "just bring it into the whole experience"): its rounds and their level, then each round's verdict and the set, the car waiting at the open door. `g.lessons` holds them.
              The room's lights are the round's stars: all of them for three.

   This file is the words and what the buttons ask for; Game.jsx owns the car, the purse, the parts and the storage and hands them in as `g`. No React state from the frame loop: the purse counting down and the bars are written to
   their own elements. Without a picture of the room (a phone that cannot make one, a check under SSR) every screen still works on a plain ground.
   ===================================================================== */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./menu.css";
import rasterPic from "./looks/raster.jpg";
import sixteenPic from "./looks/sixteen.jpg";
import smoothPic from "./looks/smooth.jpg";
import dashcamPic from "./looks/dashcam.jpg";
import { CARS, CAR_IDS, REGIONS, RIG_ID, isRig } from "../cars.js";
import { carsOf } from "../garage.js";
import { tunedCar, noUps } from "../upgrades.js";
import { partsFor, PARTS, PART, GRADE_NAMES, TIRE_SLOT, fittedIn, ownedOf, whereIs } from "../parts.js";
import { TIRES, TIRE_IDS, STOCK_TIRES, cleanTires } from "../tires.js";
import { CHASSIS, PAIR } from "../chassis.js";
import { SECTIONS, SECTION_NAMES, STOCK_SYSTEM, pipeOn, pipesOf, pipesFor, hasPipe, isStockSystem, cleanSystem } from "../exhaust.js";
import { driveLabel } from "../drivetrain.js";
import { statsOf, stopOnTires } from "../carstats.js";
import { lookOf, LOOK_LABEL } from "../dashcam.js";
import { TIMES_OF_DAY, SEASONS, WEATHERS, WEATHER_NAMES, REAL, realNow } from "../conditions.js";
import { roadFromCode, dailyRoad, isDaily, roadWords } from "../seedrace.js";
import { TRUCK_STARS } from "../unlocks.js";
import { pointsText, multText } from "../chain.js";
import { kmOf, END_WORDS } from "../endless.js";
import { isMuted, setMuted, audioContext } from "../audio.js";
import { shopSounds as sfx } from "../benchsound.js";
import { BUILD } from "../../iso/perf.js";
import { OUTSIDE, thud } from "./light.js";
import { inkOn } from "./onroad.js";
import { END_WORDS as ROUND_END, delayWords, reactionWords } from "../words.js";

export const JOBS = Object.freeze([["exhaust", "Exhaust"], ["engine", "Engine"], ["brakes", "Brakes"], ["handling", "Handling"], [TIRE_SLOT, "Tires"]]);
const MOTOR_WORDS = { i4: "Inline four", i5: "Inline five", i6: "Inline six", v6: "V6", v8: "V8", v10: "V10", v12: "V12", f4: "Flat four", f6: "Flat six", r2: "Rotary" }, AIR = { single: "Turbo", twin: "Twin-turbo", blower: "Supercharged" };
export const engineWords = (id) => { const c = CHASSIS[id]; if (!c) return "Diesel"; const w = MOTOR_WORDS[c.motor], a = PAIR.includes(id) ? "twin" : c.air; return AIR[a] ? `${AIR[a]} ${/^V\d/.test(w) ? w : w.toLowerCase()}` : w; };
/* Under the hood: what stands where the air goes in, or where a kit would bolt on (Jay, 22 December 2026: "something to show where the turbo gets attached would be nice"). `m` room.js's mount. */
export const mountWords = (id, m) => (m.kind === "blower" ? (m.on ? "Supercharger" : "Supercharger bolts on here") : !m.on ? "Turbo bolts on here" : m.twin ? "Twin turbos" : "Turbo");
const fmt = (n) => Math.round(n).toLocaleString("en-US"), cap = (w) => w.charAt(0).toUpperCase() + w.slice(1), clamp01 = (x) => Math.min(1, Math.max(0, x));
const LOOKS = [["raster", rasterPic], ["sixteen", sixteenPic], ["smooth", smoothPic], ["dashcam", dashcamPic]];
const calmNow = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const wideNow = () => typeof window !== "undefined" && window.innerWidth > window.innerHeight * 1.1;
/* The time of day outside, for the light at the door: the pinned road's, or the one the next run will have. */
export const timeOutside = (g) => g.road?.time ?? (g.cond.time === REAL ? realNow().time : g.cond.time);

/* ---- what is on a car */
export const fitOf = (g, id) => ({ ups: { ...noUps(), ...(g.upgrades[id] ?? {}) }, exhaust: cleanSystem(g.exhausts[id]) });
const carWith = (id, { ups, exhaust }) => tunedCar(id, { ...ups, exhaust: isStockSystem(exhaust) ? null : exhaust });
const jobsDone = (g, id) => { const { ups, exhaust } = fitOf(g, id); return (isStockSystem(exhaust) ? 0 : 1) + ["engine", "brakes", "handling"].filter((s) => ups[s] > 0).length + (cleanTires(ups.tires) === STOCK_TIRES ? 0 : 1); };
/* The car being saved for: the player's pick while it is not theirs, else the cheapest they don't have. */
export const savingFor = (g) => { const left = CAR_IDS.filter((id) => !g.has(id)); return left.includes(g.saving) ? g.saving : left.sort((a, b) => CARS[a].price - CARS[b].price)[0] ?? null; };
const nextLine = (g, id) => (!id ? "Every car is yours" : g.credits >= CARS[id].price ? `You can buy the ${CARS[id].name}` : `${fmt(CARS[id].price - g.credits)} to the ${CARS[id].name}`);

/* ONE JOB'S PARTS on this car, cheapest first: { id, name, note, price, on, own (it is on the shelf, free, or on another car), away (that car), fit (the car with it on), act }. */
export function partsOfJob(g, id, job, section) {
  const now = fitOf(g, id);
  if (job === "exhaust") return pipesOf(section).map((q) => pipeOn(id, q.id)).map((p) => { const on = now.exhaust[section] === p.id, own = hasPipe(pipesFor(g.pipes, id), p.id); return { id: p.id, name: p.name, price: p.price, on, own, note: on ? "On the car" : own ? "Yours" : fmt(p.price), fit: { ...now, exhaust: { ...now.exhaust, [section]: p.id } }, act: own ? { kind: "lift", section, part: p.id } : { kind: "buypipe", section, part: p.id } }; });
  const here = fittedIn(g.parts, id, job)?.part ?? null, put = (p) => (job === TIRE_SLOT ? { ...now, ups: { ...now.ups, tires: p ? p.tires : undefined } } : { ...now, ups: { ...now.ups, [job]: p ? p.grade : 0 } });
  const stock = { id: "stock", name: job === TIRE_SLOT ? TIRES[STOCK_TIRES].name : "Stock", price: 0, on: !here, own: true, note: !here ? "On the car" : "Yours", fit: put(null), act: { kind: "off", slot: job } };
  const list = job === TIRE_SLOT ? TIRE_IDS.filter((t) => t !== STOCK_TIRES).map((t) => PARTS.find((p) => p.tires === t)) : partsFor(id, job).slice().reverse();
  return [stock, ...list.map((p) => {
    const copies = ownedOf(g.parts, p.id), spare = copies.find((o) => !whereIs(g.parts, o.uid)), on = here === p.id, away = !on && !spare && copies.length ? whereIs(g.parts, copies[0].uid).car : null;
    const name = p.id === "street-engine" ? "Intake" : p.id === "supercharger" && ["single", "twin"].includes(CHASSIS[id].air) ? "Bigger turbos" : job === TIRE_SLOT ? p.name : p.name.replace(/, .*/, "");   // its exhaust is the Exhaust job's now
    return { id: p.id, name, grade: GRADE_NAMES[p.grade], price: p.price, on, own: on || copies.length > 0, away, note: on ? "On the car" : spare ? "Yours" : away ? `On the ${CARS[away].name}` : fmt(p.price), fit: put(p), act: copies.length ? { kind: "fit", uid: (spare ?? copies[0]).uid } : { kind: "buy", part: p.id } };
  })];
}

/* ---- pieces of a screen */
const Stat = ({ k, v, u }) => <div><b>{v}<small>{u ? ` ${u}` : ""}</small></b><span>{k}</span></div>;
/* The number now and the number with the part, on one bar: `less` where a smaller number is the better one. */
function Gauge({ k, now, next, unit, digits = 0, less = false, max }) {
  const same = Math.abs(now - next) < 0.5 * 10 ** -digits, up = less ? next < now : next > now, share = (v) => `${100 * (less ? clamp01((max - v) / max + 0.12) : clamp01(v / max))}%`;
  return <div className={`g ${same ? "" : up ? "up" : "down"}`}><span>{k}</span><b>{!same && <s>{now.toFixed(digits)}</s>}{next.toFixed(digits)}<small> {unit}</small></b><i><u style={{ width: share(now) }} /><u className="new" style={{ width: share(next) }} /></i></div>;
}
function Gauges({ id, job, now, next }) {
  const a = carWith(id, now), b = carWith(id, next), A = statsOf(a), B = statsOf(b);
  if (job === "brakes") return <div className="gauges"><Gauge k="Stops from 100" now={A.stop} next={B.stop} unit="m" digits={1} less max={48} /></div>;
  if (job === "handling") return <div className="gauges"><Gauge k="Grip in a bend" now={A.grip} next={B.grip} unit="g" digits={2} max={1.4} /></div>;
  if (job === TIRE_SLOT) { const t = cleanTires(now.ups.tires), u = cleanTires(next.ups.tires); return <div className="gauges"><Gauge k="Stops on a dry road" now={stopOnTires(a, t, "clear")} next={stopOnTires(a, u, "clear")} unit="m" less max={60} /><Gauge k="Stops in snow" now={stopOnTires(a, t, "snow")} next={stopOnTires(a, u, "snow")} unit="m" less max={110} /></div>; }
  return <div className="gauges"><Gauge k="Top speed" now={A.top} next={B.top} unit="km/h" max={380} /><Gauge k="0-100" now={A.t100} next={B.t100} unit="s" digits={1} less max={18} /></div>;
}
const Short = ({ price, credits }) => <div className="slab short"><u style={{ width: `${100 * clamp01(credits / price)}%` }} /><b>{fmt(price - credits)} to go</b><em>{fmt(price)}</em></div>;
const Slab = ({ children, note = null, ...p }) => <button className="slab" {...p}><b>{children}</b>{note != null ? <em>{note}</em> : <i aria-hidden="true">→</i>}</button>;
function Top({ back = null, onBack, credits, purse, children }) {
  return <header>{back && <button className="back" onClick={onBack}><i aria-hidden="true">‹</i>{back}</button>}<span className="gap" /><b className="purse" data-credits={credits}><span ref={purse}>{fmt(credits)}</span> credits</b>{children}</header>;
}
/* A name fits the screen whatever its length. */
function Name({ children, className = "" }) {
  const ref = useRef(null);
  const fit = useCallback(() => { const h = ref.current; if (!h) return; h.style.fontSize = ""; const k = h.clientWidth / h.scrollWidth; if (k < 1) h.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(h).fontSize) * k * 0.985)}px`; }, []);
  useLayoutEffect(fit);
  useEffect(() => { document.fonts?.ready?.then(fit); }, [fit]);
  return <h1 ref={ref} className={className}>{children}</h1>;
}
const Options = ({ name, value, values, onPick }) => <fieldset><legend>{name}</legend><div className="opts">{values.map(([v, w]) => <button key={v} aria-pressed={value === v} onClick={() => onPick(v)}>{w}</button>)}</div></fieldset>;

const Stars = ({ n, few = false }) => <div className={`stars ${few ? "few" : ""}`} role="img" aria-label={`${n} of 3 stars`}>{[0, 1, 2].map((i) => <svg key={i} className={i < n ? "on" : ""} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.6l3.1 7 7.6.7-5.7 5.1 1.7 7.5L12 18l-6.700 3.900 1.700-7.500L1.300 9.300l7.600-.7z" /></svg>)}</div>;
/* A round being made: what to do in it, on the dark, until the road is there. */
export function Brief({ paint, ix, of, title, say, hint = null }) {
  return <div className="mn" data-menu="brief" style={{ "--paint": paint, "--on": inkOn(paint) }}><div className="ui brief"><div className="low"><p>Round {ix + 1} of {of}</p><h1>{title}</h1><p className="sub">{say}</p>{hint && <p className="note">{hint}</p>}</div></div></div>;
}

/* HOW TO PLAY in one picture: the phone, a thumb on each control, numbered as the words are. */
function Hands() {
  return <svg className="hands" viewBox="0 0 132 236" role="img" aria-label="A phone with the steering at the lower left, the arrows beside it and the speed bar down the right edge">
    <rect className="case" x="1.5" y="1.5" width="129" height="233" />
    <path className="road" d="M58 78 L4 214 M74 78 L128 214" /><path className="dash" d="M66 84 V96 M66 106 V124" />
    <path className="car" d="M52 150 h28 l5 14 v22 h-38 v-22 z" />
    <rect className="part" x="8" y="203" width="50" height="22" /><path className="arrow" d="M16 214 h34 M20 210 l-4 4 4 4 M46 210 l4 4 -4 4" />
    <rect className="part" x="62" y="203" width="20" height="22" /><rect className="part" x="85" y="203" width="20" height="22" /><path className="tip" d="M76 209 l-7 5 7 5z M91 209 l7 5 -7 5z" />
    <path className="track" d="M118 52 V222" /><circle className="thumb steer" cx="33" cy="214" r="9" /><circle className="thumb gas" cx="118" cy="150" r="9" />
    <text x="33" y="195">1</text><text x="104" y="92">2</text><text x="84" y="195">3</text>
  </svg>;
}

const LIST = (g, region) => (region === "mine" ? CAR_IDS.filter(g.has) : region === "truck" ? [RIG_ID] : carsOf(region));
const LESSON = ["learn", "verdict", "set", "how"], HUBS = ["title", "home"];
let lightsOn = false;   // the room's lights have come on this visit

/* `start` { view, job, section, at }: where the menu opens, as it was left, `at` the car the row stands on. `building`: a run is being made, so the screen is the light outside until it is there. */
export default function Menu({ g, start = {}, building = false, onView = () => {} }) {
  const [view, setView] = useState(start.view ?? "home"), [job, setJob] = useState(start.job ?? "exhaust"), [section, setSection] = useState(start.section ?? "muffler"), [pick, setPick] = useState(null);
  const [region, setRegion] = useState(() => (!start.at ? "mine" : isRig(start.at) ? "truck" : CARS[start.at].region)), [at, setAt] = useState(start.at ?? null), [wide, setWide] = useState(wideNow), [sheet, setSheet] = useState(null), [holding, setHolding] = useState(false), [ready, setReady] = useState(false), [muted, setMutedOn] = useState(isMuted), [hit, setHit] = useState(0), [nudge, setNudge] = useState(false), [fresh, setFresh] = useState(null);
  const [code, setCode] = useState(""), [badCode, setBadCode] = useState(false), [asking, setAsking] = useState(false), [veil, setVeil] = useState(null);
  const canvasRef = useRef(null), sceneRef = useRef(null), purse = useRef(null), tag = useRef(null), mount = useRef(null), fill = useRef(null), veilRef = useRef(null), drag = useRef(null), live = useRef({}), busy = useRef(false);
  const car = g.garage, next = savingFor(g), fit = fitOf(g, car), options = view === "build" ? partsOfJob(g, car, job, section) : null, chosen = options && (options.find((o) => o.id === pick) ?? options.find((o) => o.on) ?? options[0]);
  const shown = view === "cars" && at ? at : car, own = view !== "cars" || g.has(at), paint = CARS[shown].colour, time = timeOutside(g);
  live.current = { g, view, job, section, at, next, car, fit, chosen, region };
  const scene = () => sceneRef.current;
  const shareOf = (id) => (id && CARS[id].price ? g.credits / CARS[id].price : 1);

  useEffect(() => { if (start.now && start.view !== view) setView(start.view); }, [start.view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onView({ view: view === "bought" ? "home" : view, job, section }); }, [view, job, section]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- the room: made once the screen is up, so the words never wait for it */
  useEffect(() => {
    if (building || !canvasRef.current || sceneRef.current) return undefined;
    let off = false, made = null;
    import("./scene.js").then(async ({ Scene }) => {
      if (off) return;
      made = new Scene(canvasRef.current, { calm: calmNow(), land: wideNow, onTag: (p) => { const t = tag.current; if (!t) return; if (!p) { t.style.visibility = "hidden"; return; } t.style.visibility = "visible"; t.style.transform = `translate(${p[0]}px, ${p[1]}px) translate(-50%, -100%)`; }, onMount: (p, m) => { const t = mount.current; if (!t) return; if (!p) { t.style.visibility = "hidden"; return; } const w = mountWords(live.current.car, m); if (t.firstChild.textContent !== w) t.firstChild.textContent = w; t.style.visibility = "visible"; t.style.transform = `translate(${p[0]}px, ${p[1]}px) translate(-50%, -100%)`; } });
      const L = live.current; made.sky(timeOutside(L.g)); await made.setMine(L.g.garage, fitOf(L.g, L.g.garage)); if (off) return;
      sceneRef.current = made; canvasRef.current.scene = made;   // for the browser's play-through (tools/browser-play.mjs), as the lift's
      if (live.current.view === "title") made.title(true); else if (live.current.view === "home") { made.open(lightsOn); lightsOn = true; } else made.at(live.current.view, live.current.job);
      setReady(true);
    }).catch((e) => { console.warn("the garage could not be drawn", e); });
    return () => { off = true; sceneRef.current = null; made?.stop(); setReady(false); };
  }, [building]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- each screen's place in the room */
  const first = useRef(true), from = useRef(null), hub = useRef("home"), read = useRef(false); if (HUBS.includes(view)) hub.current = view; if (view === "how") read.current = true;   // `hub`: where a way back leads, the main menu or the garage; `read`: How to play has been open this visit
  useEffect(() => {
    const s = scene(); if (!ready || !s) return; const L = live.current, was = first.current, before = from.current; first.current = false; from.current = view;
    if (view === "title") { if (!was) s.title(false); return; }
    if (view === "home") { if (before === "title") { lightsOn = true; s.enter(); } else if (!was) s.home(); if (L.next) s.setOther(L.next, fitOf(L.g, L.next), { share: shareOf(L.next) }); else s.setOther(null); }
    else if (view === "build") s.build(L.job);
    else if (view === "road") s.road();
    else if (LESSON.includes(view)) s.lesson(view, view === "verdict" ? L.g.lessons.verdict.stars : 3);
    else if (view === "result") { const go = () => s.result(); if (L.next) s.setOther(L.next, fitOf(L.g, L.next), { share: (g.credits - (g.end?.credits ?? 0)) / CARS[L.next].price, x: 0, z: 0 }).then(go); else s.setOther(null).then(go); }
  }, [view, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && view === "build" && !first.current) scene()?.build(job); }, [job]); // eslint-disable-line react-hooks/exhaustive-deps
  /* what is on the car: the part being looked at in Build, else its own */
  const worn = chosen ? chosen.fit : fit, wornKey = JSON.stringify([car, worn]);
  useEffect(() => { const s = scene(); if (!ready || !s || busy.current) return; if (s.mine?.id !== car) s.setMine(car, worn); else s.dress(s.mine, worn); if (s.rev && view === "build") s.engine(carWith(car, worn), worn.exhaust); }, [wornKey, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  /* the car in the showroom */
  const came = useRef(0);
  useEffect(() => { const s = scene(); if (!ready || !s || view !== "cars" || !at) return; const mine = g.has(at), dir = came.current; came.current = 0; s.cars(mine); s.setOther(at, fitOf(g, at), { own: mine, share: isRig(at) ? 0.3 : shareOf(at), x: 0, z: 0, from: dir ? 7 * dir : null }).then((ok) => { if (ok && live.current.view === "cars") s.shot("cars", 5); }); }, [view, at, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (busy.current) return; if (view === "home" || view === "cars") scene()?.saving(shareOf(view === "cars" ? at : next)); scene()?.sky(time); }, [g.credits, next, time]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let h = 0; const f = () => { setWide(wideNow()); clearTimeout(h); h = setTimeout(() => scene()?.refit(live.current.view), 60); }; window.addEventListener("resize", f); return () => { clearTimeout(h); window.removeEventListener("resize", f); }; }, []);
  /* a hidden page is silent, and the finger that held it is gone */
  useEffect(() => { const f = () => { if (document.hidden) { letGo(); unhear(); } }; document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- moving about */
  const go = (v, more = () => {}) => { if (busy.current) return; sfx.tick(); unhear(); setPick(null); setAsking(false); more(); setView(v); };
  const showCars = (id = next ?? car) => go("cars", () => { came.current = 0; setRegion(isRig(id) ? "truck" : g.has(id) ? "mine" : CARS[id].region); setAt(id); });
  const toRegion = (r) => { if (busy.current || r === region) return; sfx.tick(); const l = LIST(g, r); came.current = 1; setRegion(r); setAt(r === "mine" && l.includes(car) ? car : l[0]); };
  const step = (d) => { if (view !== "cars" || busy.current || scene()?.held) return; const l = LIST(g, region), id = l[l.indexOf(at) + d]; if (!id) return; sfx.tick(); came.current = d; setAt(id); };
  const back = () => { if (sheet) setSheet(null); else if (!HUBS.includes(view) && view !== "result" && view !== "verdict" && view !== "set") go(view === "how" || view === "learn" ? hub.current : "home"); else if (view === "home") go("title"); };

  /* ---- Build */
  const press = async (o) => {
    if (busy.current) return; const a = o.act; busy.current = true; unhear();
    try {
      if (a.kind === "buypipe" && !(await g.buyPipe(a.part, car))) return;
      if (a.kind === "buypipe" || a.kind === "lift") { sfx.lift(true); g.toLift({ section: a.section, part: a.part }); return; }
      const ok = a.kind === "off" ? await g.takeOff(car, a.slot) : a.kind === "fit" ? await g.fit(a.uid, car) : await g.buyPart(a.part, car);
      if (!ok) return; setPick(o.id); setHit((n) => n + 1); await scene()?.fitted(job);
    } finally { busy.current = false; }
  };

  /* ---- hold to hear, hold to buy */
  const hear = () => { audioContext(true)?.resume?.().catch?.(() => {}); const L = live.current, s = scene(), id = L.view === "cars" ? L.at : L.car, f = L.view === "build" ? L.chosen.fit : fitOf(L.g, id); if (!s) return; if (!s.rev) s.engine(isRig(id) ? CARS[id] : carWith(id, f), f.exhaust); s.throttle = 1; };
  const unhear = () => { const s = scene(); if (!s?.rev || busy.current) return; s.throttle = 0; clearTimeout(unhear.t); unhear.t = setTimeout(() => { if (scene() === s && s.throttle === 0 && !busy.current) s.engineOff(); }, 1400); };
  const holdBuy = () => {
    const s = scene(), id = at, price = CARS[id].price, had = g.credits; if (busy.current) return; audioContext(true)?.resume?.().catch?.(() => {});
    if (!s) { buy(id); return; }   // no room to show it in: the car is still sold
    setNudge(false); setHolding(true); clearTimeout(unhear.t); s.engineOff();
    s.hold(had / price, (k) => { if (fill.current) fill.current.style.width = `${100 * k}%`; if (purse.current) purse.current.textContent = fmt(had - price * k); }, () => buy(id));
  };
  const letGo = () => { const s = scene(); if (!s?.letGo(shareOf(live.current.at))) return; setHolding(false); if (fill.current) fill.current.style.width = "0"; if (purse.current) purse.current.textContent = fmt(live.current.g.credits); setNudge(true); setTimeout(() => setNudge(false), 1400); };
  const buy = async (id) => {
    if (busy.current) return; busy.current = true;
    const ok = await g.buyCar(id); setHolding(false);
    if (!ok) { busy.current = false; scene()?.st.bankAll(scene().level); return; }
    setView("buying"); const f = fitOf(g, id); if (scene()) await scene().reveal(carWith(id, f), f.exhaust);
    g.equip(id); setFresh(id); busy.current = false; setView("bought"); setTimeout(() => { if (!live.current.held) scene()?.engineOff(); }, 2600);
  };
  const holds = (kind) => { const down = kind === "buy" ? holdBuy : hear, up = kind === "buy" ? letGo : unhear; return {
    "data-hold": kind, onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); down(); }, onPointerUp: up, onPointerCancel: up, onContextMenu: (e) => e.preventDefault(),
    onKeyDown: (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) down(); } }, onKeyUp: up, onBlur: up }; };

  /* ---- out on the road */
  const drive = async (id = car) => {
    if (busy.current) return; if (g.newcomer && !read.current && (view === "home" || view === "road")) { hub.current = "home"; go("how"); return; }   // a first drive: the controls first, once
    if (g.newcomer) g.sawHow(); busy.current = true; clearTimeout(unhear.t); audioContext(true)?.resume?.().catch?.(() => {}); const s = scene();
    if (s && s.mine?.id === id && s.st.alive) { setView("out"); await s.driveOut(carWith(id, fit), fit.exhaust, (k) => { if (veilRef.current) veilRef.current.style.opacity = k; }); }
    setVeil(OUTSIDE[time].veil); g.drive(id, OUTSIDE[time].veil);
  };
  const again = () => { if (busy.current) return; busy.current = true; setVeil(OUTSIDE[time].veil); setTimeout(() => g.drive(g.car, OUTSIDE[time].veil), 170); };

  /* ---- the end of a run: the credits count up, and the next car's outline with them */
  const bar = useRef(null);
  useEffect(() => {
    if (view !== "result" || !g.end) return undefined; const got = g.end.credits ?? 0, to = g.credits, from = to - got, price = next ? CARS[next].price : 1; let raf = 0, t0 = null, n = 0; const ms = calmNow() || !got ? 1 : 1300;
    const f = (t) => { t0 ??= t; const k = Math.min(1, Math.max(0, t - t0 - 500) / ms), e = 1 - (1 - k) ** 3, now = from + got * e; if (purse.current) purse.current.textContent = fmt(now); if (bar.current) bar.current.style.width = `${100 * clamp01(now / price)}%`; if (next && scene()?.other?.id === next) scene().saving(now / price); if (k - n > 0.07) { n = k; sfx.tick(); } if (k < 1) raf = requestAnimationFrame(f); else if (next && to >= price && from < price) { sfx.click(); thud(60, 0.35); } };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- a finger on the room */
  const room = {
    onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, x0: e.clientX, t: e.timeStamp }; scene()?.grab(); },
    onPointerMove: (e) => { const d = drag.current; if (!d) return; scene()?.turn(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; },
    onPointerUp: (e) => { const d = drag.current; drag.current = null; if (!d) return; scene()?.drop(); const dx = e.clientX - d.x0; if (view === "cars" && Math.abs(dx) > 60 && e.timeStamp - d.t < 450) step(dx < 0 ? 1 : -1); },
    onPointerCancel: () => { drag.current = null; scene()?.drop(); },
  };
  useEffect(() => { const f = (e) => { if (e.target?.tagName === "INPUT") return; if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); else if (e.key === "Escape") back(); }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); });

  /* ---------------------------------------------------------------- the screens */
  const top = (label, onBack = () => go("home"), more = null) => <Top back={label} onBack={onBack} credits={g.credits} purse={purse}>{more}</Top>;
  const gear = <button className="gear" aria-label="Settings" onClick={() => { sfx.tick(); setSheet("settings"); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><path d="M14 4.5v5M6 14.5v5" /></svg></button>;
  const look = lookOf(g.raster, g.dash, g.sixteen), lookName = !g.lowCam ? "Top down" : cap(LOOK_LABEL[look]), roadName = g.road ? (isDaily(g.road) ? "Daily road" : g.road.code) : "New road";

  const bestCar = CAR_IDS.reduce((a, id) => ((g.bests[id] ?? 0) > (a ? g.bests[a] : 0) ? id : a), null);
  const screens = {
    title() {
      return <><h1 className="game">{g.name}</h1>
        <div className="low"><p className="pitch">{bestCar && !g.newcomer ? `Your best is ${pointsText(g.bests[bestCar])}, in the ${CARS[bestCar].name}.` : "Thread through highway traffic, earn credits, and build your cars."}</p>
          <nav className="list">
            <button className="row" data-go="how" onClick={() => go("how")}><b>How to play</b><span>Controls and points</span></button>
            <button className="row" data-go="learn" onClick={() => go("learn")}><b>Learn to drive</b><span>Whose turn is it?</span></button>
            <button className="row" data-go="settings" onClick={() => { sfx.tick(); setSheet("settings"); }}><b>Settings</b><span>Sound and camera</span></button>
          </nav>
          <Slab data-go="play" onClick={() => { audioContext(true)?.resume?.().catch?.(() => {}); go("home"); }}>Play</Slab></div></>;
    },
    how() {
      const main = hub.current === "title";
      return <>{top(main ? "Main menu" : "Garage", () => go(hub.current))}
        <div className="low"><div className="scroll"><Name>How to play</Name>
          <div className="lesson"><Hands /><ol>
            <li><b>Steer</b>Drag left or right.</li>
            <li><b>Speed</b>Slide up for gas, down for brakes. It stays where you leave it.</li>
            <li><b>Signal</b>Tap an arrow, then change lanes.</li></ol></div>
          <p className="sub"><b>Score</b> by driving fast. Pass close to cars, or signal before you change lanes, and it climbs faster.</p>
          <p className="sub"><b>Don't touch anything.</b> One hit ends the run, and your points turn into credits.</p></div>
          {main ? <Slab data-go="play" onClick={() => go("home")}>Play</Slab> : <Slab data-go="drive" onClick={() => drive()}>Start driving</Slab>}</div></>;
    },
    home() {
      const c = CARS[car], s = statsOf(carWith(car, fit)), nu = g.newcomer;
      return <>{top("Main menu", () => go("title"), gear)}
        {next && <button ref={tag} className="tag" onClick={() => showCars(next)}>{nextLine(g, next)}</button>}
        <div className="low"><Name>{c.name}</Name><p className="sub">{nu ? "Your first car, in your garage. Drive it to earn credits, then spend them on parts and on more cars." : `${s.top} km/h, 0-100 in ${s.t100.toFixed(1)} s. ${(driveLabel(c) ?? "").split(",")[0]}.`}</p>
          <nav className="ways">
            <button data-go="build" onClick={() => go("build")}><b>Build</b><span>{nu ? "Fit parts to this car" : `${jobsDone(g, car)} of ${JOBS.length} jobs done`}</span></button>
            <button data-go="cars" onClick={() => showCars(next && g.credits >= CARS[next].price ? next : car)}><b>Cars</b><span>{nu ? "Buy the next one" : `${CAR_IDS.filter(g.has).length} of ${CAR_IDS.length} are yours`}</span></button>
            <button data-go="road" onClick={() => go("road")}><b>Road</b><span>{nu ? "Choose the look and the weather" : `${roadName}, ${lookName}`}</span></button>
          </nav>
          <Slab data-go="drive" onClick={() => drive()}>Drive</Slab></div></>;
    },
    build() {
      const c = chosen, lift = job === "exhaust", short = c.price > g.credits;
      return <>{top(CARS[car].name)}
        {job === "engine" && <p ref={mount} className="mount" aria-hidden="true"><b /></p>}
        <div className="low">
          <div className="words" role="tablist" aria-label="Jobs">{JOBS.map(([k, n]) => <button key={k} role="tab" data-job={k} aria-selected={k === job} onClick={(e) => { sfx.tick(); unhear(); setPick(null); setJob(k); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest" }); }}>{n}</button>)}</div>
          {lift && <div className="sects">{SECTIONS.map((s) => <button key={s} data-section={s} aria-pressed={s === section} onClick={() => { sfx.tick(); setPick(null); setSection(s); }}>{SECTION_NAMES[s]}</button>)}</div>}
          <div className={`parts n${options.length}`}>{options.map((o) => <button key={o.id} data-part={o.id} aria-pressed={o.id === c.id} onClick={() => { sfx.seat(); setPick(o.id); }}><b>{o.name}</b><span>{o.note}</span></button>)}</div>
          <Gauges id={car} job={job} now={fit} next={c.fit} />
          {(lift || job === "engine" || c.away) && <div className="two">{(lift || job === "engine") && <button className="line" {...holds("hear")}>Hold to hear it</button>}{c.away && <button className="line" disabled={short} onClick={() => press({ ...c, act: { kind: "buy", part: c.id } })}>Buy another, {fmt(c.price)}</button>}</div>}
          {c.on ? <div key={`on${hit}`} className={`slab done ${hit ? "hit" : ""}`}><b>On the car</b></div>
            : c.own ? <Slab data-act="fit" onClick={() => press(c)}>{lift ? "Fit it on the lift" : c.id === "stock" ? "Go back to stock" : c.away ? "Move it here" : "Fit it"}</Slab>
              : short ? <Short price={c.price} credits={g.credits} /> : <Slab data-act="buy" note={fmt(c.price)} onClick={() => press(c)}>{lift ? "Buy and lift the car" : "Buy and fit"}</Slab>}
        </div></>;
    },
    cars() {
      const list = LIST(g, region), i = list.indexOf(at), c = CARS[at], rig = isRig(at), s = statsOf(rig ? c : carWith(at, fitOf(g, at))), can = g.credits >= c.price, best = g.bests[at] ?? 0;
      return <>{top("Garage")}
        <div className="words places" role="tablist" aria-label="Regions">{[["mine", "Yours"], ...REGIONS.map((r) => [r.id, r.name]), ["truck", "Truck"]].map(([k, n]) => <button key={k} role="tab" data-region={k} aria-selected={k === region} onClick={() => toRegion(k)}>{n}</button>)}</div>
        {list.length > 1 && <><button className="arr l" aria-label="Previous car" disabled={i <= 0} onClick={() => step(-1)}>‹</button><button className="arr r" aria-label="Next car" disabled={i >= list.length - 1} onClick={() => step(1)}>›</button></>}
        <div className="low">
          {list.length > 1 && <p className="pos" aria-hidden="true">{list.map((q) => <i key={q} className={`${q === at ? "on" : ""} ${g.has(q) ? "own" : ""}`} />)}</p>}
          <Name>{c.name}</Name><p className="sub" data-car={at}>{rig ? "Eighteen wheels and a trailer" : cap(c.kind)}. {engineWords(at)}.{best > 0 ? ` Best ${pointsText(best)}.` : ""}</p>
          <div className="stats"><Stat k="Top speed" v={s.top} u="km/h" /><Stat k="0-100" v={s.t100.toFixed(1)} u="s" /><Stat k="Stops from 100" v={s.stop.toFixed(1)} u="m" /></div>
          <div className="two"><button className="line" {...holds("hear")}>Hold to hear it</button>{!own && !rig && <button className="line" aria-pressed={next === at} onClick={() => { sfx.click(); g.saveFor(at); }}>{next === at ? "Saving for this one" : "Save for this one"}</button>}</div>
          {rig ? (g.truck ? <Slab data-go="drive" onClick={() => drive(RIG_ID)}>Drive the truck</Slab> : <Slab data-go="learn" onClick={() => go("learn")}>{`Earn ${TRUCK_STARS} stars to drive it`}</Slab>)
            : own ? (at === car ? <Slab data-act="home" onClick={() => go("home")}>In your garage</Slab> : <Slab data-act="equip" onClick={() => { const id = at; scene()?.setMine(id, fitOf(g, id)); g.equip(id); sfx.clunk(); go("home"); }}>Bring it in</Slab>)
              : can ? <button className="slab buy" {...holds("buy")}><u ref={fill}><b aria-hidden="true">Hold to buy</b></u><b>Hold to buy</b><em>{nudge ? "Keep holding" : fmt(c.price)}</em></button> : <Short price={c.price} credits={g.credits} />}
          {rig && !g.truck && <p className="note">The truck opens with {TRUCK_STARS} stars or more on a Hard set in Learn to drive.</p>}
        </div></>;
    },
    road() {
      const L = g.cond, pin = g.road, today = dailyRoad(), use = () => { const r = roadFromCode(code); setBadCode(!r); if (r) { g.setRoad(r); setCode(""); setAsking(false); sfx.click(); } };
      const lock = (k) => (v) => { sfx.tick(); g.setCond({ ...L, [k]: v }); };
      return <>{top(CARS[car].name)}
        <div className="low"><div className="scroll">
          <fieldset><legend>Look</legend><div className="looks">{LOOKS.map(([k, pic]) => <button key={k} data-look={k} aria-pressed={g.lowCam && look === k} onClick={() => { sfx.tick(); g.setLook(k); }}><img src={pic} alt="" /><span>{cap(LOOK_LABEL[k])}</span></button>)}</div></fieldset>
          <fieldset><legend>Road</legend><div className="opts">
            <button aria-pressed={!pin && !asking} onClick={() => { sfx.tick(); setAsking(false); g.setRoad(null); }}>New every run</button>
            <button aria-pressed={!!pin && isDaily(pin) && !asking} onClick={() => { sfx.tick(); setAsking(false); g.setRoad(today); }}>Daily road</button>
            <button aria-pressed={asking || (!!pin && !isDaily(pin))} onClick={() => { sfx.tick(); setAsking(true); }}>{pin && !isDaily(pin) ? pin.code : "A friend's code"}</button></div>
            {asking && <div className="code"><input value={code} onChange={(e) => { setCode(e.target.value); setBadCode(false); }} onKeyDown={(e) => { if (e.key === "Enter") use(); }} placeholder="Road code" aria-label="Road code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} /><button className="line" style={{ flex: "none", padding: "0 18px" }} onClick={use}>Use it</button></div>}
            {badCode && <p className="note">That code isn't a road. It looks like 03NQK8N-84.</p>}
            {pin && !asking && <p className="note">{roadWords(pin)}. Every run is on this road until you change it.</p>}
          </fieldset>
          {!pin && <><Options name="Time" value={L.time} values={[[REAL, "Real time"], ...TIMES_OF_DAY.map((v) => [v, cap(v)])]} onPick={lock("time")} />
            <Options name="Season" value={L.season} values={[[REAL, "Real season"], ...SEASONS.map((v) => [v, cap(v)])]} onPick={lock("season")} />
            <Options name="Weather" value={L.weather} values={[[REAL, "Changing"], ...WEATHERS.map((v) => [v, cap(WEATHER_NAMES[v] ?? v)])]} onPick={lock("weather")} /></>}
        </div><Slab data-go="drive" onClick={() => drive()}>Drive</Slab></div></>;
    },
    buying: () => null,
    out: () => null,
    bought() {
      const id = fresh ?? car, c = CARS[id], s = statsOf(carWith(id, fitOf(g, id)));
      return <div className="low"><p className="sub">Car {CAR_IDS.filter(g.has).length} of {CAR_IDS.length}. It's yours.</p><Name className="stamp"><span>{c.name}</span></Name>
        <div className="stats"><Stat k="Top speed" v={s.top} u="km/h" /><Stat k="0-100" v={s.t100.toFixed(1)} u="s" /><Stat k="Engine" v={engineWords(id)} /></div>
        <div className="two"><button className="line" onClick={() => go("build")}>Build it</button><button className="line" onClick={() => go("home")}>Garage</button></div>
        <Slab data-go="drive" onClick={() => drive()}>Drive it out</Slab></div>;
    },
    result() {
      const e = g.end, c = CARS[g.car], best = g.bests[g.car] ?? 0; if (!e) return null;
      return <>{top(null, null, gear)}
        <div className="low"><p className="sub"><span data-why="">{END_WORDS[e.why] ?? e.why}</span> {e.newBest ? "A new best." : best > e.score ? `The ${c.name}'s best is ${pointsText(best)}.` : ""}</p>
          <h1 className="score">{pointsText(e.score)}</h1>
          <p className="sub" data-run="">{kmOf(e.m).toFixed(1)} km, best multiplier {multText(e.bestMult)}, wave {e.wave}</p>
          <div className="toward"><div><b>+{fmt(e.credits ?? 0)} credits</b><span>{nextLine(g, next)}</span></div>{next && <span className="bar"><u ref={bar} /></span>}</div>
          <div className="two"><button className="line" data-go="build" onClick={() => go("build")}>Build</button>{next && <button className="line" onClick={() => showCars(next)}>See the {CARS[next].name}</button>}<button className="line" onClick={() => { sfx.tick(); setSheet("road"); }}>This road</button></div>
          <Slab data-go="again" onClick={again}>{g.road ? "Same road again" : "Again"}</Slab>
          <button className="plain" data-go="home" onClick={() => go("home")}>Garage</button></div></>;
    },
  };
  Object.assign(screens, {
    learn() {
      const L = g.lessons;
      return <>{top(hub.current === "title" ? "Main menu" : "Garage", () => go(hub.current))}
        <div className="low"><div className="scroll"><Name>Learn to drive</Name>
          <p className="sub">{L.size} rounds. At each intersection, go now or wait for your turn. Then drive onto the highway by hand.</p>
          <Options name="Level" value={L.level} values={L.levels} onPick={(v) => { sfx.tick(); L.pickLevel(v); }} />
          <Options name="Look" value={L.look} values={[["3d", "3D"], ["classic", "Classic"]]} onPick={(v) => { sfx.tick(); L.pickLook(v); }} />
          {toggle("Reasoning", L.reasoning, L.flipReasoning, "Shows who has the way, and when it opens")}</div>
          <Slab data-go="lessons" onClick={L.play}>Start</Slab></div></>;
    },
    verdict() {
      const L = g.lessons, v = L.verdict; if (!v) return null; const clean = v.why === "through" && !v.faults.length && !v.praise.length, times = (f) => (f.count > 1 ? ` (${f.count} times)` : "");
      return <div className="low"><p>Round {L.ix + 1} of {L.plan.length}, {L.levelName(L.plan[L.ix]?.level).toLowerCase()}. {L.title}.</p>
        <Stars n={v.stars} />
        <div className="scroll"><ul className="said">
          {v.why !== "through" && <li className="bad">{ROUND_END[v.why] ?? v.why}</li>}
          {v.faults.map((f) => <li key={f.id} className="bad">{f.words}{times(f)}</li>)}
          {v.praise.map((f) => <li key={f.id}>{f.words}{times(f)}</li>)}
          {clean && <li>A clean round.</li>}
          {v.delay != null && <li className="quiet">{delayWords(v.delay, v.openAtFreeze)}</li>}
          {v.hazard?.stoppedShort && !v.hazard.struck && v.hazard.reaction != null && <li className="quiet">{reactionWords(v.hazard.reaction)}</li>}
          {v.notes.map((f) => <li key={f.id} className="quiet">{f.words}</li>)}
        </ul></div>
        <div className="two">{L.replay && <button className="line" data-act="why" onClick={L.replay}>See why</button>}<button className="line" data-act="retry" onClick={L.again}>Try again</button></div>
        <Slab data-go="next" onClick={L.next}>{L.last ? "See your set" : "Next round"}</Slab></div>;
    },
    set() {
      const L = g.lessons, all = L.stars.reduce((a, n) => a + (n ?? 0), 0);
      return <div className="low"><p>Your set, {L.levelName(L.plan[0]?.level).toLowerCase()}.</p><h1>{all} of {L.plan.length * 3} stars</h1>
        <div className="scroll rounds">{L.plan.map((q, i) => <div key={i}><span>{q.type.title}</span><Stars n={L.stars[i] ?? 0} few /></div>)}</div>
        <div className="two"><button className="line" data-go="learn" onClick={L.toLearn}>Learn to drive</button><button className="line" data-go="home" onClick={L.toGarage}>Garage</button></div>
        <Slab data-go="lessons" onClick={L.play}>Play again</Slab></div>;
    },
  });
  const toggle = (label, on, f, more = null) => <button className="row" aria-pressed={on} onClick={() => { sfx.tick(); f(!on); }}><b>{label}{more && <span>{more}</span>}</b><em>{on ? "On" : "Off"}</em></button>;
  const sheets = {
    settings: () => <><h2>Settings</h2>
      {toggle("Sound", !muted, (on) => { setMuted(!on); setMutedOn(!on); })}
      <button className="row" data-go="learn" onClick={() => { setSheet(null); go("learn"); }}><b>Learn to drive</b><em aria-hidden="true">→</em></button>
      {toggle("Show stats", g.stats, g.setStats)}
      {toggle("Low camera", g.lowCam, g.setLowCam)}
      {toggle("Detailed cars and truck", g.models, g.setModels)}
      <p className="stampline">{BUILD}</p></>,
    road: () => { const r = g.end?.road; return <><h2>{r ? `Road ${r.code}` : "This road"}</h2>
      {r && <p className="sub">{roadWords(r)}{isDaily(r) ? ". Today's daily road" : ""}{g.end.roadBest != null ? `. Your best here ${pointsText(g.end.roadBest)}` : ""}.</p>}
      {r && !g.road && <button className="line" onClick={() => { setSheet(null); setVeil(OUTSIDE[r.time]?.veil); g.drive(g.car, OUTSIDE[r.time]?.veil, r); }}>Race this road again</button>}
      {r && <button className="line" onClick={() => g.shareRoad(r)}>Copy its code for a friend</button>}
      {g.road && <button className="line" onClick={() => { setSheet(null); setVeil(OUTSIDE[time].veil); g.drive(g.car, OUTSIDE[time].veil, null); }}>Drive a new road</button>}
      {g.roadNote && <p className="note">{g.roadNote}</p>}
      {g.end?.stats && <><p className="note">{g.end.stats.map((l, i) => <span key={i} style={{ display: "block" }}>{l}</span>)}</p><button className="line" onClick={g.copyStats}>Copy stats</button>{g.statsNote && <p className="note">{g.statsNote}</p>}</>}</>; },
  };

  return (
    <div className={`mn ${holding ? "holding" : ""}`} data-menu={building ? "building" : view} data-ready={ready ? "" : undefined} style={{ "--paint": paint, "--on": inkOn(paint) }}>
      {!building && <canvas ref={canvasRef} className={ready ? "on" : ""} aria-label={`${CARS[shown].name} in the garage`} {...room} />}
      {!building && <div key={view} className={`ui ${view} ${wide ? "land" : ""}`}>{screens[view]()}</div>}
      {!building && sheet && <div className={wide ? "land" : ""}><div className="sheet" role="dialog" aria-label={sheet === "settings" ? "Settings" : "This road"}>{sheets[sheet]()}<Slab onClick={() => { sfx.tick(); setSheet(null); }}>Back</Slab></div></div>}
      <div ref={veilRef} className={`veil ${building || veil ? "on" : ""}`} style={{ background: g.veil ?? veil ?? (building ? "#08090b" : OUTSIDE[time].veil), color: (g.veil ?? veil ?? (building ? "#08090b" : OUTSIDE[time].veil)) === OUTSIDE.day.veil || (g.veil ?? veil) === OUTSIDE.dusk.veil ? "#0b0c0e" : "#fff" }}>{building && !Object.values(g.bests).some((b) => b > 0) && <p>Swim through the traffic. The run ends when you touch anything or leave the road.</p>}</div>
    </div>
  );
}
