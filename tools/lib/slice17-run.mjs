/* Runs verify-rounds section 28 alone (slice 17): the same function the check calls, with its own reads. */
import { slice17Checks } from "./slice17-check.mjs";
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
await slice17Checks(check);
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
