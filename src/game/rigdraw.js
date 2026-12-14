/* =====================================================================
   THE RIG IN THE PICTURE (slice 34). Both looks draw the player from actorsOf's one entry; with the truck chosen that entry becomes the tractor (kind "rigcab", the cab's own size) and the
   trailer is drawn as its own entry right after it (kind "trailer", `trailer: true`, rig.js trailerPose at the same carried moment). Pure: no three, no React. The car's run is untouched.
   ===================================================================== */
import { carriedPlayer } from "../sim/drive.js";
import { trailerPose } from "../sim/rig.js";

export function withRigDrawn(all, me, carry, course) {
  if (!me?.body) return all;
  const i = all.findIndex((a) => a.player);
  if (i < 0) return all;
  const t = me.body.tractor, cab = { ...all[i], kind: "rigcab", length: t.length, width: t.width, height: t.height, shape: null };
  const tp = trailerPose(carriedPlayer(me, carry), course);
  const trailer = { id: `${me.id}~trailer`, n: -1, x: tp.x, y: tp.y, z: tp.z ?? 0, heading: tp.heading, kind: "trailer", trailer: true, length: tp.length, width: tp.width, height: tp.height,
    colour: "#f2f2ee", stripe: all[i].colour ?? null, brakeLamp: cab.brakeLamp, blinker: cab.blinker, reversing: cab.reversing };
  return [...all.slice(0, i), cab, trailer, ...all.slice(i + 1)];
}
