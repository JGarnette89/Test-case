/* =====================================================================
   THE CAR FILES, SMALLER ON THE WAY TO THE PHONE (29 December 2026, Jay: "Improve performance where you can"). The Blender cars came to the browser as base64 text inside JavaScript: 17 MB for the phone to read as a program,
   turn back into bytes and keep, before the garage could draw one car. A build now carries them as packs (tools/pack-models.mjs, run by vite.config.js), one for each of the garage's cars, and this file has both halves:
   `pack` (the build) and `unpack` (the game), which gives back a plain .glb in memory for the same loader as before.
   What a pack holds: the glTF's own JSON, then every list of numbers as 16-bit steps from the entry before, low bytes first and high bytes after, which gzip then squeezes. A place is kept to STEP (an eighth of a millimetre)
   on one grid for the whole file, so points that met still meet; a normal to one part in 32767; a triangle's corners exactly. Triangles, names, materials and the lamp places are untouched.
   No DOM and no three: node reads it too (tools/verify-carmodels.mjs section 6).
   ===================================================================== */
export const STEP = 1 / 8192;
const HEAD = 0x4b434150;   // "PACK"
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const FLOAT = 5126, USHORT = 5123;

/* a .glb's JSON and its numbers */
export function readGlb(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = v.getUint32(12, true);
  return { json: JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + n))), bin: bytes.subarray(28 + n, 28 + n + v.getUint32(20 + n, true)) };
}
function writeGlb(json, bin) {
  let text = new TextEncoder().encode(JSON.stringify(json)); const n = (text.length + 3) & ~3;
  const out = new Uint8Array(28 + n + bin.length), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.length, true); v.setUint32(12, n, true); v.setUint32(16, 0x4e4f534a, true);
  out.fill(32, 20 + text.length, 20 + n); out.set(text, 20); v.setUint32(20 + n, bin.length, true); v.setUint32(24 + n, 0x004e4942, true); out.set(bin, 28 + n);
  return out;
}

/* The part of a glTF that hangs under the root nodes `keep(name)` picks, as a glTF of its own; its numbers still point into the whole file's. */
function partOf(g, keep) {
  const nodes = [], meshes = [], mats = [], accs = [], at = (list, from) => { const k = new Map(); return (i) => { if (i == null) return undefined; if (!k.has(i)) { k.set(i, list.length); list.push(structuredClone(from[i])); } return k.get(i); }; };
  const mat = at(mats, g.materials ?? []), acc = at(accs, g.accessors), mesh0 = at(meshes, g.meshes), seen = new Set();
  const mesh = (i) => { const m = mesh0(i); if (!seen.has(m)) { seen.add(m); for (const p of meshes[m].primitives) { for (const a in p.attributes) p.attributes[a] = acc(p.attributes[a]); if (p.indices != null) p.indices = acc(p.indices); if (p.material != null) p.material = mat(p.material); } } return m; };
  const node = (i) => { const n = structuredClone(g.nodes[i]), at = nodes.push(n) - 1; if (n.mesh != null) n.mesh = mesh(n.mesh); if (n.children) n.children = n.children.map(node); return at; };
  const roots = g.scenes[g.scene ?? 0].nodes.filter((i) => keep(g.nodes[i].name)).map(node);
  return { ...g, scene: 0, scenes: [{ ...g.scenes[g.scene ?? 0], nodes: roots }], nodes, meshes, materials: mats, accessors: accs };
}

/* The pack of one .glb, or of the part of it under the roots that `keep` picks. */
export function pack(bytes, keep = () => true) {
  const { json: whole, bin } = readGlb(bytes), g = partOf(whole, keep), normal = new Set(), streams = [];
  for (const m of g.meshes) for (const p of m.primitives) for (const a in p.attributes) if (a === "NORMAL") normal.add(p.attributes[a]);
  const how = g.accessors.map((a, i) => {
    const w = WIDE[a.type], view = whole.bufferViews[a.bufferView], from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), size = a.componentType === FLOAT ? 4 : 2, n = a.count * w;
    if ((a.componentType !== FLOAT && a.componentType !== USHORT) || view.byteStride && view.byteStride !== size * w || a.sparse) throw Error("a list this pack doesn't know");
    const raw = bin.slice(from, from + n * size), v = size === 4 ? new Float32Array(raw.buffer) : new Uint16Array(raw.buffer), kind = size === 2 ? 0 : normal.has(i) ? 1 : 2, out = new Uint8Array(n * 2);
    for (let c = 0, o = 0; c < w; c++) for (let k = 0, last = 0; k < a.count; k++, o++) {
      const x = v[k * w + c], q = kind === 0 ? x : Math.round(kind === 1 ? x * 32767 : x / STEP);
      if (kind && Math.abs(q) > 32767) throw Error("a car too long for its grid");
      const d = ((q - last) << 16) >> 16, z = ((d << 1) ^ (d >> 15)) & 65535; last = q; out[o] = z & 255; out[n + o] = z >> 8;
    }
    streams.push(out); return kind;
  });
  const { bufferViews, buffers, ...rest } = g; for (const a of rest.accessors) { delete a.bufferView; delete a.byteOffset; }
  const text = new TextEncoder().encode(JSON.stringify({ how, gltf: rest })); let len = 8 + text.length; for (const s of streams) len += s.length;
  const out = new Uint8Array(len), v = new DataView(out.buffer); v.setUint32(0, HEAD, true); v.setUint32(4, text.length, true); out.set(text, 8);
  let o = 8 + text.length; for (const s of streams) { out.set(s, o); o += s.length; }
  return out;
}

/* A pack's .glb. */
export function unpack(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (v.getUint32(0, true) !== HEAD) throw Error("not a pack");
  const n = v.getUint32(4, true), { how, gltf } = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))); let size = 0;
  gltf.bufferViews = gltf.accessors.map((a, i) => { const byteLength = a.count * WIDE[a.type] * (how[i] ? 4 : 2), view = { buffer: 0, byteOffset: size, byteLength, target: how[i] ? 34962 : 34963 }; a.bufferView = i; size += (byteLength + 3) & ~3; return view; });
  gltf.buffers = [{ byteLength: size }];
  const bin = new Uint8Array(size); let o = 8 + n;
  gltf.accessors.forEach((a, i) => {
    const w = WIDE[a.type], count = a.count, all = count * w, at = gltf.bufferViews[i].byteOffset, to = how[i] ? new Float32Array(bin.buffer, at, all) : new Uint16Array(bin.buffer, at, all), k = how[i] === 1 ? 1 / 32767 : how[i] === 2 ? STEP : 1;
    for (let c = 0; c < w; c++) for (let j = c, last = 0; j < all; j += w, o++) { const z = bytes[o] | (bytes[all + o] << 8), d = (z >> 1) ^ -(z & 1); last = how[i] ? ((last + d) << 16) >> 16 : (last + d) & 65535; to[j] = last * k; }
    o += all;
  });
  return writeGlb(gltf, bin);
}
