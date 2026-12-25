// Yalnızca GELİŞTİRME ortamı içindir: SQLite dev veritabanını ve yerel dosya deposunu siler.
import fs from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL || "file:./dev.db";
if (!url.startsWith("file:")) {
  console.error("reset-dev yalnızca SQLite geliştirme veritabanında çalışır. Üretim veritabanı silinmez.");
  process.exit(1);
}
const dbFile = path.resolve("prisma", url.replace("file:", ""));
for (const f of [dbFile, `${dbFile}-journal`]) fs.rmSync(f, { force: true });
fs.rmSync(path.resolve(process.env.STORAGE_DIR || "./storage"), { recursive: true, force: true });
console.log("Geliştirme veritabanı ve storage temizlendi.");
