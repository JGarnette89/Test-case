/* =====================================================================
   WORKING ON THE EXHAUST (Jay, 26 December 2026: "Really let people change the exhaust themselves, detailed models and then get into a good traffic/driving sim after"): the screen round the lift (three/lift.js).
   It opens with the car on its wheels, so the player hears what they have; up it goes, and the work is done on the picture, not on a list. What may be done next is read from the job (exhaust.js nextAt); this file words it.
   The system is kept once every section is on and every fastener tight; leaving with the job open puts the old one back.
   No React state from the frame loop: the rev counter is written to its own elements.
   ===================================================================== */
import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, Gauge, Play } from "lucide-react";
import { CARS } from "./cars.js";
import { JOINTS, SECTIONS, SECTION_NAMES, PIPE, pipeOn, pipesOf, STOCK_SYSTEM, isStockSystem, cleanSystem, nextAt, finished, isFree, heldBy, holding, hasPipe, soundWords } from "./exhaust.js";
import { tunedCar } from "./upgrades.js";
import { benchEngine, shopSounds } from "./benchsound.js";

const TEXT = "#E6E8EC", DIM = "#9AA3B2", AMBER = "#F2B84B", GREEN = "#7fd99a", FONT = "Archivo, system-ui, -apple-system, 'Segoe UI', sans-serif";
const PANEL = { background: "rgba(16,18,22,0.86)", border: "1px solid rgba(255,255,255,0.12)" };
const BTN = { minHeight: 48, padding: "0 16px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, border: "none", background: AMBER, color: "#1a1c20", fontSize: 16, fontWeight: 700, fontFamily: FONT, cursor: "pointer", touchAction: "manipulation" };
const GHOST = { ...BTN, background: "rgba(16,18,22,0.7)", color: TEXT, border: "1px solid rgba(255,255,255,0.28)" };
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
        if (revRef.current) { revRef.current.style.width = `${Math.round((100 * o.rpm) / o.redline)}%`; revRef.current.style.background = o.u > 0.86 ? "#ff5a4a" : AMBER; }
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

  if (failed) return <div style={{ position: "fixed", inset: 0, background: "#0d0f12", color: TEXT, fontFamily: FONT, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center" }}><div style={{ fontSize: 18 }}>This device can't show the lift.</div><button style={GHOST} onClick={onBack}><ChevronLeft size={18} /> Garage</button></div>;
  return (
    <div style={{ position: "fixed", inset: 0, height: "100dvh", background: "#0d0f12", color: TEXT, fontFamily: FONT, overflow: "hidden", userSelect: "none", WebkitUserSelect: "none" }}>
      <canvas ref={canvasRef} data-lift="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none", display: "block" }} aria-label={`${base.name} on the lift`} />

      <div style={{ position: "absolute", top: "max(10px, env(safe-area-inset-top))", left: "max(10px, env(safe-area-inset-left))", right: "max(10px, env(safe-area-inset-right))", display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, pointerEvents: "auto" }}>
          <button style={{ ...GHOST, minHeight: 44, padding: "0 12px", fontSize: 14 }} onClick={leave}><ChevronLeft size={18} /> Garage</button>
          <span style={{ flex: 1 }} />
          {up && <button style={{ ...(whole && !begun && !sameSystem(whole, came) ? BTN : GHOST), minHeight: 44, padding: "0 12px", fontSize: 14 }} onClick={() => lift(false)}><ArrowDown size={18} /> {whole ? "Start it up" : "Hear it as it is"}</button>}
        </div>
        {up && job && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, pointerEvents: "auto", maxWidth: side ? 460 : 520, width: "100%", alignSelf: side ? "flex-start" : "center" }}>
            {SECTIONS.map((s) => { const on = job.on[s], tight = on && heldBy(job, s).length === holding(s).length; return (
              <button key={s} data-section={s} aria-pressed={at === s} onClick={() => goTo(s)} style={{ ...PANEL, minHeight: 46, padding: "4px 6px", color: TEXT, fontFamily: FONT, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1, borderColor: at === s ? AMBER : "rgba(255,255,255,0.14)", cursor: "pointer" }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: at === s ? AMBER : TEXT }}>{SECTION_NAMES[s]}</span>
                <span style={{ fontSize: 11, color: tight ? DIM : "#ffb58a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{!on ? "Off the car" : tight ? pipeOn(id, on).name : isFree(job, s) ? "Hanging loose" : "Not tight"}</span>
              </button>); })}
          </div>
        )}
      </div>

      <div style={{ position: "absolute", bottom: "max(12px, env(safe-area-inset-bottom))", left: "max(10px, env(safe-area-inset-left))", right: "max(10px, env(safe-area-inset-right))", display: "flex", flexDirection: "column", alignItems: side ? "flex-end" : "center", gap: 8, pointerEvents: "none" }}>
        {!st && <div style={{ ...PANEL, padding: "10px 16px", fontSize: 15 }}>Rolling it in…</div>}
        {up && job && begun && next && (
          <div data-next={next.kind} style={{ ...PANEL, padding: "8px 14px", textAlign: "center", maxWidth: side ? 268 : 520, boxSizing: "border-box" }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: next.kind === "done" ? GREEN : "#fff" }}>{next.say}</div>
            {(next.kind === "undo" || next.kind === "tighten") && <div style={{ fontSize: 12.5, color: DIM, marginTop: 2 }}>Hold a ring until it's done.</div>}
            {next.kind === "lower" && <div style={{ fontSize: 12.5, color: DIM, marginTop: 2 }}>Drag it, or tap it.</div>}
            {next.kind === "raise" && <div style={{ fontSize: 12.5, color: DIM, marginTop: 2 }}>Drag one up, or tap it.</div>}
          </div>
        )}
        {up && job && job.on[at] == null && (
          <div data-shelf={at} style={{ display: "grid", gridTemplateColumns: side ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 6, width: "100%", maxWidth: side ? 268 : 560, pointerEvents: "auto" }}>
            {pipesOf(at).map((q) => pipeOn(id, q.id)).map((p) => { const mine = owned == null || hasPipe(owned, p.id); return (   // a part not bought yet is on the shelf to be seen, with its price: a tap goes to the shop
              <div key={p.id} data-pipe={p.id} data-mine={mine} role="button" tabIndex={0} {...(mine ? grab(p.id) : { onClick: () => sell(p) })} onKeyDown={(e) => { if (e.key === "Enter") { if (mine) liftRef.current?.fetch(p.id); else sell(p); } }} style={{ ...PANEL, padding: side ? "4px 8px 4px 4px" : "6px 6px 8px", display: "flex", flexDirection: side ? "row" : "column", alignItems: side ? "center" : "stretch", gap: side ? 8 : 3, textAlign: side ? "left" : "center", touchAction: mine ? "none" : "manipulation", cursor: mine ? "grab" : "pointer", minWidth: 0, ...(mine && want?.part === p.id ? { borderColor: AMBER } : {}) }}>
                {thumbs[p.id] ? <img src={thumbs[p.id]} alt="" draggable={false} style={{ width: side ? 108 : "100%", flex: "none", aspectRatio: "3 / 2", objectFit: "contain", pointerEvents: "none", opacity: mine ? 1 : 0.45 }} /> : <span style={{ width: side ? 108 : "auto", aspectRatio: "3 / 2" }} />}
                <span style={{ display: "flex", flexDirection: "column", gap: 3 }}><span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.15 }}>{p.name}</span><span style={{ fontSize: 11, color: DIM, lineHeight: 1.2 }}>{soundWords(p)}</span>{!mine && <span style={{ fontSize: 12, fontWeight: 700, color: AMBER, lineHeight: 1.2 }}>{!onBuy ? `Shop · ${p.price.toLocaleString("en-US")}` : credits < p.price ? `${(p.price - credits).toLocaleString("en-US")} to go` : askBuy === p.id ? `Tap to buy · ${p.price.toLocaleString("en-US")}` : p.price.toLocaleString("en-US")}</span>}</span>
              </div>); })}
          </div>
        )}
        {up && job && !begun && (
          <div style={{ ...PANEL, padding: "10px 14px", width: "100%", maxWidth: side ? 340 : 440, display: "flex", alignItems: "center", gap: 12, pointerEvents: "auto", boxSizing: "border-box" }}>
            <span style={{ flex: 1, textAlign: "left", lineHeight: 1.25 }}><span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{pipeOn(id, job.on[at]).name}</span><span style={{ fontSize: 12.5, color: DIM }}>{pipeOn(id, job.on[at]).say}</span></span>
            <button data-begin="" style={{ ...BTN, fontSize: 15 }} onClick={() => liftRef.current?.begin(at)}>Take it off</button>
          </div>
        )}
        {!up && st && (
          <div style={{ ...PANEL, padding: 12, width: "100%", maxWidth: side ? 380 : 440, display: "flex", flexDirection: "column", gap: 10, pointerEvents: "auto", boxSizing: "border-box" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "2px 8px" }}>
              <span style={{ fontSize: 17, fontWeight: 700, whiteSpace: "nowrap" }}>{dirty ? "Exhaust not finished" : isStockSystem(system) ? "Stock exhaust" : "Your exhaust"}</span>
              <span style={{ fontSize: 13, color: DIM }}>{Math.round(now.topKmh)} km/h · 0-100 in {now.t100.toFixed(1)} s{!isStockSystem(system) ? ` (was ${Math.round(was.topKmh)}, ${was.t100.toFixed(1)} s)` : ""}</span>
            </div>
            {running && <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span style={{ flex: 1, height: 12, borderRadius: 6, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><span ref={revRef} style={{ display: "block", height: "100%", width: "10%", background: AMBER }} /></span><span ref={numRef} style={{ fontSize: 13, minWidth: 74, textAlign: "right", fontVariantNumeric: "tabular-nums" }} /></div>}
            {running && !isStockSystem(job?.on ?? system) && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {[[true, "Stock sound"], [false, dirty ? "As it is now" : "Yours"]].map(([k, w]) => <button key={w} aria-pressed={hearStock === k} onClick={() => { setHearStock(k); start(k); }} style={{ ...GHOST, minHeight: 44, fontSize: 14, borderColor: hearStock === k ? AMBER : "rgba(255,255,255,0.2)", color: hearStock === k ? AMBER : TEXT }}>{w}</button>)}
              </div>
            )}
            {running ? <button data-rev="" {...pedal} style={{ ...BTN, minHeight: 64, fontSize: 19, touchAction: "none" }}><Gauge size={22} /> Hold to rev</button> : <button data-start="" style={BTN} onClick={() => start()}><Gauge size={18} /> Start the engine</button>}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button data-up="" style={{ ...GHOST, padding: "0 8px", fontSize: 15 }} onClick={() => lift(true)}><ArrowUp size={18} /> {dirty ? "Back under it" : "Lift the car"}</button>
              <button data-drive="" style={{ ...GHOST, padding: "0 8px", fontSize: 15, opacity: dirty ? 0.45 : 1 }} disabled={!!dirty} onClick={() => { stopEngine(); onDrive?.(system); }}><Play size={18} /> Drive it</button>
            </div>
            {dirty && <div style={{ fontSize: 12.5, color: DIM, textAlign: "center" }}>Finish the job to drive it. Leaving now puts your old exhaust back.</div>}
          </div>
        )}
      </div>
    </div>
  );
}
