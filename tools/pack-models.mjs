/* =====================================================================
   THE BUILD'S HALF OF THE CAR PACKS (src/game/three/modelpack.js has the why and the format). A Vite plugin, for builds alone: it writes cars.glb's pack and one for each of the garage's cars in heroes.glb beside the code, gzipped,
   and gives their addresses in place of src/game/three/models/packs.js. The packs are made from the .glb files at every build, so a new export of the cars needs nothing more.
   ===================================================================== */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { pack, readGlb } from "../src/game/three/modelpack.js";

/* the cars in a file: the names of its roots up to the "~" or "+" of a piece */
export const carsIn = (bytes, start) => { const { json } = readGlb(bytes), out = new Set(); for (const i of json.scenes[json.scene ?? 0].nodes) { const n = json.nodes[i].name; if (n.startsWith(start)) out.add(n.split(/[~+]/)[0]); } return [...out]; };
export const ofCar = (car) => (name) => name === car || name.startsWith(`${car}~`) || name.startsWith(`${car}+`);

export function packedModels() {
  return {
    name: "packed-models", apply: "build", enforce: "pre",
    load(id) {
      if (!/[\\/]three[\\/]models[\\/]packs\.js$/.test(id)) return null;
      const read = (f) => { const file = join(dirname(id), f); this.addWatchFile(file); return new Uint8Array(readFileSync(file)); }, cars = read("cars.glb"), heroes = read("heroes.glb");
      const put = (name, bytes) => `import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: "asset", name: `${name}.bin`, source: gzipSync(bytes, { level: 9 }) })}`;
      return `export const CARS_PACK = ${put("cars", pack(cars))}, HERO_PACKS = {${carsIn(heroes, "hero_").map((c) => `${JSON.stringify(c.slice(5))}: ${put(c, pack(heroes, ofCar(c)))}`).join(", ")}};`;
    },
  };
}
