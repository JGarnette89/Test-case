/* =====================================================================
   WHO IS OUT LOOKING FOR A RACE TONIGHT (tonight.js; Jay, 31 December 2026: "In an ideal outcome, the player just wants to play the game like people want to play 2k and will stick around to see what is new"; 1 January, asked whether to
   build a nightly rival, road and job at the pumps: "Build them"). One a night, somebody of the player's own size: each is out for cars of one TIER, and drives at a pace of their own, as everybody in the climb does (climb.js), so a faster
   car meets other people. `m`: how far they like to race. They stay on the board until they are beaten, and then the next one comes.
   Kept apart from tonight.js so that climb.js can read their paint. Names, cars and every number [invented, for Jay]. Pure data.
   ===================================================================== */
const R = (id, name, tier, car, paint, kmh, m, line) => Object.freeze({ id, name, tier, car, paint, kmh, m, line });
/* By the top speed of the player's car, km/h: up to each. */
export const TIERS = Object.freeze([200, 290, Infinity]);
export const tierOf = (topKmh) => TIERS.findIndex((t) => topKmh <= t);
export const NIGHTLY = Object.freeze([
  R("dot", "Dot", 0, "citycar", "#ffd6e8", 138, 1000, "Small car, short sprint"),
  R("rudy", "Rudy", 0, "wagon", "#3fa7a0", 142, 2000, "Took the family wagon again"),
  R("pilar", "Pilar", 0, "estate", "#f08a3c", 145, 3000, "Never lifts on a long one"),
  R("sunny", "Sunny", 0, "miata", "#f4e04d", 148, 1000, "Roof down, whatever the weather"),
  R("kit", "Kit", 1, "rx7", "#e8432e", 148, 1000, "Gone in one kilometer"),
  R("imani", "Imani", 1, "quattro", "#f5f1e6", 148, 2000, "Counts every gap out loud"),
  R("bruno", "Bruno", 1, "stingray", "#2f6fe0", 144, 3000, "Long roads only"),
  R("lena", "Lena", 1, "widebody", "#9a6bff", 150, 2000, "Built it over one winter"),
  R("cass", "Cass", 2, "countach", "#f2f2f0", 178, 2000, "Loudest thing out here"),
  R("odell", "Odell", 2, "supra", "#ff8c1a", 184, 1000, "One pull and it's over"),
  R("mireille", "Mireille", 2, "airbrake", "#1fd0a3", 180, 3000, "Waves at you, then floors it"),
  R("tomas", "Tomas", 2, "hellcat", "#c4162a", 186, 2000, "Never seen in daylight"),
]);
