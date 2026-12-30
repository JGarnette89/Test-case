# Car design: how the garage's cars are drawn

Jay, 22 December 2026: "Keep refining the models. Work to create a clear design philosophy that encompasses all the details that go into designing cars in real life. We do NOT want our models to look like shiny toys."

This is the guide every car in `tools/blender/hero_cars.py` is built and judged by. It follows the order a real design studio works in: proportion first, then the body's surfaces, then its graphics (glass and openings), then the face and tail, then details, then materials. A car that is wrong at an early step cannot be saved by a later one: a toy-like proportion with perfect lamps still reads as a toy.

Each car is drawn from a car that enthusiasts covet. Its proportions, stance and signature details say what it is. Its name, badges and exact shapes are never copied (cars.js; trademark).

Numbers below marked `[guide]` are the targets the builder and its check hold every car to; they are invented for Jay from how production cars are proportioned and can be tuned.

## 1. Why the samples looked like toys

1. **Proportion:** the bodies were tall and slab-sided, with small wheels sitting deep in shallow arches and a big gap above the tire. Toys are drawn chubby; real cars are low and wide, with wheels that fill their arches.
2. **Surfaces:** every edge was rounded the same amount, so the body read as inflated. Real cars mix soft surfaces with crisp lines: a sharp shoulder, a tucked sill, a hard edge round the glass.
3. **No construction:** no panel gaps, no door handles, no lamp internals, no grille mesh. Real cars are made of parts, and the seams show it.
4. **Materials:** one glossy coat on everything. Real cars have paint, satin black trim, matte rubber, tinted glass with a black frame, brushed or painted wheels; each reflects light differently.
5. **The camera:** a wide lens close to the car exaggerates the nearest corner, which is how toys are photographed. Cars are shown from farther back with a longer lens.
6. **Jelly** (Jay, 22 December: "modern design draws mostly hard angles. The jelly car looks like it belongs to CGI from 30 years ago"): the second samples were smoothed all over by a subdivision surface, so every panel swelled into the next and the wheel openings melted into the body. Modern cars are drawn with flat or gently curved panels that meet at hard lines. So the bodies are no longer smoothed: see section 3.

## 2. Proportion (the first and most important step)

- **Wheels are big and pushed to the corners.** The tire's diameter is about three quarters of the height from the ground to the shoulder line `[guide: 0.68 to 0.88]`. Overhangs are short; the front overhang is the shortest the car's layout allows.
- **The tire fills its arch.** The gap between the top of the tire and the arch lip is 2 to 5 cm `[guide]`. A big gap is the quickest way to make a car look like a toy.
- **The stance is low and wide.** Tires sit flush with the body's side, not tucked under it `[guide: tire face within 3 cm of the widest point of the arch]`. Ride height: about 12 to 15 cm of daylight under a sports car's sill, 9 to 11 cm under a supercar's `[guide]`.
- **Body and glass, two thirds and one third.** Seen from the side, the glass and roof are about a third of the height above the sill, the body two thirds `[guide: 0.28 to 0.40]`. A tall greenhouse reads as a van or a toy.
- **Layout shows in the dash-to-axle.** A front-engine, rear-drive car (muscle cars, the Supra, the GT-R) has a long distance from the front wheel to the base of the windscreen; a mid-engine car (Ford GT, F40, NSX) has its cab pushed forward and a long rear deck; a rear-engine car (the 911) has a short nose and the roof falling to the tail; a front-drive hatch (Golf, Civic) has a short hood and a tall, upright tail.
- **Height by type** `[guide, roof above the road]`: classic muscle and pony cars 128 to 134 cm; modern muscle cars 138 to 148; formal coupes 132 to 140; sports coupes 120 to 130; supercars 105 to 118; roadsters 110 to 125 to the windscreen's top; hatchbacks 136 to 145; sport sedans 134 to 142; rally sedans 140 to 146. Ride height (daylight under the sill): muscle cars 12 to 15 cm, coupes 13 to 17, sports cars and roadsters 11 to 15, supercars 9 to 11, hatchbacks 13 to 16, sport sedans 12 to 15, rally sedans 13 to 16.

## 3. The body's surfaces

**Hard surfaces.** A body is built from flat or gently curved panels that meet at crisp lines, never from one smoothed blob. Each cross-section has its own named lines: the rocker, the sill line, a lower door set in a little, the character line (the widest point), the shoulder, the belt edge, then the glass and the roof. Where two panels meet at more than 30 degrees the edge is hard, and the sill, character and belt lines are always hard; the renders give those edges a half-centimetre bevel so they catch a thin line of light, as a pressed steel edge does. Shading is smooth only within a panel.

- **Plan view:** the body is not a box from above. It narrows at both ends (the corners are rounded off), it is widest over the wheels (the haunches over the rear wheels of a rear-drive car are its strongest feature), and it pinches in at the doors (the "Coke bottle" of a '60s muscle car) where the type calls for it.
- **Section:** the side is not vertical. From the sill it leans out to the widest point, then turns in at the shoulder; the glass leans in further (the tumblehome). The sill tucks under, so the body casts a shadow line at the bottom.
- **Character lines:** one strong line along the side runs front to back unbroken, with the shoulder above it. Both are crisp. Never more than two lines on one side.
- **Highlights:** a car is designed by how light runs along it. Long, calm surfaces with one or two crisp breaks reflect long highlights; lumpy surfaces scatter them, which reads as cheap.
- **Arches:** an arch has a lip, a defined edge where the body turns in to the wheel well: a return about 2.5 cm wide standing a little proud of the side, with the dark well behind it. A flared arch (rally cars, widebodies) stands out from the side as its own volume.
- **No two lower bodies alike** (the main chat on the American eight, 23 December: their lower bodies and arches looked the same). Each car picks its own: the arch's shape (round; flattened on top, the eighties box cars; straight sides and a flat top, the wedge supercars), its flares (box flares with crisp edges, the rally coupes and box-flared sedans; round hips that swell into the shoulder, the roadsters and the rear-engine coupe), where the sill and the shoulder sit, cladding or a rubbing strip along the side, and on mid- and rear-engine cars fenders that stand above a sunken hood. The builder's sheets carry these as `arch`, `flare`, `sill`, `rocker_y`, `shoulder_y`, `shoulder_z`, `valley`, `strip` and `clad_to`.

## 4. Graphics: the glass and the openings

- **The daylight opening** (the side windows as one shape) is the car's signature from the side. Its top follows the roof, its bottom the beltline, and its rear corner says the era: a fast, sweeping C-pillar for a '60s fastback, a sharp kink for a BMW, a thick buttress for a Ford GT.
- **Pillars:** the A-pillar is thin and raked to the windscreen's angle; the B-pillar is blacked out on most cars; the C-pillar carries the body color and the car's character.
- **Glass is flush and dark,** with a black frame (the frit) round its edge. Glass that is painted body color, or a window that floats with no frame, reads as a toy.

## 5. Face and tail

- **Lamps have construction:** a housing, a reflector or projector inside, a clear lens over it. Round lamps sit in a chrome or black bezel; modern lamps are slim and have a daytime light strip.
- **Grilles have texture:** bars, mesh or a honeycomb, in a frame, set back from the body's surface so the opening has depth.
- **Bumpers are their own part,** with a split line to the body, and an intake or a valance below. Old cars have chrome bumpers; modern cars body-color ones with black lower intakes.
- **A licence plate recess** sits at the front and the back. It is part of a real car's face and its absence is noticed.

## 6. Details

- **Panel gaps:** thin dark lines at the doors (front and rear edge, and the window line), round the hood and the trunk lid. About 4 to 5 mm wide.
- **Door handles, the fuel filler door, the mirrors** (on a stalk, with a housing), **windscreen wipers, an antenna** on older cars.
- **Exhaust tips** finished as the car's era calls for: twin chrome tips on a muscle car, a centre pair on a supercar.
- **Under the car:** a dark underbody, never body color.

## 7. Wheels and tires

- **The tire's sidewall height says the era:** a 60-series tall sidewall on a '60s muscle car, 40 to 30-series on a modern sports car. The shoulder is rounded, the sidewall slightly bulged.
- **The rim has depth:** a dish or a barrel behind the spokes, spokes that stand off the barrel, a centre cap, lug nuts.
- **Behind the spokes:** a brake disc and a caliper are visible on any car newer than about 1990.
- Wheel finish by type: polished or chrome for muscle cars, painted silver or gunmetal for most, bronze or gold for some Japanese and rally cars.

## 8. Materials (the cure for "shiny toy")

- **Paint:** a real paint color (not a pure, saturated toy color) with a clear coat that reflects but is not mirror-like (since 26 December the game draws one: `three/gloss.js`, the sky over the car, darker along the horizon, soft at its edges, and by night the nearest street lamps). Metallic paints carry flake; solid paints do not.
- **Black trim:** satin, not glossy (window frames, B-pillars, grille frames, lower intakes).
- **Rubber:** matte, dark grey, never pure black.
- **Glass:** dark tinted, glossy, with the black frit at its edge.
- **Chrome:** only where the era used it, and in small amounts.
- **Lamps:** clear lenses over a reflector; tail lamps a deep red with structure.

## 9. How the car works: where parts attach

Jay, 22 December: "Make sure to think about how the car actually works when designing it, where do the upgrades attach to? Which visible parts may change (spoilers, customization)?"

A car is designed around its mechanicals. Where the engine sits decides the hood, the intakes and the exhaust; where the wheels are driven decides the stance; the brakes live inside the wheels; the aero bolts to the bumpers, the sills and the trunk lid. So every car is built with the same named MOUNTING POINTS, and every part that can change is built for those points, not for one car:

| Mount | Where it is on the car | What attaches there |
|---|---|---|
| `engine_top` | the hood over a front engine; the deck or the engine cover over a mid or rear engine | a hood bulge or scoop (Supercharger: the blower pokes through), hood vents (Race build), a clear engine cover on a mid-engine car |
| `intake_front` | the grille and the lower intake | an intercooler seen through the grille (Turbo kit), a bigger lower opening (Race build) |
| `intake_side` | behind the doors on a mid-engine car, the front fenders' vents on a front-engine one | larger side intakes or fender vents |
| `exhaust` | the rear valance | the tips: the stock ones, larger twin tips (Intake and exhaust), a centre race exit (Race build) |
| `hubs` | the four wheel centres | the wheels (customization), and behind them the brakes: discs and calipers grow with Sport pads, the Big brake kit and the race brakes |
| `stance` | the body's height over the wheels | lowered by Sway bars a little, Coilovers more, race suspension most; the wheels move out to fill the arches |
| `front_lip` | the bottom edge of the front bumper | a lip (Sway bars), a splitter (race aero) |
| `sills` | the bottom of the doors | side skirts (Coilovers and up) |
| `rear_deck` | the trunk lid, or the engine cover's back edge | a lip spoiler (stock on some cars), a ducktail, a wing on posts (race aero) |
| `rear_valance` | the bottom of the rear bumper | a diffuser (race aero) |

THE RULES FOR PARTS:
- **A part only shows where it would really be,** and only when it is true of the car (Jay, 7 December: "a part only shows when true"). A turbo cannot be seen from outside, so it shows through the grille as an intercooler and at the tail as a bigger exhaust.
- **Every part fits the car's own lines:** a wing's width follows the deck it sits on, a splitter follows the bumper's curve, a scoop sits on the hood's crown.
- **Parts stay inside the sim's 4.5 by 1.8 m car,** as the bodies do.
- **Stock parts are part of the car's identity** (the '69's cowl bulge and lip spoiler, the Ford GT's intakes) and are kept when no part replaces them.

THE ENGINE BAY (Jay, 22 December: "something to show where the turbo gets attached would be nice even if it's just for now a single engine for each of the different types"). Each engine type is built once (`tools/blender/hero_engines.py`) and each car names its own: inline 4, inline 6, V6, V8, V10, V12, flat 4, flat 6, and the twin-rotor rotary. Every engine is built the way the real one goes together: block and oil pan, a cylinder head and cam cover per bank, the intake (plenum, runners, a throttle body at the front) and the exhaust (a header pipe from each cylinder to a collector). Inside the bay, the floor, the inner fenders and strut towers, the firewall, and on a front-engine car the radiator.
- **Turbo:** it bolts to the exhaust collector, one per bank on a V or flat engine. A stock engine shows the bare flange there (brass, so it is easy to see). With the Turbo kit or the race engine, the turbo sits on it: the turbine on the hot side, the compressor beside it, an air filter, a charge pipe forward to the intercooler (seen through the grille on a front-engine car), and a downpipe.
- **Supercharger:** it sits on the intake: in the valley of a V or a flat engine, beside the head of an inline one. A Roots blower on its case, driven by a pulley at the front, with a scoop on top. On a front-engine car the scoop comes up through the hood.
- Round the engine, the parts every bay has: strut towers with their studs, the battery with its terminals, the fuse box, the coolant tank, the brake master cylinder at the firewall, and on a front-engine car the radiator.
- IN THE GAME (29 December): Build, Engine lifts the hood on the car's own engine, built in code (`src/game/three/enginebay.js`) from the same types, places and headers as the exhaust under it, dressed car by car (its covers, intake and colors: `DRESS`). A line points to the turbo or the supercharger, or to where one bolts on. `tools/verify-enginebay.mjs` holds that every engine fits under its closed hood and shows what is heard. Round it stands what a real bay is crowded with (`baydress.js`; Jay: "a little barren, can you fill it in?"): trays, steering, gearbox or axle shafts, looms, lines, bottles and boxes of the car's time (`ERA`: old, eighties and nineties, new), each put only where nothing else stands.
- With the hood (or a mid-engine car's engine cover) taken off, the garage can show the bay; the engine is not counted in the car's driving budget (section 11).

CUSTOMIZATION (later, on these same mounts): paint color and finish, wheel design and color, the spoiler or wing choice, stripes, and the ride height within what the suspension allows. Customization changes looks only; parts change both looks and numbers.

## 10. Showing the car

- The turntable and the renders use a longer lens from farther back (about 70 to 85 mm equivalent), at about eye height, so the car's proportions read true.
- A neutral grey floor that does not mirror the car, and soft, broad light that runs long highlights along the body.

## 11. The phone's budget

- The player's car: up to about 9,000 triangles `[guide]`, counted on the shapes the game draws (the renders' small bevel is not part of it). Traffic keeps the light models it has. The engine and its bay are drawn only in the garage, with the lid off, and are not counted here.
- Detail that the chase camera cannot see from behind and above (the underbody, the far side's inner arch) is spent sparingly.

## 12. Each car's sheet

Every car in `hero_cars.py` starts from a sheet, filled in before any detail is drawn:

1. The real car it is drawn from, and the three or four things a fan would recognize it by.
2. Layout (front, mid or rear engine; which wheels drive) and so its dash-to-axle.
3. Roof height, ride height, wheel and tire size, and the arch gap, against section 2's guide.
4. The side profile: roof line, beltline, sill line, and where the glass and pillars fall.
5. The plan view: where it is widest, where it pinches.
6. Its one character line.
7. Face and tail: lamp type, grille type, bumper era.
8. Its mounting points (section 9), and which stock parts sit on them.
9. Its details and its materials.

The check (`tools/verify-hero.mjs`, run on the measurements the builder writes, kept in `tools/blender/hero-measure.json`) holds every car, stock and with race parts, to section 2's numbers.
