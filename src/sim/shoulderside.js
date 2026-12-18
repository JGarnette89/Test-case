/* =====================================================================
   THE SHOULDER BESIDE A CAR (map/shoulder.js has the patches and Jay's messages). Moved here from sim/drive.js, which re-exports it, so the
   traffic's own driving (skirt.js: a reckless driver skirting the shoulder) reads the same road the player drives on without importing
   drive.js. Pure.
   ===================================================================== */
import { shoulderAt } from "../map/shoulder.js";
import { interp } from "./graph.js";

export const NO_SHOULDER = Object.freeze({ left: 0, right: 0 });
/* The shoulder beside the car, each side: the patches of the road of the leg it is on, before or after the box, at its place along that road's centreline (graph.js approachAlong, exitAlong). */
export function shoulderOn(layout, path, s) {
  const out = s > path.clearAt, leg = layout.legs[out ? path.to : path.from];
  if (!leg?.shoulder?.length) return NO_SHOULDER;
  const lane = out ? leg.outLane : leg.inLane;
  if (!lane?.along) return NO_SHOULDER;
  return shoulderAt(leg.shoulder, interp(lane.at, lane.along, out ? path.laneOut.at0 + (s - path.clearAt) : path.laneIn.at0 + s));
}

