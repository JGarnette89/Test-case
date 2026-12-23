/* =====================================================================
   WHICH CHECKS GITHUB RUNS, AND HOW THEY ARE SHARED OUT (.github/workflows/play.yml and long-checks.yml). The choice is tools/affected.mjs's own, against main;
   this only splits it by the times in tools/check-times.json.

     node tools/ci-plan.mjs short    the quick checks this branch can break, as names on one line (every push)
     node tools/ci-plan.mjs long     the rest, as a JSON list of { name, checks, jobs }, one computer each (pull requests)
     --all                           every check, not only the ones the changes can break

   verify-rounds is added when Game.jsx changed, which affected.mjs misses (CLAUDE.md, Checks). It and verify-endless get a computer each: rounds needs about 7 GB.
   ===================================================================== */
import { readFileSync } from "node:fs";
import { checks, affected, changedFiles } from "./affected.mjs";

const SHORT = 90;                 // s, recorded: up to this a check runs on every push [instrument]; one with no time yet counts as short
const ALONE = ["verify-rounds", "verify-endless"];
const JOBS = 3;                   // checks at once on one of GitHub's computers (4 threads, 16 GB) [instrument]
const SHARE = 900, MOST = 6;      // s of work to aim for on each computer, and how many computers at most, so other branches and the deploy get theirs [instrument]

const mode = process.argv[2], all = process.argv.includes("--all");
if (!["short", "long"].includes(mode)) { console.error("usage: node tools/ci-plan.mjs short|long [--all]"); process.exit(2); }
const times = JSON.parse(readFileSync(new URL("./check-times.json", import.meta.url), "utf8"));
const changed = all ? [] : changedFiles();
const names = new Set((all ? checks() : affected(changed)).map((c) => c.name));
if (changed.includes("src/game/Game.jsx")) names.add("verify-rounds");
const isLong = (n) => ALONE.includes(n) || (times[n] ?? 0) > SHORT;

if (mode === "short") console.log([...names].filter((n) => !isLong(n)).join(" "));
else {
  const long = [...names].filter(isLong), rest = long.filter((n) => !ALONE.includes(n)).sort((a, b) => times[b] - times[a]);
  const n = Math.min(MOST, rest.length, Math.max(1, Math.ceil(rest.reduce((s, c) => s + times[c], 0) / JOBS / SHARE)));
  const bins = Array.from({ length: n }, () => ({ s: 0, checks: [] }));
  for (const c of rest) { const b = bins.reduce((x, y) => (y.s < x.s ? y : x)); b.checks.push(c); b.s += times[c]; }   // longest first, onto the computer with the least
  console.log(JSON.stringify([
    ...ALONE.filter((c) => names.has(c)).map((c) => ({ name: c.replace("verify-", ""), checks: c, jobs: 1 })),
    ...bins.map((b, i) => ({ name: `group ${i + 1}`, checks: b.checks.join(" "), jobs: JOBS })),
  ]));
}
