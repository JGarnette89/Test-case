/* THE GAS STATION'S FORECOURT (station.js has the rules and Jay's words), m along the side road it is on: paved from FROM to TO on its right, WIDE m past the last lane, opening and closing over TAPER; the car stops at STOP, IN m past the lane's
   edge, beside the pumps. On its own because the road's builder (sideroads.js) and the picture (three/gas.js) read it as well as the station. Every number [invented, for Jay]. */
export const YARD = Object.freeze({ FROM: 250, TO: 430, WIDE: 17, TAPER: 45, STOP: 352, IN: 5.6 });
/* Its pavement, as a road's shoulder has it (map/shoulder.js). */
export const yardPatch = Object.freeze({ side: "right", from: YARD.FROM, to: YARD.TO, width: YARD.WIDE, taper: YARD.TAPER });
