/* Runs slice 31's chain lines alone (verify-endless section 19): the same functions the check calls. `--quick` is three seeds and 90 s. */
import { chainChecks, stalkChecks } from "./slice31-check.mjs";
let failed = 0;
const store = new Map();
globalThis.window = { location: { hash: "", href: "http://localhost/", search: "" }, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame() {}, cancelAnimationFrame() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 780,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } };
globalThis.localStorage = globalThis.window.localStorage;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
if (process.argv.includes("--stalk")) stalkChecks(check, [1, 2, 3]);   // 19.11 alone (the review's lines)
else await chainChecks(check, { quick: process.argv.includes("--quick") });
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
