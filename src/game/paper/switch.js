/* What the paper look (palette.js) tells the materials it shares with the other looks: `uPaper` 1 while a picture is drawn in it, and `uBeat`, the beat everything bops to. three/stage.js sets them; off, a material is as it was. */
export const PAPER = { uPaper: { value: 0 }, uBeat: { value: 0 } };
export const BPM = 104;   // [invented, for Jay]
/* Materials that are laid over the picture in the other looks and are solid paper in this one (three/farland.js hazed): `solid(on)` before each picture. */
const OVER = new Set();
export const laidOver = (m) => { OVER.add(m); m.addEventListener("dispose", () => OVER.delete(m)); return m; };
let was = false;
export const solid = (on, none, custom) => { if (on === was && !on) return; was = on; for (const m of OVER) m.blending = on ? none : custom; };
/* m thick a card is for each m it stood for; how far it hops and sways. A vehicle shows its end to an eye behind or before it and its side to one beside it, and folds out from the one to the other as it is passed: `side`, and `long` for one over LONG m, whose
   length a player has to clear and must see sooner (shares of a quarter turn). */
export const CARD = Object.freeze({ thin: 0.045, hop: 0.045, sway: 0.05, side: [0.42, 0.60], long: [0.10, 0.24], LONG: 7 });
