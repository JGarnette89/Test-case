/* Runs slice 30's low-camera lines alone (verify-endless section 18): the same functions the check calls. */
import { lowCamChecks } from "./slice30-check.mjs";
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
await lowCamChecks(check, { quick: process.argv.includes("--quick") });
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
