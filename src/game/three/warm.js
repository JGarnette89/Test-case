/* =====================================================================
   EVERYTHING THE RUN WILL DRAW, DRAWN ONCE BEFORE IT STARTS (Jay, 29 December 2026: "Can you look into ways to optimize the game?"). DRAWING ONLY, and nothing of it is seen.

   A graphics chip is told how to draw a kind of thing (its shader made, its pictures sent) the first time that kind is drawn, and the phone stands still while it is: the first tree of a forest, the first road sign, the first tunnel each
   stopped the picture for a moment in the middle of the drive [M, 29 December, a computer: 10 to 25 ms each, some 12 a run; a phone takes several times that]. So before the first picture each kind on the lap is drawn once,
   one of each, into a single pixel that the first picture then covers.
   `warm(scene, draw)`: `draw()` draws the scene as the look does, and is called with one of each kind shown and nothing else. Whatever is changed for it is put back.
   ===================================================================== */
const sizeOf = (o) => (o.geometry.index ?? o.geometry.attributes.position)?.count ?? 0;
/* Two things are of one kind where three would draw them with the same shader and the same pictures. */
const kindOf = (o, m) => `${m.uuid}|${o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;

export function warm(scene, draw) {
  const best = new Map(), things = [];
  scene.traverse((o) => {
    if (o.isLight) return;
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.geometry) return;
    things.push(o);
    for (const m of [].concat(o.material)) { if (!m) continue; const k = kindOf(o, m), was = best.get(k); if (!was || sizeOf(o) < sizeOf(was)) best.set(k, o); }
  });
  const show = new Set(best.values()), back = [];
  const set = (o, k, v) => { if (o[k] !== v) { const was = o[k]; back.push(() => { o[k] = was; }); o[k] = v; } };
  for (const o of things) {
    if (!show.has(o)) { set(o, "visible", false); continue; }
    for (let p = o; p && p !== scene; p = p.parent) set(p, "visible", true);
    set(o, "frustumCulled", false);
    if (o.isInstancedMesh && !o.count) set(o, "count", 1);
    if (o.geometry.isInstancedBufferGeometry && !o.geometry.instanceCount) set(o.geometry, "instanceCount", 1);
  }
  try { draw(); } finally { for (const f of back.reverse()) f(); }
  return show.size;
}
