/* Runs verify-rounds section 29 alone (slice 24): the same function the check calls. */
import { slice24Checks } from "./slice24-check.mjs";
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
await slice24Checks(check);
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
