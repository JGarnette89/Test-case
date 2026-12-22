/* =====================================================================
   THE NEW CARS' PROPORTIONS (CAR-DESIGN.md section 2; Jay, 22 December: "We do NOT want our models to look like shiny toys"). The builder (tools/blender/hero_cars.py) writes what
   it built to tools/blender/hero-measure.json, stock and with every part at race grade; this check holds each car to the guide's numbers:
     1. WHEELS: tire diameter is 0.68 to 0.88 of the shoulder's height; the tire's face sits within 3 cm of the arch's widest point.
     2. ARCH GAP: 2 to 5 cm between the tire's top and the arch lip, stock and lowered (the suspension parts may not leave a toy's gap or bury the tire).
     3. RIDE AND ROOF by type: muscle cars 128 to 134 cm roof, sports cars 12 to 15 cm ride; supercars 105 to 118 cm roof, 9 to 11 cm ride.
     4. GREENHOUSE: the glass and roof are 0.28 to 0.40 of the height above the sill.
     5. LAYOUT: a front-engine car's windscreen base sits at least 0.22 of the wheelbase behind the front axle; a mid- or rear-engine car's at most 0.18 (cab forward).
     6. THE PHONE'S BUDGET (section 11): at most 9,000 triangles, counted on the shapes the game draws (not the renders' bevel, not the engine bay).
   SABOTAGE (run 22 December): gale-stock's arch_gap set to 7 in hero-measure.json FAILED the arch-gap line; supercell-race's tris set to 9,400 FAILED the budget line;
   put back, all ok.
   Run: node tools/verify-hero.mjs   (after: python3 tools/blender/hero_cars.py OUT_DIR, then copy OUT_DIR/measure.json to tools/blender/hero-measure.json)
   ===================================================================== */
// check-input: ./blender/hero-measure.json
import { readFileSync } from "node:fs";

const M = JSON.parse(readFileSync(new URL("./blender/hero-measure.json", import.meta.url), "utf8"));
let failed = 0;
const check = (ok, what) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const within = (v, lo, hi) => v >= lo && v <= hi;
const TYPE = { muscle: { roof: [128, 134], ride: [12, 15] }, supercar: { roof: [105, 118], ride: [9, 11] } };

const names = Object.keys(M);
check(names.length >= 2 && names.some((n) => n.endsWith("-stock")) && names.some((n) => n.endsWith("-race")), `measurements for ${names.length} builds`);
for (const n of names) {
  const m = M[n];
  console.log(n);
  check(within(m.wheel_to_shoulder, 0.68, 0.88), `tire ${m.tire_d} cm against a ${m.shoulder} cm shoulder: ${m.wheel_to_shoulder}`);
  check(m.tire_inset <= 3, `tire face ${m.tire_inset} cm inside the arch`);
  check(within(m.arch_gap, 2, 5), `arch gap ${m.arch_gap} cm`);
  const t = TYPE[m.kind];
  check(!!t, `a type the guide has numbers for (${m.kind})`);
  if (t) {
    check(within(m.roof, ...t.roof), `roof ${m.roof} cm for a ${m.kind}`);
    // the race build is lowered by its suspension parts, so only the stock car is held to the ride height
    if (n.endsWith("-stock")) check(within(m.ride, ...t.ride), `ride ${m.ride} cm for a ${m.kind}`);
  }
  check(within(m.greenhouse, 0.28, 0.40), `greenhouse ${m.greenhouse}`);
  check(m.tris <= 9000, `${m.tris} triangles`);
  check(m.layout === "front" ? m.dash_share >= 0.22 : m.dash_share <= 0.18, `${m.layout} engine, windscreen base ${m.dash_to_axle} cm behind the front axle (${m.dash_share} of the wheelbase)`);
}
console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
