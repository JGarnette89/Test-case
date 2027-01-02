/* What the paper look (palette.js) tells the materials it shares with the other looks: `uPaper` 1 while a picture is drawn in it, and `uBeat`, the beat everything bops to. three/stage.js sets them; off, a material is as it was. */
export const PAPER = { uPaper: { value: 0 }, uBeat: { value: 0 } };
export const BPM = 104;   // [invented, for Jay]
/* m thick a card is for each m it stood for, and the longest vehicle (m) that is one: a truck stays a cardboard box, or its length, which a player has to clear, would not be seen */
export const CARD = Object.freeze({ thin: 0.045, most: 7, hop: 0.045, sway: 0.05 });
