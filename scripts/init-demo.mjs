import fs from "node:fs";
import path from "node:path";
if (process.env.DATABASE_URL !== "file:./dev.db" || process.env.NODE_ENV === "production") throw Error("Kurulum yalnızca yerel demo içindir.");
const db = path.resolve("prisma/dev.db");
if (fs.existsSync(db) && fs.statSync(db).size) throw Error("Veritabanı zaten var. Başlatmak için npm run dev kullanın.");
fs.closeSync(fs.openSync(db,"a"));
