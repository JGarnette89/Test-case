/* =====================================================================
   WHAT drawFrame DRAWS OVER THE WORLD, over the 3D one (WORK-game-slice16 section 2): the route and its pin, the name tags, the courtesy mark and the horn
   badges, with a pointer to its target. iso/draw.js paints them at the end of its one pass and exports only some of them, and src/iso/ is not edited, so
   the same function is asked for them with nothing else to draw: every static list empty, `skip: "all"` so no item is painted, and the one full-canvas
   background fill refused, which leaves the 2D canvas transparent over the WebGL one. One implementation of each overlay, drawn by the code that owns it.
   ===================================================================== */
import { drawFrame } from "../../iso/draw.js";

/* A context that ignores a fill of the whole canvas and nothing else. */
export function overlayContext(ctx) {
  let w = 0, h = 0;
  const proxy = new Proxy(ctx, {
    get(t, p) {
      if (p === "fillRect") return (x, y, ww, hh) => { if (x === 0 && y === 0 && ww === w && hh === h) return; t.fillRect(x, y, ww, hh); };
      const v = t[p];
      return typeof v === "function" ? v.bind(t) : v;
    },
    set(t, p, v) { t[p] = v; return true; },
  });
  return { ctx: proxy, size(s) { w = s.w; h = s.h; } };
}

const NONE = [];
/* `scene` is what the 2D path gives drawFrame; only its cam, k, rot, actors, t and lights are used here. */
export function drawOverlays(o, size, scene) {
  o.size(size);
  drawFrame(o.ctx, size, { ...scene, roads: NONE, terrain: NONE, junctions: NONE, sidewalks: NONE, stops: NONE, props: NONE }, { look: "game", skip: "all" });
}
