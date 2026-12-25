/**
 * Bağımsız arka plan worker süreci. Üretimde web sunucusundan ayrı ve gerektiğinde
 * birden fazla kopya halinde çalıştırılır (INLINE_WORKER=false).
 */
import { registerAllJobs } from "../src/lib/job-handlers";
import { processNext } from "../src/lib/jobs";

registerAllJobs();
let stopping = false;
process.on("SIGINT", () => (stopping = true));
process.on("SIGTERM", () => (stopping = true));

async function main() {
  console.log("[worker] başlatıldı");
  while (!stopping) {
    const did = await processNext().catch((e) => {
      console.error(e);
      return false;
    });
    if (!did) await new Promise((r) => setTimeout(r, 1000));
  }
  process.exit(0);
}
main();
