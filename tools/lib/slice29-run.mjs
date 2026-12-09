/* Runs slice 29's braking lines alone (verify-endless section 17): the same functions the check calls. */
import { brakingChecks, behindReport } from "./slice29-check.mjs";
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
brakingChecks(check);
if (!process.argv.includes("--no-behind")) behindReport(check);
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
