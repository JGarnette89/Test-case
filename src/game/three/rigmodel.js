/* =====================================================================
   THE BLENDER RIG, LOADED (Jay, 14 December: "Model the truck"). Browser only: Game.jsx imports this file on demand, so the checks that run actors.js in node never load it,
   and there the rig is drawn from boxes as before. The model (models/rig.glb, made by tools/blender/build_rig.py, which also writes its bytes as models/rig.glb.js) is parsed from memory,
   so the game needs no extra file or fetch. One load per page; `pickRigModel(on)` is the car choice's switch ("Truck look").
   ===================================================================== */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import RIG_B64 from "./models/rig.glb.js";
import { setRigModel, setRigModelOn } from "./actors.js";

let loading = null;

/* the model's bytes, from the base64 the Blender script writes beside the .glb */
function bytesOf(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/* The two templates, each sized from its own bounds ([length, height, width] in three's axes: +x forward, +y up, +z across), so actors.js scales a clone to the pose's own size. */
export function loadRigModel() {
  loading ??= new Promise((resolve, reject) => {
    new GLTFLoader().parse(bytesOf(RIG_B64), "", (gltf) => {
      const out = {};
      for (const name of ["rigcab", "trailer"]) {
        const node = gltf.scene.getObjectByName(name);
        if (!node) continue;
        node.removeFromParent();
        node.position.set(0, 0, 0);
        const size = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3());
        node.userData.size = [size.x, size.y, size.z];
        out[name] = node;
      }
      resolve(out.rigcab && out.trailer ? out : null);
    }, reject);
  });
  return loading;
}

/* The switch: on draws the Blender rig once it has loaded (the boxes until then), off draws the boxes. */
export function pickRigModel(on) {
  setRigModelOn(on);
  if (on) loadRigModel().then(setRigModel).catch(() => setRigModel(null));
}
