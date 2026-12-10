/* SLICE 35, RENDERS AND FRAME TIMES, IN A REAL BROWSER (software GL, on the desk): builds tools/measure/slice35-entry, serves it, opens it at 412 x 915 at 2x in Chrome, runs the game's own Endless loop, and
   (1) saves tools/scratch/s35-*.png: night low cam with traffic braking and signalling; night top-down 3D; dusk low cam; a honk with a "!" and then an arrow;
   (2) reads the loop's own frame counter (median and p90 of its last 90 frames, drawn on the canvas) at 60 cars, night, low cam, with the beams and without them, alternating, so a slow moment lands on both.
   Usage: node tools/measure/slice35-render.mjs [--shots] [--times]. The numbers are a desk's software renderer, NOT the phone's. */
import http from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { build } from "vite";
import { launch } from "../lib/cdp.mjs";

const ROOT = resolve(new URL("../..", import.meta.url).pathname), entry = join(ROOT, "tools/measure/slice35-entry"), dist = join(ROOT, "tools/scratch/s35-dist"), out = join(ROOT, "tools/scratch");
mkdirSync(out, { recursive: true });
await build({ root: entry, base: "./", logLevel: "warn", configFile: false, esbuild: { jsx: "automatic" }, define: { __BUILD__: JSON.stringify("s35") }, build: { outDir: dist, emptyOutDir: true } });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = http.createServer((q, r) => { let p = q.url.split("?")[0]; if (p.endsWith("/")) p += "index.html"; const f = join(dist, p); if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", types[extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f)); });
await new Promise((res) => server.listen(0, "127.0.0.1", res));
const args = process.argv.slice(2), wantShots = args.includes("--shots") || !args.includes("--times"), wantTimes = args.includes("--times") || !args.includes("--shots");
const chrome = await launch({ extra: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--disable-gpu-vsync"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hook = `(() => { const R = (window.__m = { counter: [] }); const ft = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { if (typeof s === "string" && s.includes(" ms median")) R.counter.push(s); return ft.call(this, s, ...a); }; })();`;
try {
  const { send, evaluate } = chrome;
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: hook });
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html` });
  for (let i = 0; i < 100 && !(await evaluate(`!!window.__s35`)); i++) await wait(100);
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(out, name), Buffer.from(s.data, "base64")); console.log("saved", name); };
  const look = () => evaluate(`JSON.stringify(window.__s35.look())`).then(JSON.parse);
  const seedOf = (time) => evaluate(`(() => { for (let s = 1; s < 200; s++) if (window.__s35.timeOf(s) === ${JSON.stringify(time)}) return s; return null; })()`);
  const until = async (pred, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = await look(); if (l && pred(l)) return l; await wait(60); } return null; };
  if (wantShots) {
    const night = await seedOf("night"), dusk = await seedOf("dusk");
    console.log("seeds: night", night, "dusk", dusk);
    for (const [name, o] of [["s35-night-low.png", { seed: night, wave: 3, low: true }], ["s35-night-topdown.png", { seed: night, wave: 3, low: false }], ["s35-dusk-low.png", { seed: dusk, wave: 3, low: true }]]) {
      await evaluate(`window.__s35.start(${JSON.stringify(o)})`); await wait(2500); await evaluate(`window.__s35.key("e")`);
      const l = await until((x) => x.brake >= 2 && x.blink >= 2, 25000);
      console.log(name, "state", JSON.stringify(l)); await shot(name);
    }
    /* a honk: the "!" then the arrow */
    for (const seed of [night, night + 1, night + 2].filter((s) => s)) {
      await evaluate(`window.__s35.start(${JSON.stringify({ seed, wave: 1, low: true })})`); await wait(3000);
      let got = null;
      for (let k = 0; k < 3 && !got; k++) { await evaluate(`window.__s35.key("h")`); got = await until((x) => x.notice > 0, 3000); }
      if (!got) { console.log("seed", seed, "no notice"); continue; }
      await shot("s35-honk-1-notice.png");
      const o = await until((x) => x.over > 0, 8000);
      if (o) { await shot("s35-honk-2-arrow.png"); console.log("honk run seed", seed, JSON.stringify(o)); break; }
      console.log("seed", seed, "noticed but no change in 8 s");
    }
  }
  if (wantTimes) {
    const night = await seedOf("night"), rows = [];
    for (const [label, beams] of [["with beams", true], ["without beams", false], ["with beams", true], ["without beams", false]]) {
      await evaluate(`window.__s35.start(${JSON.stringify({ seed: night, wave: 11, low: true, beams })})`);
      await wait(2000); await evaluate(`window.__m.counter.length = 0`); await wait(14000);
      const c = await evaluate(`JSON.stringify({ last: window.__m.counter.slice(-1)[0], n: window.__m.counter.length, look: window.__s35.look() })`).then(JSON.parse);
      rows.push({ label, ...c }); console.log(label.padEnd(14), c.last, "| actors", c.look?.n);
    }
    writeFileSync(join(out, "s35-frame-times.json"), JSON.stringify(rows, null, 1));
  }
} finally { await chrome.close(); server.close(); }
