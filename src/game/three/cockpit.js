/* =====================================================================
   THE COCKPIT (game/dashcam.js; Jay, 20 December, after the first dashcam build: "I want more of a cockpit view with a dashcam filter on top I suppose. More interior").
   The inside of the car round the driver's eye, built in code: the dashboard and the gauges' hood with two dials, the steering wheel, the A-pillars, the roof's edge over the windshield, the mirror,
   and the hood in the car's own paint out to its nose. It is drawn with the scene, so the scene's light falls on it (dark at night, where the dials glow) and the dashcam's pass is laid over it.

   The group rides on the camera: every point is in the camera's own frame, metres from the driver's eye (x right, y up, -z ahead). The driver sits `side` m left of the car's middle, so the car's middle
   is at x = side. `reach` is the distance from the eye to the nose, `width` the car's. Only the dashcam asks for it, and only while the camera stands in the seat looking ahead (HighwayRun.js).
   Every number [invented, for Jay] unless marked.
   ===================================================================== */
import * as THREE from "three";

const TRIM = 0x1c1e22, DARK = 0x111214, WHEEL = 0x151618;

/* A bar from `a` to `b` (camera-frame points), `w` by `d` in section. */
function beam(a, b, w, d, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

/* The cockpit's parts for a car: { paint, reach, width, side }. */
export function buildCockpit({ paint = 0x8a8f99, reach = 2.55, width = 1.8, side = 0.37 }) {
  const g = new THREE.Group();
  const trim = new THREE.MeshStandardMaterial({ color: TRIM, roughness: 0.85, metalness: 0.05 });
  const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.9 });
  const wheelM = new THREE.MeshStandardMaterial({ color: WHEEL, roughness: 0.6, metalness: 0.1 });
  const hoodM = new THREE.MeshStandardMaterial({ color: paint, roughness: 0.35, metalness: 0.35 });
  const dial = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, emissive: 0xffb347, emissiveIntensity: 0.35, roughness: 0.5 });
  const half = width / 2 - 0.08, cx = side;

  /* the dashboard: its top 0.2 m under the eye, from 0.45 m ahead to the windshield's foot */
  const dash = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.3, 0.6), trim);
  dash.position.set(cx, -0.35, -0.75); g.add(dash);
  const lip = beam([cx - half, -0.2, -0.46], [cx + half, -0.2, -0.46], 0.05, 0.05, dark); g.add(lip);
  /* the gauges' hood in front of the driver, and two dials under it */
  const hoodBox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.22), dark);
  hoodBox.position.set(0, -0.16, -0.6); g.add(hoodBox);
  for (const x of [-0.1, 0.1]) {
    const d = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 28), dial);
    d.position.set(x, -0.215, -0.495); d.rotation.x = -0.25; g.add(d);
  }
  /* the steering wheel, tilted back toward the driver, with its hub and three spokes */
  const wheel = new THREE.Group();
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 10, 40), wheelM));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 20), wheelM);
  hub.rotation.x = Math.PI / 2; wheel.add(hub);
  for (const a of [0, Math.PI, -Math.PI / 2]) wheel.add(beam([0, 0, 0], [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], 0.035, 0.02, wheelM));
  wheel.position.set(0, -0.36, -0.48); wheel.rotation.x = -0.4; g.add(wheel);
  const column = beam([0, -0.38, -0.5], [0, -0.48, -0.8], 0.06, 0.06, dark); g.add(column);
  /* the A-pillars, from the windshield's foot to the roof, and the roof's edge between them */
  for (const s of [-1, 1]) g.add(beam([cx + s * half, -0.2, -1.02], [cx + s * (half - 0.12), 0.27, -0.4], 0.09, 0.07, dark));
  g.add(beam([cx - half + 0.1, 0.28, -0.38], [cx + half - 0.1, 0.28, -0.38], 0.12, 0.05, trim));
  /* the mirror, hung from the roof in the car's middle */
  g.add(beam([cx, 0.27, -0.42], [cx, 0.2, -0.46], 0.02, 0.02, dark));
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.03), dark);
  mirror.position.set(cx, 0.18, -0.47); g.add(mirror);
  /* the hood, in the car's paint, from the windshield's foot to the nose, falling toward it */
  g.add(beam([cx, -0.24, -1.05], [cx, -0.34, -Math.max(1.35, reach)], half * 2 - 0.1, 0.03, hoodM));   // a bar's width lies across the car and its depth turns up: a flat panel

  g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; for (const m of [].concat(o.material)) m.fog = false; } });
  g.matrixAutoUpdate = false;
  return { group: g, dial, dispose() { g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); for (const m of [trim, dark, wheelM, hoodM, dial]) m.dispose(); } };
}

/* One stage's cockpit: built when first asked, again when the car changes; each frame laid on the camera, or hidden. */
export function newCockpit(scene) {
  let made = null, key = "";
  return {
    update(camera, spec, night) {
      if (!spec) { if (made) made.group.visible = false; return; }
      const k = `${spec.paint}|${spec.reach}|${spec.width}|${spec.side}`;
      if (k !== key) { if (made) { scene.remove(made.group); made.dispose(); } made = buildCockpit(spec); scene.add(made.group); key = k; }
      made.group.visible = true;
      made.group.matrix.copy(camera.matrixWorld); made.group.matrixWorldNeedsUpdate = true;   // the render's own updateMatrixWorld carries it to the parts
      made.dial.emissiveIntensity = night ? 0.9 : 0.35;   // the dials glow at night
    },
    dispose() { if (made) { scene.remove(made.group); made.dispose(); } made = null; },
  };
}
