import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const dir = mkdtempSync(join(tmpdir(), "staj-flow-"));
const env = { ...process.env, DATABASE_URL: "file:" + join(dir, "test.db"), STORAGE_DIR: join(dir,"files"),
  SMTP_HOST:"", TELEGRAM_BOT_TOKEN:"", WHATSAPP_CLOUD_TOKEN:"", LLM_PROVIDER:"none" };
function run(tool,...args) {
  execFileSync(tool === "tsx" ? process.execPath : join("node_modules",".bin",tool), tool === "tsx" ? ["--import","tsx",...args] : args, {stdio:"inherit", env});
}
console.log("Geçici test dizini",dir);
writeFileSync(join(dir,"test.db"),"");
run("prisma","db","push","--skip-generate");
run("tsx","prisma/seed.ts");
run("tsx","scripts/verify-flow.ts");
