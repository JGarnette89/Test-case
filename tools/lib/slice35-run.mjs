/* Runs slice 35's lines alone (verify-three's last section): the same functions the check calls. `--horn` runs the horn's part only. */
import { lightChecks, hornRuns } from "./slice35-check.mjs";
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
if (process.argv.includes("--horn")) await hornRuns(check); else await lightChecks(check);
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
