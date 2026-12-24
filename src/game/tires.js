/* =====================================================================
   THE TIRES (Jay, 23 December, having driven the snow: "We could add tire options that would let a player specialize towards a certain road type. Summers grip better out of snow, but snow offers a large multiplier, all
   weather/seasons can split the difference"). Pure data and arithmetic, no React (tools/verify-tires.mjs).

   THREE KINDS. Every car comes on ALL-SEASONS: on a dry road the car as it always drove, and a slight gain in bad weather. SUMMER tires turn and stop much harder on a dry road and a little harder in rain, and lose a little in heavy
   rain and a lot in snow. WINTER tires take a large multiplier on snow and give a little away everywhere else. So a set suits a kind of road, and the exits say which roads those are (fitOf, on the side roads' card).
   REVISED 23 December: Jay, asked about the first numbers: "For summer I want more like +25% to dry grip and -30% on very poor roads. All season should benefit slightly from bad weather and provide no benefit to good weather." 

   ONE PLACE FOR THE GRIP: what each set makes of a weather is that weather's own row (conditions.js WEATHER `summer`, `all` and `winter`, multiples of what that weather leaves any car), and cars.js carIn multiplies the car by it (tireOn), so
   every car, every part and every weather gets it from there and no car needs its own. It is never more than the set holds on a dry road (onRoad): the tracks and the winter tires together don't make snow better than asphalt.
   THE SLIDE follows from the same number (endless.js snowSteer): how long the car's path trails its nose, and how hard loose snow tugs, over tireOn to the power SLIDE.

   A SET IS A PART (parts.js, slot "tires"): bought once in the parts shop, fits every car, on one car at a time. The all-seasons come with the car and are never bought: taking a set off puts them back.
   ===================================================================== */
import { weatherOf } from "./conditions.js";

export const STOCK_TIRES = "all";
export const TIRES = Object.freeze({
  summer: Object.freeze({ id: "summer", name: "Summer tires", short: "Summer", say: "Much more grip on dry roads, a little more in rain. Slide a lot on snow." }),
  all: Object.freeze({ id: "all", name: "All-season tires", short: "All-season", say: "Good on every road. Hold best in heavy rain." }),
  winter: Object.freeze({ id: "winter", name: "Winter tires", short: "Winter", say: "Hold and stop on snow. Give a little away everywhere else." }),
});
export const TIRE_IDS = Object.freeze(Object.keys(TIRES));
export const cleanTires = (t) => (TIRES[t] ? t : STOCK_TIRES);
export const tiresOf = (car) => cleanTires(car?.tires);

/* What a set makes of the grip in a weather (a name, or a row, also one that is a mix of two): a multiple of the grip that weather leaves. */
export const tireOn = (tires, weather = null) => weatherOf(weather)[cleanTires(tires)] ?? 1;
/* `share`, a dry road's grip or braking as the weather or the snow under the car leaves it, for a set of tires. */
export const onRoad = (tires, share, weather = null) => Math.min(share * tireOn(tires, weather), tireOn(tires, "clear"));
export const SLIDE = 1.5;   // [invented, for Jay]
/* How much of a weather's slide and tug a set has, on snow or in another weather that slides: under 1 for a set that holds there. */
export const slideOf = (tires, weather = "snow") => tireOn(tires, weather) ** -SLIDE;

/* A ROAD FOR THESE TIRES in a weather (a name or a row, as above): 1 where the set holds better than the all-seasons every car comes on, -1 where it holds worse, 0 for the all-seasons themselves. Read from the grip, so it can't say
   otherwise than the road does. REVISED 23 December: it went by snow or no snow, and in heavy rain the all-seasons now hold better than either set. */
export const fitOf = (tires, weather = null) => (cleanTires(tires) === STOCK_TIRES ? 0 : Math.sign(tireOn(tires, weather) - tireOn(STOCK_TIRES, weather)));

/* The car on a set of tires: on the all-seasons, the car itself. */
const memo = new WeakMap();
export function onTires(car, tires) {
  const t = cleanTires(tires);
  if (!car || t === STOCK_TIRES || car.rig) return car;
  let m = memo.get(car); if (!m) memo.set(car, (m = {}));
  return (m[t] ??= Object.freeze({ ...car, tires: t }));
}

/* THE COMPARISON (for testing, as drivetrain.js's is): the page opened with ?compare=tires offers each set on one dry road and one snow road (Game.jsx TireCompare). */
export const comparingTires = (search) => /[?&]compare=tires\b/.test(search ?? "");
