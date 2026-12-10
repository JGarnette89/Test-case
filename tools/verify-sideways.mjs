/* =====================================================================
   RELEASE STOPS THE SLIDE (slice 33; src/game/sideways.js, tools/lib/slice33-check.mjs). In Endless the finger sets the car's sideways speed; letting go carries it on to a lane and holds it there; held toward the edge, a soft wall keeps it on
   the road, intersection boxes included. Was section 20 of verify-endless until amendment 2 (10 December), which moved it here because verify-endless no longer finished under the runner's cap with it in.
   Every expectation is stated in tools/lib/slice33-check.mjs and never read from the module; every negative line has its case-arose line directly above it.
   Usage: node tools/verify-sideways.mjs [--quick]   (--quick is four cars and fewer seeds, for iterating and for the sabotage runs: its counts differ from the full run's on purpose)
   ===================================================================== */
import { sidewaysChecks } from "./lib/slice33-check.mjs";

let failed = 0;
const store = new Map();
globalThis.window = { location: { hash: "", href: "http://localhost/", search: "" }, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame() {}, cancelAnimationFrame() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 780,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
globalThis.localStorage = globalThis.window.localStorage;
const check = (ok, msg) => { console.log(`${ok ? " ok " : "FAIL"} ${msg}`); if (!ok) failed++; };

console.log("RELEASE STOPS THE SLIDE (Endless): the finger sets the car's sideways speed, letting go carries on to a lane and never turns back, Jay's two-lane move at speed stays on the road, holding the finger cannot leave it (boxes included), the old law does, the reference car and the highway round untouched");
await sidewaysChecks(check, { quick: process.argv.includes("--quick") });
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
