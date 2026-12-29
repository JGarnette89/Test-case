/* =====================================================================
   WHAT A VOICE SOUNDS LIKE THROUGH A PHONE'S SPEAKER, by arithmetic: audio.js's engine chain (the cycle, the drive and its clipper, the low pass, the signature band, the exhaust's rings) worked out sample by sample at steady
   revs, and its spectrum weighed as the ear (A) and a phone's speaker (12 dB an octave down under 400 Hz) weigh it. Node has no Web Audio; the filters are the Web Audio spec's own formulas [D], the phone's curve [invented].
   `compare(a, b)`: at idle, half revs and near the redline, how much louder b is than a (dB) and how far its tone is from a's (dB, over the ear's bands, loudness taken out). For tools/verify-exhaust.mjs.
   ===================================================================== */
import { engineCycle, underAt, ceiling, REF_RPM } from "../../src/game/sound.js";
const SR = 32000, N = 16384;
const bq = (t, f, Q, db = 0) => { const w = 2 * Math.PI * Math.min(f, SR * 0.49) / SR, c = Math.cos(w), al = Math.sin(w) / 2 / (t === "lowpass" || t === "highpass" ? Math.pow(10, Q / 20) : Q), A = Math.pow(10, db / 40); let b0, b1, b2, a0, a1 = -2 * c, a2;
  if (t === "lowpass") { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a2 = 1 - al; } else if (t === "highpass") { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a2 = 1 - al; } else if (t === "bandpass") { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a2 = 1 - al; } else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  return (x) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }; };
const m = Math.tanh(1.2);
export function render(v, rpm, load) {
  const cyc = engineCycle(v, SR), r = rpm / REF_RPM, u = (rpm - v.idle) / (v.redline - v.idle), pre = v.drive[0] + (v.drive[1] - v.drive[0]) * load, x = new Float64Array(N * 1.5);
  for (let i = 0; i < x.length; i++) { const p = (i * r) % cyc.length, k = Math.floor(p), f = p - k; const s = (cyc[k] * (1 - f) + cyc[(k + 1) % cyc.length] * f) * pre; x[i] = Math.tanh(1.2 * Math.max(-1, Math.min(1, s))) / m; }
  const cam = v.cam && u > v.cam.at ? v.cam : null; let y = bq("lowpass", v.lp[0] + v.lp[1] * load + v.lp[2] * u + (cam ? cam.lp : 0), 0.7)(x);
  const C = v.chest; if (C) { y = bq("peaking", C.mid.hz, C.mid.q, C.mid.db)(bq("peaking", C.low.hz, C.low.q, C.low.db)(y)); const b = bq("lowpass", C.sub.hz, 0.7)(x).map((s) => Math.tanh(1.2 * Math.max(-1, Math.min(1, s * C.sub.drive))) / m), h = bq("lowpass", C.sub.top, 0.7)(b); for (let i = 0; i < y.length; i++) y[i] += C.sub.gain * h[i];
    const g = underAt(C, u, load), hz = (rpm / 120) * v.cyl / C.under.by, o = bq("lowpass", C.under.top, 0.7)(y.map((_, i) => { let p = 0; for (let k = 1; k * hz < 2000; k++) p += Math.sin((2 * Math.PI * k * hz * i) / SR) / k; return (p * 2) / Math.PI; })); for (let i = 0; i < y.length; i++) y[i] += g * o[i]; }
  if (v.boom) y = bq("peaking", v.boom.hz, 0.9, v.boom.db)(y);
  if (v.roar) { const g = v.roar.gain * load * Math.pow(Math.max(0, Math.min(1, (u - 0.4) / 0.55)), 1.5), h = bq("bandpass", v.roar.hz, v.roar.q)(x); for (let i = 0; i < y.length; i++) y[i] += g * h[i]; }
  if (v.scream) { const g = v.scream.gain * (0.35 + 0.65 * load) * Math.pow(Math.max(0, Math.min(1, (u - v.scream.from) / (1 - v.scream.from))), 2) + (cam ? cam.gain * (0.4 + 0.6 * load) : 0); const h = bq("highpass", v.scream.hz, 0.8)(x); for (let i = 0; i < y.length; i++) y[i] += g * h[i]; }
  for (const b of v.body ?? []) y = bq("peaking", b.hz, b.q, b.db)(y);
  const L = v.level[0] + v.level[1] * load + v.level[2] * u; return y.map((s) => ceiling(s * L)).slice(N / 2);
}
const BANDS = [200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000, 2320, 2700, 3150, 3700, 4400, 5300, 6400, 7700];
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), q = i + k, p = q + l / 2, tr = re[p] * c - im[p] * s, ti = re[p] * s + im[p] * c; re[p] = re[q] - tr; im[p] = im[q] - ti; re[q] += tr; im[q] += ti; } } }
const Aw = (f) => { const f2 = f * f; return (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)) * 1.2589; };
/* what a phone's speaker gives: little under 400 Hz (12 dB an octave) */
const phone = (f) => { const r = (f / 400) ** 2; return r / Math.sqrt(1 + r * r); };
export function spectrum(y) { const re = y.slice(0, N).map((v, i) => v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N))), im = new Float64Array(N); fft(re, im); const b = new Array(BANDS.length - 1).fill(0); let tot = 0; for (let k = 1; k < N / 2; k++) { const f = k * SR / N, p = (re[k] ** 2 + im[k] ** 2) / N / N * (Aw(f) * phone(f)) ** 2; tot += p; for (let j = 0; j < b.length; j++) if (f >= BANDS[j] && f < BANDS[j + 1]) b[j] += p; } return { dB: 10 * Math.log10(tot + 1e-15), b: b.map((x) => 10 * Math.log10(x + 1e-13)) }; }
const at = (v) => [[0.1, 0], [0.45, 1], [0.9, 1]].map(([u, load]) => render(v, v.idle + u * (v.redline - v.idle), load));
export const peak = (v) => Math.max(...at(v).map((y) => y.reduce((m, s) => Math.max(m, Math.abs(s)), 0)));
export function compare(va, vb) {
  const A = at(va).map(spectrum), B = at(vb).map(spectrum);
  const each = A.map((a, i) => { const b = B[i], top = Math.max(...a.b, ...b.b) - 40; return { loud: b.dB - a.dB, tone: Math.sqrt(a.b.reduce((n, x, k) => (Math.max(x, b.b[k]) > top ? n + ((b.b[k] - b.dB) - (x - a.dB)) ** 2 : n), 0) / a.b.length) }; });
  const mean = (k) => each.reduce((n, e) => n + e[k], 0) / each.length;
  return { each, loud: mean("loud"), tone: mean("tone") };
}
