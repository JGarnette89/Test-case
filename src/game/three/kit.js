/* =====================================================================
   THE BUILDING KIT FOR THE PLACES (three/places.js): one material for everything that stands beside the road, whatever it is made of, so a stretch of city or farm is one draw and not twenty.

   SKINS: every skin (glass tower, brick, noise wall, barn boards, a crop's rows) is one layer of one texture array, painted in code (no image files); a surface names its layer and its place on it in metres. The layer's
   alpha is where it is LIT at night: windows, a sign's lamps. `plain` is a blank skin, the vertex colour alone.
   With no document (a check in Node) or no WebGL2 the skins are left out and everything keeps its flat colour.
   ===================================================================== */
import * as THREE from "three";
import { PAPER } from "../paper/switch.js";
import { wallsGLSL } from "../paper/palette.js";
import { RASTER } from "../nightraster/palette.js";
import { WEAR, WEAR_GLSL, LAND_GLSL, wearSheet } from "./wear.js";
import { facadeGLSL } from "./facade.js";
import { MATTE } from "./bloom.js";
import { RICH, clouded } from "./rich.js";

const PX = 256;
const stream = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const grey = (v) => { const n = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${n},${n},${n})`; };

/* Each skin: { w, h: metres one repeat covers, across and up; paint(g, lit, r): on a PX square, `lit` the same square where white is lit }. The colours are near white where the vertex colour should tell. */
const bays = (n, m, f) => { for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) f(x * (PX / n), y * (PX / m), PX / n, PX / m, x, y); };
const windows = (g, lit, r, n, m, share, box, glass) => bays(n, m, (x, y, w, h) => {
  const X = x + w * box[0], Y = y + h * box[1], W = w * box[2], H = h * box[3];
  g.fillStyle = glass(r); g.fillRect(X, Y, W, H);
  if (r() < share) { lit.fillStyle = grey(120 + r() * 135); lit.fillRect(X, Y, W, H); }
});
export const SKINS = {
  plain: { w: 8, h: 8, paint(g) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); } },
  /* a curtain wall: a sheet of glass, its floors a dark line, its mullions a thin light one */
  glass: { w: 24, h: 29, stuff: "glass", open: { n: 16, m: 8, box: [0.05, 0.08, 0.90, 0.76], deep: 0.10, kind: 2 }, paint(g, lit, r) {
    g.fillStyle = "#8fa6b8"; g.fillRect(0, 0, PX, PX);
    windows(g, lit, r, 16, 8, 0.3, [0.06, 0.1, 0.88, 0.72], (q) => { const v = 0.75 + q() * 0.35; return `rgb(${(92 * v) | 0},${(122 * v) | 0},${(146 * v) | 0})`; });
    for (let y = 0; y < 8; y++) { g.fillStyle = "#3b4651"; g.fillRect(0, y * 32 + 28, PX, 4); }
  } },
  /* a condo: slab edges and balconies in white bands, glass set back in their shade */
  condo: { w: 24, h: 24, stuff: "concrete", open: { n: 2, m: 8, box: [0.004, 0.16, 0.695, 0.82], deep: 1.35, kind: 4 }, paint(g, lit, r) {
    g.fillStyle = "#4c5b68"; g.fillRect(0, 0, PX, PX);
    windows(g, lit, r, 8, 8, 0.34, [0.08, 0.28, 0.84, 0.6], (q) => { const v = 0.7 + q() * 0.4; return `rgb(${(70 * v) | 0},${(92 * v) | 0},${(108 * v) | 0})`; });
    for (let y = 0; y < 8; y++) { g.fillStyle = "#f1efe9"; g.fillRect(0, y * 32, PX, 5); g.fillStyle = "rgba(205,216,222,0.55)"; g.fillRect(0, y * 32 + 20, 74, 12); g.fillRect(128, y * 32 + 20, 74, 12); g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, y * 32 + 5, PX, 4); }
    for (const x of [90, 218]) { g.fillStyle = "#dcd8cf"; g.fillRect(x, 0, 14, PX); }
  } },
  /* stone and punched windows, an older bank tower */
  stone: { w: 26, h: 28, stuff: "masonry", open: { n: 8, m: 8, box: [0.24, 0.2, 0.52, 0.6], deep: 0.34, kind: 1 }, paint(g, lit, r) {
    g.fillStyle = "#e6e0d4"; g.fillRect(0, 0, PX, PX);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(120,110,95,${0.05 + r() * 0.08})`; g.fillRect(r() * PX, r() * PX, 6 + r() * 14, 2); }
    windows(g, lit, r, 8, 8, 0.28, [0.24, 0.2, 0.52, 0.6], (q) => (q() < 0.5 ? "#2f3a45" : "#3d4a56"));
    bays(8, 8, (x, y, w, h) => { g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(x + w * 0.24, y + h * 0.2, w * 0.52, 3); });
  } },
  /* a dark office: strips of black glass between fins */
  office: { w: 24, h: 30, stuff: "metal", open: { n: 16, m: 8, box: [0.16, 0.18, 0.80, 0.6], deep: 0.30, kind: 3 }, paint(g, lit, r) {
    g.fillStyle = "#39414a"; g.fillRect(0, 0, PX, PX);
    windows(g, lit, r, 8, 8, 0.42, [0.05, 0.22, 0.9, 0.52], (q) => (q() < 0.6 ? "#1b232c" : "#26313c"));
    for (let x = 0; x < 16; x++) { g.fillStyle = "#6e7882"; g.fillRect(x * 16, 0, 3, PX); }
  } },
  /* an apartment slab of the suburbs: brick piers, a balcony a flat */
  slab: { w: 24, h: 23, stuff: "brick", open: { n: 8, m: 8, box: [0.12, 0.24, 0.6, 0.5], deep: 0.26, kind: 5 }, paint(g, lit, r) {
    g.fillStyle = "#cdb9a0"; g.fillRect(0, 0, PX, PX);
    for (let y = 0; y < PX; y += 4) { g.fillStyle = `rgba(90,60,40,${y % 8 ? 0.1 : 0.05})`; g.fillRect(0, y, PX, 1); }
    windows(g, lit, r, 8, 8, 0.4, [0.12, 0.24, 0.6, 0.5], (q) => (q() < 0.5 ? "#36424d" : "#4a5863"));
    bays(4, 8, (x, y, w) => { g.fillStyle = "#e9e5dc"; g.fillRect(x + w * 0.52, y + 18, w * 0.44, 11); g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(x + w * 0.52, y + 29, w * 0.44, 3); });
  } },
  brick: { w: 18, h: 14, stuff: "brick", open: { n: 6, m: 4, box: [0.26, 0.22, 0.48, 0.56], deep: 0.26, kind: 1 }, paint(g, lit, r) {
    g.fillStyle = "#b98b74"; g.fillRect(0, 0, PX, PX);
    for (let y = 0; y < PX; y += 5) { g.fillStyle = `rgba(70,35,25,${0.1 + r() * 0.14})`; g.fillRect(0, y, PX, 1); }
    windows(g, lit, r, 6, 4, 0.4, [0.26, 0.22, 0.48, 0.56], (q) => (q() < 0.5 ? "#2c3640" : "#414e59"));
    bays(6, 4, (x, y, w, h) => { g.fillStyle = "#ded6c8"; g.fillRect(x + w * 0.22, y + h * 0.78, w * 0.56, 4); });
  } },
  /* ribbed steel, a warehouse or a barn's roof */
  steel: { w: 8, h: 8, stuff: "metal", paint(g) { g.fillStyle = "#f2f2f0"; g.fillRect(0, 0, PX, PX); for (let x = 0; x < PX; x += 16) { g.fillStyle = "rgba(0,0,0,0.16)"; g.fillRect(x, 0, 4, PX); g.fillStyle = "rgba(255,255,255,0.6)"; g.fillRect(x + 4, 0, 2, PX); } } },
  /* Ontario's noise wall: precast panels between posts, each cast to look like planks; 5 m to a panel and 5 m high */
  noise: { w: 5, h: 5, stuff: "concrete", paint(g, _, r) {
    g.fillStyle = "#cfc4ae"; g.fillRect(0, 0, PX, PX);
    for (let y = 0; y < 10; y++) { g.fillStyle = `rgba(110,90,60,${0.08 + r() * 0.16})`; g.fillRect(0, y * 25.6, PX, 23); g.fillStyle = "rgba(50,40,30,0.45)"; g.fillRect(0, y * 25.6 + 23, PX, 3); }
    g.fillStyle = "#b9b3a6"; g.fillRect(0, 0, 18, PX); g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(18, 0, 4, PX);
  } },
  /* cast concrete, stained down from its top edge, a joint every 6 m */
  concrete: { w: 6, h: 3, stuff: "concrete", paint(g, _, r) {
    g.fillStyle = "#e4e1d9"; g.fillRect(0, 0, PX, PX);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(80,75,68,${r() * 0.12})`; g.fillRect(r() * PX, r() * PX, 3, 3); }
    for (let i = 0; i < 22; i++) { const x = r() * PX; g.fillStyle = `rgba(60,55,48,${0.06 + r() * 0.12})`; g.fillRect(x, 0, 3 + r() * 9, PX * (0.3 + r() * 0.7)); }
    g.fillStyle = "rgba(30,28,26,0.6)"; g.fillRect(0, 0, 3, PX);
  } },
  /* barn boards, upright */
  boards: { w: 6, h: 6, stuff: "wood", paint(g, _, r) { for (let x = 0; x < 32; x++) { g.fillStyle = grey(200 + r() * 50); g.fillRect(x * 8, 0, 8, PX); g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(x * 8, 0, 1.5, PX); } } },
  /* a crop from above, its rows running along the road; and from its side, the wall of a corn field */
  rows: { w: 6, h: 12, stuff: "crop", paint(g, _, r) { for (let y = 0; y < 8; y++) { g.fillStyle = "#8a8472"; g.fillRect(0, y * 32, PX, 32); g.fillStyle = "#fff"; g.fillRect(0, y * 32 + 6, PX, 20); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,60,40,${r() * 0.3})`; g.fillRect(r() * PX, y * 32 + 4 + r() * 22, 6, 4); } } } },
  stalks: { w: 5, h: 2.6, stuff: "crop", paint(g, _, r) {
    g.fillStyle = "#6f6a56"; g.fillRect(0, 0, PX, PX);
    for (let i = 0; i < 260; i++) { const x = r() * PX, y = r() * PX * 0.75; g.fillStyle = r() < 0.5 ? "#ffffff" : "#b9b59c"; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.1); g.fillRect(0, 0, 3, 40 + r() * 60); g.restore(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = "#fff0c0"; g.fillRect(r() * PX, r() * 26, 3, 14); }
  } },
  /* rock, for a cut: cracks and bedding */
  rock: { w: 14, h: 14, stuff: "rock", paint(g, _, r) {
    g.fillStyle = "#d8d4cd"; g.fillRect(0, 0, PX, PX);
    for (let i = 0; i < 2200; i++) { const v = 90 + r() * 150; g.fillStyle = `rgba(${v | 0},${(v * 0.95) | 0},${(v * 0.9) | 0},0.25)`; g.fillRect(r() * PX, r() * PX, 3 + r() * 9, 2 + r() * 4); }
    for (let i = 0; i < 5000; i++) { const v = 60 + r() * 170; g.fillStyle = `rgba(${v | 0},${(v * 0.96) | 0},${(v * 0.92) | 0},0.3)`; g.fillRect(r() * PX, r() * PX, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 34; i++) { let x = r() * PX, y = r() * PX; g.strokeStyle = `rgba(35,32,30,${0.14 + r() * 0.26})`; g.lineWidth = 0.6 + r() * 1.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 34; y += 10 + r() * 26; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 9; i++) { g.fillStyle = "rgba(40,36,33,0.22)"; g.fillRect(0, r() * PX, PX, 1); }
  } },
  /* a panel lit from in front, for a billboard: blocks of colour, no words */
  poster: { w: 12, h: 5, stuff: "turf", paint(g, lit, r) {
    const C = [["#c2412d", "#f3e9d2"], ["#1f5f8b", "#f7c948"], ["#0f766e", "#fef3c7"], ["#2b2d42", "#ef8354"]];
    C.forEach(([a, b], i) => { const x = (i % 2) * 128, y = (i >> 1) * 128; g.fillStyle = a; g.fillRect(x, y, 128, 128); g.fillStyle = b; g.beginPath(); g.arc(x + 88, y + 62, 34 + i * 4, 0, 7); g.fill(); g.fillRect(x + 10, y + 28 + r() * 10, 40, 12); g.fillRect(x + 10, y + 56, 28, 8); g.fillRect(x + 10, y + 72, 34, 8); });
    lit.fillStyle = "#b0b0b0"; lit.fillRect(0, 0, PX, PX);
  } },
  /* the land's own cover on a bank or a verge: painted the ground's colour, whatever the season and the look make it (kitMaterial `ground`) */
  turf: { w: 8, h: 8, stuff: "turf", paint(g) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); } },
  /* THE GROUND'S OTHER COVERS AND THIN THINGS: a gravel verge, a concrete apron, and rails and wires. The Night Raster pass draws no line round them (kitMaterial `quiet`): a verge 4 cm under the road, or a wire a tenth of a pixel
     thick, came out as black dots running over the land (Jay, 23 December: "black lines and dots moving across the landscape") */
  gravel: { w: 1, h: 1, stuff: "gravel", paint(g) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); } },
  apron: { w: 6, h: 3, stuff: "apron", paint(g, l, r) { SKINS.concrete.paint(g, l, r); } },
  thin: { w: 1, h: 1, stuff: "turf", paint(g) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); } },
  /* A TUNNEL'S STONE FRONT (tunnel.js), under lamps along its coping, from its foot (v 0) to its top: a pool of light every 5 m, going out towards the road; and the ring round its mouth, which the lamps inside light evenly */
  portal: { w: 5, h: 9.6, stuff: "concrete", paint(g, lit, r) {
    g.save(); g.scale(1, 1 / 3); for (let k = 0; k < 3; k++) { SKINS.concrete.paint(g, lit, r); g.translate(0, PX); } g.restore();
    const k = lit.createLinearGradient(0, 0, 0, PX); k.addColorStop(0, "#a8a8a8"); k.addColorStop(0.5, "#6c6c6c"); k.addColorStop(1, "#3c3c3c"); lit.fillStyle = k; lit.fillRect(0, 0, PX, PX);
    const p = lit.createRadialGradient(PX / 2, 0, 0, PX / 2, 0, PX * 0.6); p.addColorStop(0, "rgba(255,255,255,0.8)"); p.addColorStop(1, "rgba(255,255,255,0)"); lit.fillStyle = p; lit.fillRect(0, 0, PX, PX);
  } },
  ring: { w: 6, h: 3, stuff: "concrete", paint(g, lit, r) { SKINS.concrete.paint(g, lit, r); lit.fillStyle = "#a0a0a0"; lit.fillRect(0, 0, PX, PX); } },
  /* a barrier's concrete and a guardrail's steel, plain: what has happened to them is the wear's (facade.js), which reads their height from the road; and a flat roof's felt and gravel */
  barrier: { w: 6, h: 3, stuff: "barrier", paint(g) { g.fillStyle = "#e4e1d9"; g.fillRect(0, 0, PX, PX); } },
  rail: { w: 4, h: 1, stuff: "rail", paint(g) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); } },
  roof: { w: 8, h: 8, stuff: "roof", paint(g) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); } },
  /* a lamp, a beacon: all lit */
  lamp: { w: 1, h: 1, stuff: "turf", paint(g, lit) { g.fillStyle = "#fff"; g.fillRect(0, 0, PX, PX); lit.fillStyle = "#fff"; lit.fillRect(0, 0, PX, PX); } },
};
export const SKIN_IDS = Object.keys(SKINS);
const LAYER = Object.fromEntries(SKIN_IDS.map((k, i) => [k, i]));

let sheet;   // painted once a page
function skinSheet() {
  if (sheet !== undefined) return sheet;
  if (typeof document === "undefined") return (sheet = null);
  const n = SKIN_IDS.length, data = new Uint8Array(PX * PX * 4 * n);
  const mk = () => Object.assign(document.createElement("canvas"), { width: PX, height: PX }).getContext("2d", { willReadFrequently: true }), g = mk(), l = mk();
  if (typeof g?.getImageData !== "function") return (sheet = null);
  SKIN_IDS.forEach((id, k) => {
    l.fillStyle = "#000"; l.fillRect(0, 0, PX, PX);
    SKINS[id].paint(g, l, stream(31 + k * 7));
    const a = g.getImageData(0, 0, PX, PX).data, b = l.getImageData(0, 0, PX, PX).data, o = k * PX * PX * 4;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { const s = (y * PX + x) * 4, d = o + ((PX - 1 - y) * PX + x) * 4; data[d] = a[s]; data[d + 1] = a[s + 1]; data[d + 2] = a[s + 2]; data[d + 3] = b[s]; }   // its foot at v 0
  });
  const t = new THREE.DataArrayTexture(data, PX, PX, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (sheet = t);
}

/* THE ONE MATERIAL. What the time and the season change is in `userData`: `lit.value` 0 to 1, how much of the lit parts' own light shows (three/stage.js LOOKS windows); `ground.value`, the land's colour now, which `turf` takes;
   `snow.value` 0 to 1, how much snow lies on whatever faces up; `crop.value` = (how far the crops are cut down, how far they have turned) and `ripe.value` the colour they turn to. A crop's own height rides in its skin's
   layer number (LIFT, below), so a field can be cut to stubble without being built again. */
export const LIFT = 0.1;
export const THIN_FAR = 75, QUIET = RASTER.leafAlpha.toFixed(2), THIN = RASTER.spriteAlpha.toFixed(2), LAND = RASTER.landAlpha.toFixed(2);   // m past which a rail is not drawn: under a pixel thick, it only flickers
/* THE TUNNEL'S LIGHT (tunnel.js), shared by its lining and the road through it: `gate`, m from the eye to the nearer mouth (0 inside), as far as the haze reaches into a tunnel; `sky`, the daylight at a mouth now. */
export const TUN = { gate: { value: 1e6 }, sky: { value: new THREE.Color(1, 1, 1) } };
export const TUN_GLSL = "uniform vec3 uTunSky;\nuniform float uTunGate;\nvec3 tunLight(vec3 t) { float a = t.x / 10.0, q = abs(fract(a) - 0.5) * 2.0, far = smoothstep(0.12, 0.45, fwidth(a)); return vec3(1.0, 0.80, 0.54) * (0.34 + 0.62 * mix(1.0 - smoothstep(0.0, 1.0, q), 0.5, far)) + uTunSky * t.y * t.y; }";
export const tunFog = (src, inside) => src.replace("#include <fog_fragment>", `#ifdef USE_FOG\n{ float fd = (${inside}) ? min(vFogDepth, uTunGate) : vFogDepth; gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, airOf(fd)); }\n#endif`);
/* LIGHT LAID OVER THE SCENE (a beam, a lamp's pool, a glow): three's own additive blending for the colour, and the alpha left as it was, since the small-picture looks read there what the thing under it is (RASTER's marks). */
export const ADD_LIGHT = Object.freeze({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
/* A material of the ground's own, told to the raster pass as such, and lit by the lamps inside a tunnel (`tun`, tunnel.js shadeRoads; a mesh without it is outside). */
export const quiet = (m, inTunnel = 0x6b6b6e, mark = RASTER.leafAlpha) => {   // `mark`: the alpha it writes, which says what it is
    // `inTunnel`: its colour under a tunnel's lamps, the same by day and by night, wet or snowy out
  const road = { value: new THREE.Color(inTunnel) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTunSky = TUN.sky; s.uniforms.uTunGate = TUN.gate; s.uniforms.uTunRoad = road;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 tun;\nvarying vec3 vTun;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTun = tun;");
    s.fragmentShader = tunFog(s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vTun;\nuniform vec3 uTunRoad;\n${TUN_GLSL}`)
      .replace("#include <opaque_fragment>", "float tm = vTun.y - 1000.0, tin = smoothstep(-3.0, 0.0, tm);\noutgoingLight += uTunRoad * vec3(1.0, 0.80, 0.54) * 0.5 * exp(min(tm, 0.0) / 7.0);\nif (tin > 0.001) outgoingLight = mix(outgoingLight, uTunRoad * tunLight(vec3(vTun.x, exp(-max(tm, 0.0) / 16.0), 1.0)), tin);\n#include <opaque_fragment>")
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\ngl_FragColor.a = vTun.y > 999.0 ? ${RASTER.tunnelAlpha.toFixed(2)} : ${mark.toFixed(2)};`), "vTun.y > 999.0");
  };
  m.customProgramCacheKey = () => `quiet${mark}`; return m;
};
const WALL = wallsGLSL();
export function kitMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, flatShading: true }), tex = skinSheet(), lit = { value: 0 };
  const ground = { value: new THREE.Color(0.1, 0.18, 0.05) }, snow = { value: 0 }, crop = { value: new THREE.Vector2(0, 0) }, ripe = { value: new THREE.Color(0xb79a5a) };
  Object.assign(m.userData, { lit, ground, snow, crop, ripe });
  if (tex) {
    m.onBeforeCompile = (s) => {
      WEAR.tWear.value ??= wearSheet(); Object.assign(s.uniforms, WEAR, RICH, PAPER); s.uniforms.tSkins = { value: tex }; s.uniforms.uLit = lit; s.uniforms.uGround = ground; s.uniforms.uSnow = snow; s.uniforms.uCrop = crop; s.uniforms.uRipe = ripe;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 skin; attribute vec2 rub;\nuniform vec2 uCrop;\nvarying vec3 vSkin, vSpot; varying vec2 vRub;\nvarying float vUp;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSkin = vec3(skin.xy, floor(skin.z + 0.001)); vUp = normal.y; vRub = rub; vSpot = position; transformed.y -= (skin.z - vSkin.z) * ${(1 / LIFT).toFixed(1)} * uCrop.x;`)
        .replace("#include <project_vertex>", `#include <project_vertex>\nif (vSkin.z == ${LAYER.thin}.0 && distance(cameraPosition.xz, skin.xy) > ${THIN_FAR}.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPaper;\nuniform mediump sampler2DArray tSkins;\nuniform float uLit, uSnow;\nuniform vec2 uCrop;\nuniform vec3 uGround, uRipe;\nvarying vec3 vSkin;\nvarying float vUp;")
        .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${WEAR_GLSL}${LAND_GLSL}${facadeGLSL(Object.values(SKINS))}`)
        .replace("#include <map_fragment>", "vec4 skinT = texture(tSkins, vec3(vSkin.xy, floor(vSkin.z + 0.5)));\ndiffuseColor.rgb *= pow(skinT.rgb, vec3(2.2));")
        .replace("#include <color_fragment>", `#include <color_fragment>
{ wB = footLod(dFdx(vViewPosition), dFdy(vViewPosition)); float k = floor(vSkin.z + 0.5);
  bool turf = k == ${LAYER.turf}.0, crops = k == ${LAYER.rows}.0 || k == ${LAYER.stalks}.0, lamp = k == ${LAYER.lamp}.0;
  if (turf) { diffuseColor.rgb *= uGround; diffuseColor.rgb = mix(diffuseColor.rgb, landWear(vSpot.xz, diffuseColor.rgb, vViewPosition.z), uWear); }
  else if (crops) diffuseColor.rgb = mix(diffuseColor.rgb, uRipe * dot(diffuseColor.rgb, vec3(1.1, 1.6, 0.6)) * 1.35, uCrop.y);
  if (!turf && !lamp) diffuseColor.rgb = mix(diffuseColor.rgb, uGround, uSnow * smoothstep(0.35, 0.75, abs(vUp)) * (crops ? 0.86 : 0.92));
  vec3 air = vec3(0.6);
#ifdef USE_FOG
  air = fogColor;
#endif
  kCol = diffuseColor.rgb; wearWall(int(k), kCol, air, vColor, abs(vUp)); diffuseColor.rgb = kCol;
  if (uPaper > 0.5 && k >= 1.0 && k <= ${LAYER.brick}.0) {   // the paper look: a house is one loud colour, its windows cut out of it
    float id = fract(dot(vColor, vec3(91.7, 57.3, 33.1)) + k * 0.37), i = floor(id * 7.0), t = dot(pow(skinT.rgb, vec3(2.2)), vec3(0.33)); vec3 wall = i < 1.0 ? ${WALL[0]} : i < 2.0 ? ${WALL[1]} : i < 3.0 ? ${WALL[2]} : i < 4.0 ? ${WALL[3]} : i < 5.0 ? ${WALL[4]} : i < 6.0 ? ${WALL[5]} : ${WALL[6]};
    diffuseColor.rgb = t < 0.07 ? vec3(0.05, 0.13, 0.42) : wall * (t > 0.72 ? 1.25 : 0.95); } }`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + kRough, 0.2, 1.0);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nif (kHigh != 0.0) normal = bumped(normal, -vViewPosition, kHigh * uWear);\nif (int(vSkin.z + 0.5) == ${LAYER.turf} && uWear > 0.0) normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.55));\nif (uRich > 0.5 && (int(vSkin.z + 0.5) == ${LAYER.turf} || int(vSkin.z + 0.5) == ${LAYER.gravel} || int(vSkin.z + 0.5) == ${LAYER.rows})) normal = leaned(normal, gLean, 1.0);`)
        .replace("#include <dithering_fragment>", `#include <dithering_fragment>
{ float k = floor(vSkin.z + 0.5);
  gl_FragColor.a = dot(totalEmissiveRadiance - kAdd, vec3(1.0)) > 0.3 ? 1.0 : ${MATTE.toFixed(5)};   // a lit window or a lamp glows, a sunlit wall does not (bloom.js)
  if (k == ${LAYER.thin}.0) gl_FragColor.a = ${THIN};
  else if (k == ${LAYER.turf}.0) gl_FragColor.a = ${LAND};
  else if (k == ${LAYER.gravel}.0 || k == ${LAYER.apron}.0 || k == ${LAYER.ring}.0 || k == ${LAYER.rows}.0) gl_FragColor.a = ${QUIET};
  if (uPaper > 0.5 && k == ${LAYER.lamp}.0) gl_FragColor = vec4(min(vColor * 1.25 + 0.04, vec3(1.0)), 1.0); }   // a paper lamp is as bright by day`)
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(1.0, 0.72, 0.40) * vColor * (uLit * skinT.a * skinT.a * 1.5) * (floor(vSkin.z + 0.5) == %P%.0 ? pow(skinT.rgb, vec3(2.2)) * vec3(0.9, 1.2, 2.1) : vec3(1.0)) * (1.0 - kOpen) + kAdd + kGlow;".replace("%P%", LAYER.poster));
      s.fragmentShader = clouded(s.fragmentShader, "vSpot.xz");
    };
    m.customProgramCacheKey = () => "kit-skins";
  }
  return m;
}

const C0 = new THREE.Color(), COL = new Map();
const lin = (hex) => { let c = COL.get(hex); if (!c) { C0.set(hex); COL.set(hex, c = [C0.r, C0.g, C0.b]); } return c; };
export const mixHex = (a, b, f) => { const A = new THREE.Color(a), B = new THREE.Color(b); return A.lerp(B, f).getHex(); };

const FAR = 99;
/* A mesh being poured: triangles with a colour, a skin and a flat normal each. Points are the sim's { x, y } and a height z. */
export class Pour {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.skin = []; this.rub = []; }   // `rub`: m from its foot and from its top (facade.js), FAR where it has none
  get count() { return this.pos.length / 9; }
  /* A quad a b c d (each [x, z up, y] in three's frame), its skin's corner coordinates ua, uv.. in repeats: a (u0, v0), b (u1, v0), c (u1, v1), d (u0, v1). */
  quad(a, b, c, d, hex, layer = 0, u0 = 0, v0 = 0, u1 = 1, v1 = 1, top = null, up = 0, up0 = 0, rub = null) {   // `up`, `up0`: how far its c and d, and its a and b, stand up on a crop, m
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = lin(hex), t = top == null ? k : lin(top), P = this.pos, N = this.nor, C = this.col, S = this.skin;
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let i = 0; i < 6; i++) N.push(nx, ny, nz);
    C.push(...k, ...k, ...t, ...k, ...t, ...t);
    if (rub) { const [f0, t0, f1, t1] = rub; this.rub.push(f0, t0, f0, t0, f1, t1, f0, t0, f1, t1, f1, t1); } else for (let i = 0; i < 6; i++) this.rub.push(FAR, FAR);   // [its foot's, its top's] at a and b, then at c and d
    const l0 = layer + up0 * LIFT, l1 = layer + up * LIFT;
    S.push(u0, v0, l0, u1, v0, l0, u1, v1, l1, u0, v0, l0, u1, v1, l1, u0, v1, l1);
  }
  tri(a, b, c, hex, layer = 0, uv = [0, 0, 1, 0, 0.5, 1], foot = null) {   // `foot`: m each corner stands over the ground
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = lin(hex); this.pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { this.nor.push(nx, ny, nz); this.col.push(...k); }
    for (let i = 0; i < 3; i++) this.rub.push(foot ? foot[i] : FAR, FAR);
    this.skin.push(uv[0], uv[1], layer, uv[2], uv[3], layer, uv[4], uv[5], layer);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n8 = new Int8Array(this.nor.length), c16 = new Uint16Array(this.col.length);
    for (let i = 0; i < n8.length; i++) n8[i] = Math.round(this.nor[i] * 127);
    for (let i = 0; i < c16.length; i++) c16[i] = Math.min(65535, Math.round(this.col[i] * 65535));
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(n8, 3, true));
    g.setAttribute("color", new THREE.BufferAttribute(c16, 3, true)); g.setAttribute("skin", new THREE.Float32BufferAttribute(this.skin, 3)); g.setAttribute("rub", new THREE.Float32BufferAttribute(this.rub, 2));
    return g;
  }
}
/* A standing frame: its origin (x, y, z up), `h` the way its x runs (radians, the sim's), its z to the right of that. */
export const frame = (x, y, z, h) => ({ x, y, z, c: Math.cos(h), s: Math.sin(h) });
const at = (f, x, y, z) => [f.x + f.c * x - f.s * z, f.z + y, f.y + f.s * x + f.c * z];
/* A box standing on y0: centred on (x, z), sx along, sy tall, sz deep. `skin` a skin's name for its walls (its own metres, `shift` moves it about), `roof` the top's colour (null: none). */
export function box(P, f, x, y0, z, sx, sy, sz, hex, { skin = "plain", roof = hex, shift = 0, sides = 15, sunk = 0, up = 0, over = 0, roofSkin = "plain" } = {}) {   // `sunk`: m of it under the ground; `up`: m its foot is over it; `over`: m to whatever stands over its top
  const S = SKINS[skin], L = LAYER[skin], a = sx / 2, b = sz / 2, y1 = y0 + sy, U = (d) => d / S.w, v0 = shift, v1 = shift + sy / S.h;
  const p = [at(f, x - a, y0, z - b), at(f, x + a, y0, z - b), at(f, x + a, y0, z + b), at(f, x - a, y0, z + b)], q = p.map(([X, Y, Z]) => [X, Y + sy, Z]);
  const w = (i, j, d) => P.quad(p[i], p[j], q[j], q[i], hex, L, shift * 3, v0, shift * 3 + Math.max(0.05, skin === "plain" ? 1 : Math.round(U(d) * 8) / 8 || 0.125), v1, null, 0, 0, [up - sunk, sy + over, up - sunk + sy, over]);
  if (sides & 1) w(1, 0, sx); if (sides & 2) w(2, 1, sz); if (sides & 4) w(3, 2, sx); if (sides & 8) w(0, 3, sz);
  if (roof != null) P.quad(q[3], q[2], q[1], q[0], roof, LAYER[roofSkin], 0, 0, sx / SKINS[roofSkin].w, sz / SKINS[roofSkin].h);
}
/* A roof over a box: the ridge along x, `rise` over its eaves; `gambrel` breaks it the way a barn's is. */
export function gable(P, f, x, y, z, sx, sz, rise, hex, { skin = "steel", end = hex, endSkin = "boards", gambrel = false } = {}) {
  const S = SKINS[skin], L = LAYER[skin], a = sx / 2, b = sz / 2, prof = gambrel ? [[-b, 0], [-b * 0.62, rise * 0.68], [0, rise], [b * 0.62, rise * 0.68], [b, 0]] : [[-b, 0], [0, rise], [b, 0]];
  for (let i = 0; i + 1 < prof.length; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[i + 1]; P.quad(at(f, x + a, y + y0, z + z0), at(f, x - a, y + y0, z + z0), at(f, x - a, y + y1, z + z1), at(f, x + a, y + y1, z + z1), hex, L, 0, 0, sx / S.w, Math.hypot(z1 - z0, y1 - y0) / S.h); }
  for (const s of [-1, 1]) for (let i = 1; i + 1 < prof.length; i++) { const p = [prof[0], prof[i], prof[i + 1]].map(([zz, yy]) => at(f, x + s * a, y + yy, z + zz)); P.tri(p[0], p[1], p[2], end, LAYER[endSkin], [prof[0][0] / 6, 0, prof[i][0] / 6, prof[i][1] / 6, prof[i + 1][0] / 6, prof[i + 1][1] / 6]); }
}
/* A round thing of n sides from (x, y0) up `h`, radius r0 at its foot and r1 at its top. */
export function drum(P, f, x, y0, z, r0, r1, h, hex, { n = 8, skin = "plain", cap = hex } = {}) {
  const S = SKINS[skin], L = LAYER[skin], ring = (r, y) => Array.from({ length: n }, (_, i) => at(f, x + r * Math.cos((i / n) * 6.28318), y, z + r * Math.sin((i / n) * 6.28318))), a = ring(r0, y0), b = ring(r1, y0 + h);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; P.quad(a[j], a[i], b[i], b[j], hex, L, 0, 0, Math.max(0.125, (6.283 * r0) / n / S.w), h / S.h); if (cap != null && r1 > 0.02) P.tri(at(f, x, y0 + h, z), b[i], b[j], cap); }
}
/* A bar from point to point ([x, z up, y] each), square, `t` thick. */
export function bar(P, a, b, t, hex, thin = false) {   // `thin`: a rail or a wire (SKINS thin), whose skin's place is its own middle on the ground, so that it goes whole past THIN_FAR
  const L = thin ? LAYER.thin : 0, mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, uv = thin ? [mx, mz, mx, mz] : [0, 0, 1, 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1e-6, nx = (-dz / l) * t * 0.5, nz = (dx / l) * t * 0.5, up = Math.abs(dy) > l ? null : t * 0.5;
  if (up == null) { for (const [ox, oz] of [[t / 2, 0], [0, t / 2]]) P.quad([a[0] - ox, a[1], a[2] - oz], [a[0] + ox, a[1], a[2] + oz], [b[0] + ox, b[1], b[2] + oz], [b[0] - ox, b[1], b[2] - oz], hex, L, ...uv); return; }
  P.quad([a[0] + nx, a[1], a[2] + nz], [b[0] + nx, b[1], b[2] + nz], [b[0] - nx, b[1], b[2] - nz], [a[0] - nx, a[1], a[2] - nz], hex, L, ...uv);
  P.quad([a[0], a[1] - up, a[2]], [b[0], b[1] - up, b[2]], [b[0], b[1] + up, b[2]], [a[0], a[1] + up, a[2]], hex, L, ...uv);
}
export { LAYER, at as pointIn };
