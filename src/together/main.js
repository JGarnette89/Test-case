/* =====================================================================
   THE SHARED HIGHWAY'S PAGE (together.html; the two-phone proof, Jay, 26 December 2026: "Build the proof"): a name, a car, and the road everybody is on. The drive is the game's own (game/HighwayRun.js, the smooth 3D look); what is
   shared is client.js, and what it adds to the screen is overlay.js. Apart from the live game: nothing in play.html leads here.
   The server is wherever the page came from (server/node.mjs, server/worker.js), on /road.
   ===================================================================== */
import { runHighwayDrive } from "../game/HighwayRun.js";
import { createStage } from "../game/three/stage.js";
import { withLowCam } from "../game/endless.js";
import { CARS, CAR_IDS, DEFAULT_CAR } from "../game/cars.js";
import { audioContext, playHorn, isMuted } from "../game/audio.js";
import { voiceOf } from "../game/sound.js";
import { readJSON, writeJSON } from "../storage.js";
import { keepAwake } from "../wake.js";
import { newLink, hello, receive, say, newRun, togetherTick, serverNow } from "./client.js";
import { drawTogether, flashRect, solidRect } from "./overlay.js";
import * as THREE from "three";

const NAME_KEY = "yourturn.together.name", CAR_KEY = "yourturn.together.car";
const clock = () => performance.now() / 1000;
const root = document.getElementById("root");
const el = (tag, style = {}, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); Object.assign(e.style, style); e.append(...kids); return e; };
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", INK = "#e6e8ec", AMBER = "#F2B84B", PANEL = "#23262c";
const BIG = { minHeight: "52px", width: "100%", border: "0", borderRadius: "12px", background: AMBER, color: "#1a1c20", font: `700 18px ${FONT}` }, FIELD = { minHeight: "48px", width: "100%", border: "1px solid #4a4f59", borderRadius: "10px", background: "#14161a", color: INK, font: `500 17px ${FONT}`, padding: "0 12px" };

const pageKey = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");   // this visit's own, so a phone that comes back is still itself; never kept
let link = null, sock = null, wanted = false, tries = 0, stop = null, screen = null;

const show = (...kids) => { screen?.remove(); screen = el("div", { position: "fixed", inset: "0", overflow: "auto", background: "#1a1c20", color: INK, font: `500 16px ${FONT}`, display: "grid", placeItems: "center", padding: "max(16px, env(safe-area-inset-top)) 16px 16px" }, {}, [el("div", { width: "min(100%, 380px)", display: "grid", gap: "14px" }, {}, kids)]); root.append(screen); };
const head = (text) => el("h1", { font: `800 28px ${FONT}`, margin: "0" }, { textContent: text });
const note = (text) => el("p", { margin: "0", lineHeight: "1.45", color: "rgba(230,232,236,0.8)" }, { textContent: text });

/* ------------------------------------------------------------------ the first screen */

async function first(why = null) {
  wanted = false;
  const name = await readJSON(NAME_KEY, "").catch(() => ""), had = await readJSON(CAR_KEY, DEFAULT_CAR).catch(() => DEFAULT_CAR);
  const who = el("input", FIELD, { value: name || "", maxLength: 12, placeholder: "Your name", autocomplete: "nickname" }), car = el("select", FIELD, {}, CAR_IDS.map((id) => el("option", {}, { value: id, textContent: CARS[id].name, selected: id === had })));
  const now = note("Looking for the road..."), go = el("button", BIG, { textContent: "DRIVE" });
  go.onclick = () => { const n = who.value.trim() || "Driver"; writeJSON(NAME_KEY, n).catch(() => {}); writeJSON(CAR_KEY, car.value).catch(() => {}); audioContext(true); start(n, car.value); };
  who.onkeydown = (e) => { if (e.key === "Enter") go.click(); };
  show(head("Shared highway"), note("One road, one lot of traffic. Everybody here sees the same cars, and the other names are real people."), ...(why ? [el("p", { margin: "0", color: "#ff9a8f" }, { textContent: why })] : []), el("div", { display: "grid", gap: "14px", gridTemplateColumns: innerWidth > innerHeight ? "1fr 1fr" : "1fr" }, {}, [el("label", { display: "grid", gap: "6px" }, {}, ["Name", who]), el("label", { display: "grid", gap: "6px" }, {}, ["Car", car])]), go, now);
  try { const s = await (await fetch(new URL("status", document.baseURI))).json(); now.textContent = s.people.length ? `Driving now: ${s.people.join(", ")}` : "Nobody is driving right now."; } catch { now.textContent = "The road isn't answering. Try again in a moment."; }
}

/* ------------------------------------------------------------------ the line */

function start(name, car) {
  wanted = true; tries = 0;
  link = newLink({ name, car, key: pageKey, send: (d) => { if (sock?.readyState === 1) sock.send(d); } });
  show(head("Joining"), note("Building the road on your phone."));
  open();
}
function open() {
  const url = new URL("road", document.baseURI); url.protocol = url.protocol.replace("http", "ws"); url.search = ""; url.hash = "";
  const s = new WebSocket(url); s.binaryType = "arraybuffer"; sock = s;
  s.onopen = () => { tries = 0; hello(link); };
  s.onmessage = (e) => { if (s !== sock) return; receive(link, e.data, clock()); if (link.full) { s.close(); first("The road is full. Eight people can drive at once."); return; } if (link.place && link.es0 && !stop) drive(); };
  s.onclose = () => { if (s !== sock || !wanted || link.full) return; if (!stop && ++tries > 6) { first("The road isn't answering."); return; } setTimeout(() => { if (wanted && s === sock) open(); }, Math.min(4000, 300 * 2 ** Math.min(4, tries++))); };
}
const again = () => { link.place = null; say(link, { again: true }); };
function leaveRoad(why) { wanted = false; sock?.close(); stop?.(); stop = null; keepAwake(false).catch(() => {}); first(why); }

/* ------------------------------------------------------------------ the drive */

function drive() {
  const full = { position: "fixed", inset: "0", width: "100%", height: "100%", display: "block" };
  const gl = el("canvas", { ...full, pointerEvents: "none" }), canvas = el("canvas", { ...full, touchAction: "none" }), button = { position: "fixed", borderRadius: "12px", border: "2px solid rgba(255,255,255,0.5)", background: "rgba(20,22,26,0.72)", color: "#ffffff", font: `700 13px ${FONT}`, touchAction: "manipulation", padding: "0" };
  const flash = el("button", button, { textContent: "LIGHTS", ariaLabel: "Flash your headlights" }), solid = el("button", button);
  const box = el("div", { position: "fixed", inset: "0", background: "#1a1c20" }, {}, [gl, canvas, flash, solid]);
  screen?.remove(); screen = null; root.append(box);
  flash.onpointerdown = (e) => { e.preventDefault(); say(link, { flash: true }); flash.style.background = AMBER; setTimeout(() => { flash.style.background = button.background; }, 250); };
  solid.onclick = () => { link.solid = !link.solid; say(link, { solid: link.solid }); };
  let last = null, stage = null, shownFor = "", honks = new Map(), v3 = new THREE.Vector3();
  const setAt = (b, r) => Object.assign(b.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  const project = (size) => (x, y, z) => { const c = stage?.lowCamera; if (!c) return null; v3.set(x, z, y).applyMatrix4(c.matrixWorldInverse); const ahead = v3.z < -0.5; v3.applyMatrix4(c.projectionMatrix); return { x: ((v3.x + 1) / 2) * size.w, y: ((1 - v3.y) / 2) * size.h, ahead }; };
  const dress = (a) => { const id = typeof a.id === "string" && a.id.startsWith("person-") ? Number(a.id.slice(7)) : null, p = id && link.people.get(id); if (!p) return a; const c = CARS[p.car]; return { ...a, human: true, colour: c.colour, shape: c.lead, tier: c.tier, carId: c.id, name: undefined, crashed: false, ...(p.slide ? { wrecked: true } : {}), solidNow: link.solid }; };
  const hear = () => { for (const p of link.people.values()) { if (p.id === link.you) continue; const was = honks.get(p.id); honks.set(p.id, p.honkAt ?? null); if (was !== undefined && p.honkAt != null && p.honkAt !== was && !isMuted()) { const c = audioContext(false), v = voiceOf(CARS[p.car]); if (c?.state === "running" && v) playHorn(c, c.destination, v.horn); } } };
  const draw = (ctx, f) => {
    hear();
    const key = `${f.size.w}x${f.size.h}|${f.watching}|${f.paused}|${link.solid}`;
    if (key !== shownFor) { shownFor = key; setAt(flash, flashRect(f.size)); setAt(solid, solidRect(f.size)); solid.textContent = link.solid ? "CARS: SOLID" : "CARS: GHOSTS"; flash.style.display = f.watching || f.paused ? "none" : ""; solid.style.display = f.paused ? "none" : ""; }
    drawTogether(ctx, link, { ...f, t: serverNow(link, clock()) ?? f.t, project: project(f.size) });
  };
  keepAwake(true).catch(() => {});
  const run = withLowCam(newRun(link, clock()));
  const end = (v) => {
    stop = null; box.remove();
    if (v.why === "quit" && !v.again) { say(link, { out: true, life: link.life }); leaveRoad(); return; }
    if (v.again) { show(head("Back to the road"), note("Finding a place near the others.")); again(); return; }
    const go = el("button", BIG, { textContent: "DRIVE AGAIN" }), out = el("button", { ...BIG, background: PANEL, color: INK }, { textContent: "LEAVE" });
    go.onclick = () => { show(head("Back to the road"), note("Finding a place near the others.")); again(); };
    out.onclick = () => leaveRoad();
    show(head(v.why === "contact" ? "Crashed" : "Off the road"), note(`${(v.m / 1000).toFixed(1)} km, ${Math.round(v.score).toLocaleString("en-CA")} points.`), go, out);
  };
  const off = runHighwayDrive({ canvas, gl, hs0: run, low: true, onEnd: end, makeStage: (g, o) => (stage = createStage(g, o)), together: { tick: (es, inp) => (last = togetherTick(link, es, inp, clock())), dress, draw } });
  stop = () => { off?.(); box.remove(); };
  if (new URLSearchParams(location.search).has("test")) window.__together = { link, last: () => last };   // for the browser check
}
import("../game/three/carmodels.js").then((m) => m.pickCarModels(true)).catch(() => {});
first();
