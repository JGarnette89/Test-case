/* =====================================================================
   TWO PHONES IN A REAL BROWSER ON THE SHARED HIGHWAY (together.html, server/node.mjs; the two-phone proof), on GitHub's computers (.github/workflows/together.yml), as tools/browser-play.mjs plays the live game there.
   One phone upright and one sideways join by their first screens, drive the same road, and are asked for the same car at the same moment. There is no graphics chip, so a frame takes most of a second: the whole world's time runs
   PACE of the wall's (the server's clock, both pages' clocks), and what is seen is what a phone drawing in time would show. The speed of drawing itself is for real phones to say.
     node tools/together-play.mjs [--dist dist] [--out shots] [--print]   `--print` puts each picture in the log too, as text
   ===================================================================== */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { serve } from "../server/node.mjs";
import { roadOf, ROAD } from "../src/together/room.js";
import { apart } from "./lib/together-drive.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const OUT = arg("--out", "shots"), DIST = arg("--dist", "dist"), PACE = Number(arg("--pace", 0.05));
mkdirSync(OUT, { recursive: true });
let stopped = 0;
const report = [], bad = [], check = (ok, what) => { report.push(`${ok ? "ok  " : "FAIL"} ${what}`); console.log(report.at(-1)); if (!ok) bad.push(what); };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), game = (s) => wait((s * 1000) / PACE);

const srv = await serve({ port: 0, folder: DIST, pace: PACE });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const slow = (pace) => { const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); performance.now = () => now() * pace; window.requestAnimationFrame = (cb) => setTimeout(() => raf(() => cb(now() * pace)), 120); };   // a breath between frames, or two pages drawing without one leave the browser no time to answer
async function phone(name, size) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "en-CA", timezoneId: "America/Toronto" }), page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) => check(false, `${name}: script error: ${String(e.stack ?? e).slice(0, 400)}`));
  page.on("console", (m) => { if (m.type() === "error") check(false, `${name}: the page logged ${m.text().slice(0, 300)}`); });
  await page.addInitScript(slow, PACE);
  await page.goto(`http://127.0.0.1:${srv.port}/?test`);
  return { name, page, shot: async (label) => { let b = null, why = null; for (let n = 0; n < 6 && !b; n++) { b = await page.screenshot({ timeout: 60000, type: "jpeg", quality: 72 }).catch((e) => { why = e; return null; }); if (!b) await wait(1500); } if (!b) throw why; writeFileSync(`${OUT}/${name}-${label}.jpg`, b); if (process.argv.includes("--print")) console.log(`PICTURE ${name}-${label}.jpg ${b.toString("base64")}`); } };
}
const joinAs = async (p, name, car) => {
  await p.page.getByPlaceholder("Your name").fill(name); await p.page.locator("select").selectOption({ index: car }); await p.page.getByRole("button", { name: "DRIVE" }).click();
  await p.page.waitForFunction(() => window.__together?.last(), null, { polling: 200 });
};
const drawn = (p) => p.page.evaluate(() => { const es = window.__together.last(), l = window.__together.link; return { t: es.world.t, me: { k: es.me.k, route: es.me.route, s: es.me.s, off: es.me.off, psi: es.me.psi, v: es.me.v }, end: es.end?.why ?? null, rtt: l.rtt, solid: l.solid, at: l.at, dist: es.dist, actors: es.world.actors.filter((a) => !a.player).map(({ id, k, route, s, off, psi, v, a, lc, human, solid, slide, crash, kind, weave, weavePhase }) => ({ id, k, route, s, off, psi, v, a, lc, human, solid, slide, crash, kind, weave, weavePhase })) }; });
const course = roadOf(ROAD).world.course;

/* Back on the road first, for a bot that has driven into something of its own accord. */
const driving = async (p) => { if (!(await drawn(p)).end) return; await game(1); await p.page.keyboard.press("Enter"); await p.page.waitForFunction(() => { const es = window.__together.last(); return es && es.end == null; }, null, { polling: 200 }); };

try {
  const A = await phone("upright", { width: 360, height: 740 });
  await A.page.getByText(/Nobody is driving/).waitFor(); await A.shot("1-first");
  await joinAs(A, "Sam", 3); await A.page.keyboard.down("ArrowUp"); await game(2.5); await A.shot("2-alone");
  const B = await phone("sideways", { width: 740, height: 360 });
  await B.page.getByText(/Driving now: Sam/).waitFor(); check(true, "the second phone's first screen says Sam is driving"); await B.shot("1-first");
  await joinAs(B, "Alex", 9); await B.page.keyboard.down("ArrowUp"); await game(1.2); await B.shot("2-joined");
  await A.page.keyboard.up("ArrowUp"); await B.page.keyboard.up("ArrowUp"); await game(1);
  const all = [];
  for (let i = 0; i < 6; i++) { const [a, b] = await Promise.all([drawn(A), drawn(B)]); const wa = { t: a.t, course, actors: a.actors }, wb = { t: b.t, course, actors: b.actors }; for (const x of a.actors) if (!x.human) { const d = apart(wa, wb, x.id); if (d) all.push(d.d); } await game(0.5); }
  all.sort((x, y) => x - y);
  check(all.length > 50 && all[Math.floor(all.length * 0.95)] < 1, `the same car is in the same place on both phones: 95 in 100 within ${all[Math.floor(all.length * 0.95)]?.toFixed(2)} m (${all.length} looks)`);
  await driving(A); await driving(B); await game(0.8);
  const a1 = await drawn(A), b1 = await drawn(B);
  check(a1.actors.some((x) => x.human) && b1.actors.some((x) => x.human), "each phone has the other person's car");
  console.log("delays", a1.rtt, b1.rtt, "driven", a1.dist, b1.dist, "ends", a1.end, b1.end);
  await A.shot("3-together"); await B.shot("3-together");
  await driving(B); await B.page.getByRole("button", { name: "Flash your headlights" }).tap(); await B.page.keyboard.press("h"); await game(0.25); await A.shot("4-flashed"); await game(0.12); await A.shot("5-flashed");
  await driving(A); await A.page.getByRole("button", { name: "Flash your headlights" }).tap(); await game(0.2); await B.shot("4-flashed");
  await B.page.getByRole("button", { name: /CARS: SOLID/ }).tap();
  await A.page.getByRole("button", { name: /CARS: GHOSTS/ }).waitFor(); check((await drawn(A)).solid === false, "one phone turns solid cars off and the other follows"); await A.shot("6-ghosts");
  /* Alex crashes: off flat out until something is in the way */
  if (!(await drawn(B)).end) { await B.page.keyboard.down("ArrowUp"); for (let i = 0; i < 40 && !(await drawn(B)).end; i++) await game(1); await B.page.keyboard.up("ArrowUp"); }
  const crash = (await drawn(B)).end; console.log("the second phone's drive ended:", crash);
  if (crash === "contact") {
    await game(1.2); await B.shot("5-crashed"); await A.shot("7-friend-crashed");
    const a2 = await drawn(A), h = a2.actors.find((x) => x.human); check(!!h?.slide, "the first phone sees the second one's wreck");
    await B.page.keyboard.press("Enter"); await B.page.waitForFunction(() => { const es = window.__together.last(); return es && es.end == null; }, null, { polling: 200 }); await game(1); await B.shot("6-again");
    check((await drawn(B)).end == null, "AGAIN puts them back on the road");
  }
  await B.page.close(); await game(9); const a3 = await drawn(A);
  check(a3.end != null || !a3.actors.some((x) => x.human), "a phone that leaves is gone from the other's road");
  await A.shot("8-alone-again");
} catch (e) { check(false, `stopped: ${String(e.stack ?? e).split("\n").slice(0, 4).join(" ")}`); for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ timeout: 60000, type: "jpeg", quality: 72 }).then((b) => console.log(`PICTURE stopped-${++stopped}.jpg ${b.toString("base64")}`), () => {}); }
writeFileSync(`${OUT}/report.txt`, report.join("\n"));
await browser.close(); await srv.stop();
console.log(bad.length ? `${bad.length} FAILED` : "ALL PASSED"); process.exit(bad.length ? 1 : 0);
