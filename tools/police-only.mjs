import { readFileSync } from "node:fs";
const R = JSON.parse(readFileSync(new URL("./police-runs.json", import.meta.url), "utf8")), [part, of] = process.argv.slice(2).map(Number);
const all = ["day", "night"].flatMap((t) => ["smooth", "raster", "dash", "sixteen"].flatMap((k) => R.map((q) => `${q.name}-${k}-${t}`)));
console.log(all.filter((_, i) => Math.floor(i / R.length) % of === part).join(","));
