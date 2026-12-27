/* =====================================================================
   THE SHOWROOM (Jay, 17 December: the chosen car should "expand and show stats before the game itself starts ... and can see the change in appearance clearly"). Browser only:
   Game.jsx imports this file on demand, as carmodels.js, so no check loads it in node. Two uses of one small scene:
   - the GARAGE's picture: the car, with its upgrades (three/actors.js showcaseCar), standing in the shop; a drag goes round it. Its frame loop is its own
     requestAnimationFrame and touches no React state (CLAUDE.md).
   - the CAR CHOICE's pictures: each car drawn once, as upgraded, from a rear three-quarter view, to an image the card shows.
   The car is the run's own model, so what is bought here is what the run draws.
   ===================================================================== */
import * as THREE from "three";
import { showcaseCar } from "./actors.js";
import { setSky, setLamps } from "./gloss.js";
import { loadCarModels, pickCarModels } from "./carmodels.js";
import { buildShop, shopLight, groundShade } from "./lift.js";

const SPIN = 0.16;   // rad/s the camera goes round the car on its own [invented]
const START = 2.45;  // rad: where it starts, off the car's rear three-quarter, where the exhaust shows [invented]

function scene() {
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xe8eef8, 0x3a3d44, 1.25));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(4, 9, 5);
  sc.add(sun);
  const fill = new THREE.DirectionalLight(0xbfd2ff, 0.5);
  fill.position.set(-6, 3, -4);
  sc.add(fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.6, 48), new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.85, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  sc.add(floor);
  const spin = new THREE.Group();
  sc.add(spin);
  return { sc, spin };
}
/* The models, as the player has the car look set (true: the Blender cars; false: the boxes). */
async function models(on) {
  pickCarModels(on);
  if (on) await loadCarModels().catch(() => null);
}
/* What the paint and the glass reflect here: one broad soft light overhead (gloss.js SKIES studio). Set before each picture, since a run sets its own. */
const studio = () => { setSky("studio"); setLamps(null, 0, 0, 0); };
const clear = (g) => { while (g.children.length) g.remove(g.children[0]); };

/* THE GARAGE on `canvas` (Jay, 27 December: "Car now sits in the garage (upgradable) and the user continually works on it"): the equipped car standing in the shop it is worked on in (lift.js), the camera going slowly round
   it; a drag takes it round by hand. Returns { show(id, ups, colour), stop() }. `opts` are a check's own renderer and ratio. */
const ROUND = Object.freeze({ x: 5.5, z: 4.3, y: 1.35, look: 0.58, wide: 0.64 });   // m: the camera's way round the car, inside the walls, its height, what it looks at; and the half width it sees, as a tangent [invented]
export function newShowroom(canvas, carLook = true, { renderer: own = null, dpr = null } = {}) {
  let r;
  try { r = own ?? new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); } catch { return null; }
  r.setPixelRatio(dpr ?? Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  const sc = new THREE.Scene(), env = shopLight(r), spin = new THREE.Group(), cam = new THREE.PerspectiveCamera(40, 1.4, 0.1, 40);
  sc.background = new THREE.Color(0x23262a); sc.environment = env.texture;
  const lamp = new THREE.DirectionalLight(0xfff3e2, 2.2); lamp.position.set(-3, 5, 3); sc.add(lamp, new THREE.HemisphereLight(0xdfe8f5, 0xb8b0a4, 1.7), buildShop({ posts: false }), groundShade(), spin);
  let angle = START, last = null, raf = 0, drag = null, alive = true, want = null, w0 = 0, h0 = 0;
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h && (w !== w0 || h !== h0)) { w0 = w; h0 = h; r.setSize(w, h, false); cam.aspect = w / h; cam.fov = (2 * Math.atan(Math.max(0.3, ROUND.wide / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix(); } };
  const draw = () => { size(); cam.position.set(ROUND.x * Math.cos(angle), ROUND.y, ROUND.z * Math.sin(angle)); cam.lookAt(0, ROUND.look, 0); studio(); r.render(sc, cam); };
  const frame = (now) => {
    if (!alive) return;
    const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (drag == null) angle += SPIN * dt;
    draw();
    raf = requestAnimationFrame(frame);
  };
  const down = (e) => { drag = e.clientX; canvas.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (drag == null) return; angle += (e.clientX - drag) * 0.012; drag = e.clientX; };
  const up = () => { drag = null; };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  const ready = models(carLook);
  if (!own) raf = requestAnimationFrame(frame);
  return {
    draw, turn(a) { angle = a; },
    async show(id, ups, colour) {
      want = `${id}:${JSON.stringify(ups)}`;
      const mine = want;
      await ready;
      if (!alive || mine !== want) return;
      const car = showcaseCar(id, ups, colour, ups?.exhaust ?? null);
      clear(spin);
      if (car) spin.add(car);
    },
    stop() {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      clear(spin); env.dispose();
      r.dispose();
    },
  };
}

/* The car choice's pictures: { id, ups, colour } each drawn once to a PNG data URL, rear three-quarter, as the chase camera sees it. One renderer for all, freed after. */
export async function thumbsOf(list, carLook = true, w = 240, h = 132) {
  await models(carLook);
  let r;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return {}; }
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.setClearColor(0x000000, 0);
  const { sc, spin } = scene();
  sc.children.filter((o) => o.isMesh).forEach((o) => sc.remove(o));   // no floor: the card is the floor
  const cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 100);
  cam.position.set(-6.6, 3.2, 6.4);
  cam.lookAt(0.2, 0.5, 0);
  const out = {};
  for (const { id, ups, colour } of list) {
    const car = showcaseCar(id, ups, colour, ups?.exhaust ?? null);
    clear(spin);
    if (!car) continue;
    spin.add(car);
    studio();
    r.render(sc, cam);
    out[id] = canvas.toDataURL("image/png");
  }
  clear(spin);
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
