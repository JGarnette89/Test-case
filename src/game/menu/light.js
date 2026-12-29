/* What the menu's words (Menu.jsx) and its room (scene.js) both need, small enough to come with the page: the light outside the door, how long Buy is held, and the thud of a light coming on. */
import { audioContext, isMuted } from "../audio.js";

/* THE LIGHT OUTSIDE THE DOOR, and the color the screen goes to as the car drives into it, by the time of day of the road ahead. */
export const OUTSIDE = Object.freeze({ day: { sky: [0.75, 0.86, 1.05], veil: "#ffffff" }, dusk: { sky: [0.85, 0.48, 0.3], veil: "#d79a76" }, night: { sky: [0.05, 0.065, 0.11], veil: "#05070b" } });
export const HOLD_MS = 1700;   // how long Buy is held

/* ---- sounds of the room, made in code as the shop's are (benchsound.js) */
export const ctx = () => { const c = audioContext(false); return c && c.state === "running" && !isMuted() ? c : null; };
export function thud(hz = 62, gain = 0.5, dur = 0.35) { const c = ctx(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz * 2.2, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.06); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur); }
