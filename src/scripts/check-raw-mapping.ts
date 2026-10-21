import { loadMapping } from "../lib/raw";

const ids = await loadMapping();
let decreases = 0;
for (let i = 1; i < ids.length; i++) if (ids[i] < ids[i - 1]) decreases++;
console.log(`${ids.length} mapped, ${decreases} out of order`);
if (decreases > 0) process.exit(1);
