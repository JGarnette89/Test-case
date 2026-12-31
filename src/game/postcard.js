/* =====================================================================
   THE PHOTO UNDER THE MOOSE (stopplay.js; Jay, 31 December 2026: something to do at each of the travel center's screens): the picture the game has just drawn, cut to what stands clear of the page's panel, with the place's name, the car's and the
   date under it. Taken in the same tick as the frame it is of, while the 3D canvas still holds it. Nothing is stored or sent: it is shown, and a long press keeps it, as with any picture on a phone.
   ===================================================================== */
import { cropOf } from "./stopplay.js";

const WIDE = 1080, EDGE = 28, FOOT = 170;   // px of the picture [invented, for Jay]
/* `gl`: the 3D canvas; `size`: the screen it fills, px; `car`: its name; `day`: a Date. A JPEG as a data: address, or null where the browser will not make one. */
export function postcard(gl, size, { car, paint, day = new Date() }, doc = document) {
  const c = cropOf(size.w, size.h), k = gl.width / size.w, w = WIDE - 2 * EDGE, h = Math.round((w * c.h) / c.w), out = doc.createElement("canvas"); out.width = WIDE; out.height = h + EDGE + FOOT;
  const x = out.getContext("2d"); if (!x) return null;
  x.fillStyle = "#f4efe4"; x.fillRect(0, 0, out.width, out.height); x.imageSmoothingEnabled = false; x.drawImage(gl, c.x * k, c.y * k, c.w * k, c.h * k, EDGE, EDGE, w, h);
  const y = h + EDGE; x.fillStyle = paint; x.fillRect(EDGE, y, w, 10); x.textBaseline = "middle"; x.fillStyle = "#7e1712"; x.textAlign = "left"; x.font = "800 74px Archivo, system-ui, sans-serif"; x.fillText("MONTE'S", EDGE + 4, y + 92);
  x.fillStyle = "#2a2620"; x.textAlign = "right"; x.font = "700 38px Archivo, system-ui, sans-serif"; x.fillText(car, WIDE - EDGE - 4, y + 70); x.font = "500 32px Archivo, system-ui, sans-serif"; x.fillText(day.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }), WIDE - EDGE - 4, y + 116);
  try { return out.toDataURL("image/jpeg", 0.9); } catch { return null; }
}
