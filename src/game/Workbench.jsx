/* =====================================================================
   WORKING ON THE EXHAUST (Jay, 26 December 2026: "Really let people change the exhaust themselves, detailed models and then get into a good traffic/driving sim after"): the screen round the lift (three/lift.js).
   It opens with the car on its wheels, so the player hears what they have; up it goes, and the work is done on the picture, not on a list. What may be done next is read from the job (exhaust.js nextAt); this file words it.
   The system is kept once every section is on and every fastener tight; leaving with the job open puts the old one back.
   No React state from the frame loop: the rev counter is written to its own elements.
   ===================================================================== */
import React, { useEffect, useRef, useState } from "react";
import "./menu/menu.css";
import { inkOn } from "./menu/onroad.js";
import { CARS } from "./cars.js";
import { JOINTS, SECTIONS, SECTION_NAMES, PIPE, pipeOn, pipesOf, STOCK_SYSTEM, isStockSystem, cleanSystem, nextAt, finished, isFree, heldBy, holding, hasPipe, soundWords } from "./exhaust.js";
import { tunedCar } from "./upgrades.js";
import { benchEngine, shopSounds } from "./benchsound.js";

const sameSystem = (a, b) => SECTIONS.every((s) => a?.[s] === b?.[s]);

/* `want` { section, part }: the part picked in the menu's Build, so the car goes straight up with that section in front of the player and the part marked on the shelf; `onBuy(part id)` sells a part from the shelf itself (a second tap, so a
   finger that slips costs nothing), where the menu has no shop to go to. */
export default function Workbench({ id, ups = {}, owned = null, credits = 0, want = null, onBuy = null, onShop = null, onSave, onDrive, onBack, Lift = null }) {
  const canvasRef = useRef(null), liftRef = useRef(null), engRef = useRef(null), throttle = useRef(0), revRef = useRef(null), numRef = useRef(null), carried = useRef(null);
  const [askBuy, setAskBuy] = useState(null), wanted = useRef(want);
  const [st, setSt] = useState(null);                        // the lift's own: { job, going, focus, up }
  const [section, setSection] = useState("muffler"), [thumbs, setThumbs] = useState({}), [failed, setFailed] = useState(false), [running, setRunning] = useState(false), [hearStock, setHearStock] = useState(false);
  const [fitted, setFitted] = useState(cleanSystem(ups.exhaust));   // the last whole system
  const [side, setSide] = useState(() => typeof window !== "undefined" && window.innerWidth > window.innerHeight * 1.15), [came, setCame] = useState(null);   // held sideways, the words stand at the right and the car at the left; `came`: the system it went up with
  useEffect(() => { const f = () => setSide(window.innerWidth > window.innerHeight * 1.15); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const base = CARS[id], job = st?.job, up = !!st?.up, whole = job ? finished(job) : fitted, system = whole ?? fitted;

  useEffect(() => {
    let off = false;
    Promise.all([Lift ? Promise.resolve(Lift) : import("./three/lift.js"), import("./three/pipethumbs.js")]).then(([m, t]) => {
      if (off || !canvasRef.current) return;
      const l = m.newLift(canvasRef.current, { carId: id, system: fitted, colour: base.colour, ups, hear: shopSounds, onChange: (s) => { if (!off) setSt(s); } });
      if (!l) { setFailed(true); return; }
      liftRef.current = canvasRef.current.lift = l; l.raise(false);   // on the element too, for the browser's own play (tools/browser-play.mjs)
      let breath = 0;
      l.run((dt) => {
        const e = engRef.current; if (!e) return;
        const o = e.frame(throttle.current, dt);
        l.shake(0.35 + 0.65 * o.u);
        breath += dt; if (breath > 0.16) { breath = 0; l.puff("breath", 0.5 + o.u); }
        if (o.pops > 0.55 && e.open) l.puff("flame", o.pops);
        if (revRef.current) { revRef.current.style.width = `${Math.round((100 * o.rpm) / o.redline)}%`; revRef.current.style.background = o.u > 0.86 ? "#ff5b45" : "#fff"; }
        if (numRef.current) numRef.current.textContent = `${(Math.round(o.rpm / 50) * 50).toLocaleString("en-US")} rpm`;
      });
      setTimeout(() => { if (!off) setThumbs(t.pipeThumbs(id)); }, 400);
    }).catch(() => setFailed(true));
    return () => { off = true; engRef.current?.stop(); engRef.current = null; liftRef.current?.stop(); liftRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  /* a whole new system is kept at once */
  useEffect(() => { if (whole && !sameSystem(whole, fitted)) { setFitted(whole); onSave?.(whole); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [job]);

  const stopEngine = () => { engRef.current?.stop(); engRef.current = null; throttle.current = 0; setRunning(false); };
  const start = (stock = hearStock) => {
    const from = Math.max(0.001, engRef.current?.revs ?? 0) * (engRef.current ? 1 : 0); engRef.current?.stop();   // changing over keeps the revs, so the two are heard back to back
    const pipes = stock ? { ...STOCK_SYSTEM } : job?.on ?? fitted, e = benchEngine(base, pipes, from);
    if (e) { const missing = SECTIONS.some((s) => pipes[s] == null); e.open = missing || SECTIONS.reduce((n, s) => n * (PIPE[pipes[s]]?.note.pops ?? 1), 1) > 2; }
    engRef.current = e; setRunning(true);
  };
  const lift = (on) => { stopEngine(); setHearStock(false); if (on && !dirty) setCame(system); liftRef.current?.raise(on); };
  const goTo = (s) => { setSection(s); liftRef.current?.look(s); };
  useEffect(() => { const w = wanted.current; if (!st || !w) return; wanted.current = null; setCame(system); liftRef.current?.raise(true); goTo(w.section); }); // eslint-disable-line react-hooks/exhaustive-deps
  const sell = (p) => { if (!onBuy) { onShop?.(); return; } if (credits < p.price) return; if (askBuy !== p.id) { setAskBuy(p.id); return; } setAskBuy(null); onBuy(p.id); };
  const at = st && SECTIONS.includes(st.focus) ? st.focus : section;
  useEffect(() => { if (st && SECTIONS.includes(st.focus)) setSection(st.focus); }, [st]);
  const next = job ? nextAt(job, at, st.going[at]) : null, begun = job && (job.on[at] == null || heldBy(job, at).length < holding(at).length || JOINTS.some((j) => j.id === st.focus && j.joins.includes(at))), dirty = job && !whole;
  const leave = () => { onBack?.(); };

  /* the shelf: a card is tapped, or carried up on to the car by the finger */
  const grab = (pid) => ({
    onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); carried.current = { pid, x: e.clientX, y: e.clientY, on: false }; },
    onPointerMove: (e) => { const c = carried.current; if (!c || c.pid !== pid) return; if (!c.on && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 10) c.on = true; if (c.on) liftRef.current?.carryTo(pid, e.clientX, e.clientY - 40); },
    onPointerUp: () => { const c = carried.current; carried.current = null; if (!c) return; if (c.on) liftRef.current?.letGo(); else liftRef.current?.fetch(pid); },
    onPointerCancel: () => { carried.current = null; liftRef.current?.dropCarry(); },
  });
  const pedal = {
    onPointerDown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); throttle.current = 1; }, onPointerUp: () => { throttle.current = 0; }, onPointerCancel: () => { throttle.current = 0; },
    onKeyDown: (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); throttle.current = 1; } }, onKeyUp: () => { throttle.current = 0; }, onContextMenu: (e) => e.preventDefault(),
  };
  const now = tunedCar(id, { ...ups, exhaust: system }), was = tunedCar(id, { ...ups, exhaust: null });

  const paint = base.colour, look = { "--paint": paint, "--on": inkOn(paint) }, stock = isStockSystem(system), fmt = (n) => n.toLocaleString("en-US");
  const Back = <button className="back" onClick={leave}><i aria-hidden="true">‹</i>Garage</button>;
  if (failed) return <div className="mn" style={look}><div className="ui"><header>{Back}</header><div className="low"><h2>This device can't show the lift.</h2><button className="slab" onClick={leave}><b>Garage</b><i aria-hidden="true">→</i></button></div></div></div>;
  /* the menu's own look (menu/menu.css): one solid block, in the car's paint, on what comes next */
  return (
    <div className="mn" style={look}>
      <canvas ref={canvasRef} data-lift="" className="on" aria-label={`${base.name} on the lift`} />
      <div className={`ui lift ${up ? "up" : ""} ${side ? "land" : ""}`}>
        <header>{Back}<span className="gap" />
          {up && <button className={`line small ${whole && !begun && !sameSystem(whole, came) ? "on" : ""}`} onClick={() => lift(false)}>{whole ? "Start it up" : "Hear it as it is"}</button>}</header>
        {up && job && (
          <div className="pipes">
            {SECTIONS.map((s) => { const on = job.on[s], tight = on && heldBy(job, s).length === holding(s).length; return (
              <button key={s} data-section={s} aria-pressed={at === s} onClick={() => goTo(s)}><b>{SECTION_NAMES[s]}</b><span className={tight ? "" : "loose"}>{!on ? "Off the car" : tight ? pipeOn(id, on).name : isFree(job, s) ? "Hanging loose" : "Not tight"}</span></button>); })}
          </div>
        )}
        <div className="low">
          {!st && <h2>Rolling it in</h2>}
          {up && job && begun && next && (
            <div className="next" data-next={next.kind}><h2>{next.say}</h2>
              {(next.kind === "undo" || next.kind === "tighten") && <p className="sub">Hold a ring until it's done.</p>}
              {next.kind === "lower" && <p className="sub">Drag it, or tap it.</p>}
              {next.kind === "raise" && <p className="sub">Drag one up, or tap it.</p>}
            </div>
          )}
          {up && job && job.on[at] == null && (
            <div className="parts n3 shelf" data-shelf={at}>
              {pipesOf(at).map((q) => pipeOn(id, q.id)).map((p) => { const mine = owned == null || hasPipe(owned, p.id); return (   // a part not bought yet is on the shelf to be seen, with its price: a tap buys it, or goes to the shop
                <button key={p.id} data-pipe={p.id} data-mine={mine} {...(mine ? grab(p.id) : { onClick: () => sell(p) })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (mine) liftRef.current?.fetch(p.id); else sell(p); } }} className={mine && want?.part === p.id ? "wanted" : ""}>
                  {thumbs[p.id] ? <img src={thumbs[p.id]} alt="" draggable={false} /> : <i />}
                  <b>{p.name}</b><span>{soundWords(p)}</span>{!mine && <em>{!onBuy ? `Shop · ${fmt(p.price)}` : credits < p.price ? `${fmt(p.price - credits)} to go` : askBuy === p.id ? `Tap to buy, ${fmt(p.price)}` : fmt(p.price)}</em>}
                </button>); })}
            </div>
          )}
          {up && job && !begun && <>
            <div><h2>{pipeOn(id, job.on[at]).name}</h2><p className="sub">{pipeOn(id, job.on[at]).say}</p></div>
            <button className="slab" data-begin="" onClick={() => liftRef.current?.begin(at)}><b>Take it off</b><i aria-hidden="true">→</i></button>
          </>}
          {!up && st && <>
            <div><h2>{dirty ? "Exhaust not finished" : stock ? "Stock exhaust" : "Your exhaust"}</h2>
              <p className="sub">{Math.round(now.topKmh)} km/h, 0-100 in {now.t100.toFixed(1)} s{!stock ? `. It was ${Math.round(was.topKmh)} km/h and ${was.t100.toFixed(1)} s` : ""}.</p>
              {dirty && <p className="sub">Finish the job to drive it. Leaving now puts your old exhaust back.</p>}</div>
            {running && <div className="revs"><span className="bar"><u ref={revRef} /></span><span ref={numRef} /></div>}
            {running && !isStockSystem(job?.on ?? system) && (
              <div className="two">{[[true, "Stock sound"], [false, dirty ? "As it is now" : "Yours"]].map(([k, w]) => <button key={w} className="line" aria-pressed={hearStock === k} onClick={() => { setHearStock(k); start(k); }}>{w}</button>)}</div>
            )}
            <div className="two"><button className="line" data-up="" onClick={() => lift(true)}>{dirty ? "Back under it" : "Lift the car"}</button><button className="line" data-drive="" disabled={!!dirty} onClick={() => { stopEngine(); onDrive?.(system); }}>Drive it</button></div>
            {running ? <button className="slab hold" data-rev="" {...pedal}><b>Hold to rev</b></button> : <button className="slab" data-start="" onClick={() => start()}><b>Start the engine</b><i aria-hidden="true">→</i></button>}
          </>}
        </div>
      </div>
    </div>
  );
}
