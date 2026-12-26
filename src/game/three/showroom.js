/* =====================================================================
   THE SHOWROOM (Jay, 17 December: the chosen car should "expand and show stats before the game itself starts ... and can see the change in appearance clearly"). Browser only:
   Game.jsx imports this file on demand, as carmodels.js, so no check loads it in node. Two uses of one small scene:
   - the SHOWCASE's turntable: the car, with its upgrades (three/actors.js showcaseCar), turning slowly on a lit floor; a drag turns it by hand. Its frame loop is its own
     requestAnimationFrame and touches no React state (CLAUDE.md).
   - the CAR CHOICE's pictures: each car drawn once, as upgraded, from a rear three-quarter view, to an image the card shows.
   The car is the run's own model, so what is bought here is what the run draws.
   ===================================================================== */
import * as THREE from "three";
import { showcaseCar } from "./actors.js";
import { setSky, setLamps } from "./gloss.js";
import { loadCarModels, pickCarModels } from "./carmodels.js";

const SPIN = 0.45;   // rad/s the turntable turns on its own [invented]
const START = -2.4;  // rad: the car's first angle, its front three-quarter toward the camera [invented]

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
function renderer(canvas, w, h) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
  r.setSize(w, h, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.setClearColor(0x000000, 0);
  return r;
}
const camera = (aspect) => { const c = new THREE.PerspectiveCamera(30, aspect, 0.1, 100); c.position.set(0, 2.5, 9.2); c.lookAt(0, 0.55, 0); return c; };
/* The models, as the player has the car look set (true: the Blender cars; false: the boxes). */
async function models(on) {
  pickCarModels(on);
  if (on) await loadCarModels().catch(() => null);
}
/* What the paint and the glass reflect here: one broad soft light overhead (gloss.js SKIES studio). Set before each picture, since a run sets its own. */
const studio = () => { setSky("studio"); setLamps(null, 0, 0, 0); };
const clear = (g) => { while (g.children.length) g.remove(g.children[0]); };

/* The turntable on `canvas`. Returns { show(id, ups, colour), stop() }. */
export function newShowroom(canvas, carLook = true) {
  let r;
  try { r = renderer(canvas, canvas.clientWidth || 360, canvas.clientHeight || 220); } catch { return null; }
  const { sc, spin } = scene();
  const cam = camera((canvas.clientWidth || 360) / (canvas.clientHeight || 220));
  let angle = START, last = null, raf = 0, drag = null, alive = true, want = null;
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h && (canvas.width !== Math.round(w * r.getPixelRatio()) || canvas.height !== Math.round(h * r.getPixelRatio()))) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
  const frame = (now) => {
    if (!alive) return;
    const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (drag == null) angle += SPIN * dt;
    spin.rotation.y = angle;
    size();
    studio();
    r.render(sc, cam);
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
  raf = requestAnimationFrame(frame);
  return {
    async show(id, ups, colour) {
      want = `${id}:${JSON.stringify(ups)}`;
      const mine = want;
      await ready;
      if (!alive || mine !== want) return;
      const car = showcaseCar(id, ups, colour);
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
      clear(spin);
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
    const car = showcaseCar(id, ups, colour);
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
