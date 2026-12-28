/* A CAR'S NUMBERS AS A PERSON READS THEM (the garage, the shop, the menu): top speed, 0-100, the stop from 100 and the grip, all from the car the run drives. Pure. */
import { carIn } from "./cars.js";
import { G } from "./upgrades.js";
import { onTires } from "./tires.js";
import { stopDistance, T_REACT } from "./lowcam.js";

const stopCache = new Map();
/* Metres from 100 km/h to a stop at full brake (lowcam.js stopDistance, less its reaction run) [D: the stepped sim]. */
export const stopFrom100 = (car) => { const k = `${car.id}:${car.brake}`; let d = stopCache.get(k); if (d == null) { d = stopDistance(car, 100 / 3.6) - (100 / 3.6) * T_REACT; stopCache.set(k, d); } return d; };
/* On a clear road, on the tires fitted (cars.js carIn). */
export const statsOf = (own) => { const c = carIn(own); return { top: Math.round(c.topKmh), t100: c.t100, stop: stopFrom100(c), grip: c.grip / G }; };
/* Where a car stops from 100 on a set of tires in a weather, m. */
export const stopOnTires = (car, tires, weather) => stopFrom100(carIn(onTires({ ...car, tires: undefined }, tires), weather));
