/* UNDER THE HOOD (src/game/three/enginebay.js, 29 December 2026): every car's engine bay as the garage builds it, in every state its engine can be in, without a browser.
     1. EVERY CAR HAS ONE, stock and with each engine part and each header: solid numbers, and light enough for a phone's garage (BUDGET).
     2. IT IS THE CAR'S OWN: no two cars' engines are the same shape, and a part that is fitted changes what is seen.
     3. WHAT IS SEEN IS WHAT IS HEARD: a turbo, two, or a blower stands there when sound.js says the car breathes through one, and else the place for the shop's kit is marked.
     4. IT FITS: with the lid down nothing of the engine or the bay comes through it, and nothing stands out past the car's sides or below its floor.
     5. TWO TURBOS ON ONE SIDE (chassis.js PAIR) stand apart, and the marked place is by the engine.
     6. IT IS NOT BARE (Jay, 29 December: "a little barren, can you fill it in?"): round every engine stand at least FULL things (baydress.js).
   node tools/verify-enginebay.mjs */
globalThis.self ??= globalThis;
const { carData, lidOf, lidEdges } = await import("../src/game/menu/room.js"), { buildEngineBay, DRESSED } = await import("../src/game/three/enginebay.js"), { CARS, CAR_IDS } = await import("../src/game/cars.js"), { CHASSIS, PAIR, MOTORS } = await import("../src/game/chassis.js"), { airOf } = await import("../src/game/sound.js"), { sheetOf } = await import("../src/game/three/sheets.js"), { turboPlace } = await import("../src/game/three/headers.js");

const BUDGET = 85000;   // triangles [instrument: the exhaust lift draws 107,000 (its own notes, 27 December); 80,000 until the bays were filled in; the run is not touched]
const HEADERS = ["header-stock", "header-421", "header-41"], GRADES = [0, 1, 2, 3], FULL = 6;
let failed = 0; const check = (ok, words) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${words}`); if (!ok) failed++; };
const wrong = { nan: [], heavy: [], same: [], air: [], lid: [], side: [], mount: [], bare: [] }; let least = [99, ""]; let n = 0, most = [0, ""], worst = [-9, ""], lit = 0, marked = 0; const shapes = new Map();
for (const id of CAR_IDS) {
  const data = await carData(id), lid = lidEdges(data, lidOf(id, data.pieces).slice(1)), car = CARS[id], C = CHASSIS[id], kit = car.engine === "big" ? "blower" : "turbo", S = sheetOf(id); let last = null;
  for (const up of GRADES) for (const header of up === 0 || up === 3 ? HEADERS : HEADERS.slice(0, 1)) {
    const air = airOf({ ...car, ups: { engine: up } }), B = buildEngineBay(id, { air, up, header, paint: car.colour, kit, lid }), name = `${car.name} ${up} ${header}`; n++;
    if (!B) { wrong.nan.push(name); continue; } if (B.triangles > most[0]) most = [B.triangles, name]; if (B.triangles > BUDGET) wrong.heavy.push(name);
    let sum = 0, bad = false;
    for (const F of [B.engine, B.bay]) for (const [finish, b] of F.by) for (let i = 0; i < b.pos.length; i += 3) {
      const x = b.pos[i], y = b.pos[i + 1], z = b.pos[i + 2]; if (!Number.isFinite(x + y + z + b.nor[i] + b.nor[i + 1] + b.nor[i + 2] + b.col[i])) bad = true; sum += Math.abs(x) + 2 * y + 3 * Math.abs(z) + 0.1 * b.col[i];
      if (x > lid.x0 && x < lid.x1) { const e = lid.edge(x), over = y - (e.y + Math.max(0, lid.mid(x) - e.y) * Math.max(0, 1 - (z / e.z) ** 2)); if (over > worst[0]) worst = [over, name, finish, [x, y, z].map((v) => v.toFixed(2)).join(" ")]; if (over > 0.012) wrong.lid.push(`${name}: ${finish} ${(100 * over).toFixed(1)} cm at ${x.toFixed(2)} ${z.toFixed(2)}`); }
      if (Math.abs(z) > C.half + (C.out === "side" ? 0.12 : 0) || y < 0.02) wrong.side.push(`${name}: ${finish} ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`);
    }
    if (B.things.length < least[0]) least = [B.things.length, name]; if (B.things.length < FULL) wrong.bare.push(`${name}: ${B.things.join(" ")}`);
    if (bad) wrong.nan.push(name); const key = `${Math.round(sum * 10)}`; if (header === "header-stock") { if (key === last) wrong.same.push(`${name} looks as the one before it`); last = key; if (up === 0) { if (shapes.has(key)) wrong.same.push(`${name} as the ${shapes.get(key)}`); shapes.set(key, car.name); } }
    const m = B.mount, should = air != null; if (m.on !== should || (should && (m.kind === "blower") !== (air === "blower")) || !!m.twin !== (air === "twin")) wrong.air.push(`${name}: heard ${air}, seen ${m.on ? m.kind : "none"}${m.twin ? " twice" : ""}`); m.on ? lit++ : marked++;
    if (Math.hypot(m.at.x - (S.E.elements[12] + (S.E.elements[0] * S.M.len) / 2), m.at.z - (S.E.elements[14] + (S.E.elements[2] * S.M.len) / 2)) > 0.65 || !(m.at.y > S.yc - 0.15 && m.at.y < S.yc + 0.6)) wrong.mount.push(`${name}: ${m.at.toArray().map((v) => v.toFixed(2))}`);
  }
}
const say = (l) => (l.length ? `: ${l.length}, ${[...new Set(l)].slice(0, 4).join("; ")}` : "");
console.log("1. every car, stock and tuned");
check(DRESSED.length === CAR_IDS.length && n === 24 * 8 && !wrong.nan.length, `${n} bays built, ${CAR_IDS.length} cars by ${n / CAR_IDS.length} states, no number missing${say(wrong.nan)}`);
check(!wrong.heavy.length, `the heaviest is ${most[0]} triangles (${most[1]}), under ${BUDGET}${say(wrong.heavy)}`);
console.log("2. its own");
check(new Set(CAR_IDS.map((id) => CHASSIS[id].motor)).size === Object.keys(MOTORS).length && !wrong.same.length, `${shapes.size} different engines of all ${Object.keys(MOTORS).length} types, and every engine part shows${say(wrong.same)}`);
console.log("3. seen as it is heard");
check(lit > 40 && marked > 20 && !wrong.air.length, `${lit} bays with a turbo or a blower and ${marked} with its place marked, each as sound.js has it${say(wrong.air)}`);
console.log("4. it fits");
check(!wrong.lid.length, `the closest to the lid is ${(100 * worst[0]).toFixed(1)} cm ${worst[0] > 0 ? "through" : "under"} it (${worst.slice(1).join(", ")})${say(wrong.lid)}`);
check(!wrong.side.length, `nothing past the sides or the floor${say(wrong.side)}`);
console.log("5. the places");
check(!wrong.mount.length, `the marked place is by the engine${say(wrong.mount)}`);
for (const id of PAIR) { const S = sheetOf(id), a = turboPlace({ ...S, nth: 1 }).at, b = turboPlace({ ...S, nth: 2 }).at; check(a.x - b.x > 0.2 && Math.abs(a.z - b.z) < 1e-9, `the ${CARS[id].name}'s two stand ${(100 * (a.x - b.x)).toFixed(0)} cm apart on one side`); }
console.log("6. not bare");
check(!wrong.bare.length, `the emptiest bay has ${least[0]} things on its walls and ledges (${least[1]}), at least ${FULL}${say(wrong.bare)}`);
console.log(failed ? `\n${failed} FAILED` : "\nall ok"); process.exit(failed ? 1 : 0);
