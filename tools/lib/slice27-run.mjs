/* Runs slice 27's horn lines alone (verify-endless section 15): the same function the check calls. */
import { hornChecks } from "./slice27-check.mjs";
let failed = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL:"} ${msg}`); if (!ok) failed++; };
await hornChecks(check);
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
