/* THE PAPER LOOK (src/game/paper/; Jay, 1 January 2027: "a look like we're leaning into a parappa the rapper universe a bit more"): what can be held without a graphics chip.
   1. it is switched on for its own look alone; 2. a vehicle is as wide, as high and as long to hit as it was: only its drawing is a card; 3. nothing in it is anybody else's. */
import { readFileSync, readdirSync } from "node:fs";
import { PAPER, CARD, BPM, solid, laidOver } from "../src/game/paper/switch.js";
import { PICTURE, paperLook } from "../src/game/paper/palette.js";
import { stickerOf } from "../src/game/paper/art.js";
let bad = 0; const ok = (c, t) => { console.log(`  ${c ? "ok  " : "FAIL"} ${t}`); if (!c) bad++; }, text = (f) => readFileSync(new URL(`../src/game/${f}`, import.meta.url), "utf8");
console.log("1. its own look alone");
{ const s = text("three/stage.js"); ok(/pap = nr && !!low\.paper/.test(s) && /PAPER\.uPaper\.value = pap && /.test(s), "the stage switches it on where the run asks for it"); ok(/uCloud\.value = PAPER\.uPaper\.value = 0/.test(s), "and off when the run ends"); ok(PAPER.uPaper.value === 0, "it starts off");
  for (const f of ["fleet.js", "kit.js", "farland.js"]) ok(/uPaper(H)? > 0\.5/.test(text(`three/${f}`)), `${f} asks before it draws paper`);
  const m = { blending: 5, addEventListener() {} }; laidOver(m); solid(false, 0, 5); ok(m.blending === 5, "no other look's blending is touched"); solid(true, 0, 5); ok(m.blending === 0, "paper hides what is behind it"); solid(false, 0, 5); ok(m.blending === 5, "and it is given back"); }
console.log("2. cards");
{ ok(CARD.thin > 0 && CARD.thin < 0.1 && CARD.long[0] < CARD.side[0] && CARD.side[1] < 1, "a vehicle is thin one way, and a long one shows its side sooner"); ok(CARD.hop < 0.1 && CARD.sway < 0.1 && BPM > 60 && BPM < 140, "it hops and sways less than a hand's width, to a walking beat"); ok(PICTURE.boilRate <= 8, "the lines move seven times a second, not with every picture"); const seen = new Set(); for (let x = 0; x < 300; x++) seen.add(stickerOf({ tint: x / 300, kind: x % 2 ? "maple" : "spruce" })); ok(seen.size > 2, `the trees are ${seen.size} different stickers`); for (const k of ["day-clear-summer", "night-rain-winter", "dusk-fog-fall"]) ok(!!paperLook(k), `it has colors for ${k}`); }
console.log("3. our own");
{ const all = readdirSync(new URL("../src/game/paper/", import.meta.url)).map((f) => text(`paper/${f}`)).join("\n") + text("dashcam.js"); ok(!/parappa|chop chop|onion|lammy|kick,? punch/i.test(all.replace(/Jay[^\n]*/g, "")), "no name from the game it nods to, in the code or on a button"); }
console.log(bad ? `${bad} FAILED` : "ALL PASSED"); process.exit(bad ? 1 : 0);
