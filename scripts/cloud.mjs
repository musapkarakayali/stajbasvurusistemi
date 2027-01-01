import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const mode = process.argv[2];
if (!["init","build","generate"].includes(mode)) throw Error("init | build | generate");
const url = new URL(process.env.DATABASE_URL);
if (!["postgres:", "postgresql:"].includes(url.protocol) || url.searchParams.get("schema") !== "staj_demo")
  throw Error("Ayrı staj_demo şeması olan PostgreSQL gerekli.");
if (process.env.DEMO_MODE !== "1" || (process.env.STAJ_DEMO_SCHEMA !== "staj_demo_v2" && !/^[!-~]{16,100}$/.test(process.env.DEMO_ACCESS_PASSWORD || "")))
  throw Error("DEMO_MODE=1 ve en az 16 karakterlik ASCII demo parolası gerekli.");
if (process.env.SMTP_HOST || process.env.WHATSAPP_CLOUD_TOKEN || process.env.TELEGRAM_BOT_TOKEN)
  throw Error("Dış gönderimleri kapatın.");
if (process.env.STAJ_DEMO_SCHEMA === "staj_demo_v2") {
  url.searchParams.set("schema", "staj_demo_v2");
  process.env.DATABASE_URL = url.href;
}
const schema = "prisma/cloud.prisma";
writeFileSync(schema,readFileSync("prisma/schema.prisma","utf8").replace('provider = "sqlite"', 'provider = "postgresql"').replace('provider = "prisma-client-js"', 'provider = "prisma-client-js"\n  binaryTargets = ["native", "rhel-openssl-3.0.x"]'));
const run = (bin,...args) => execFileSync(bin,args,{stdio:"inherit"});
run("prisma","generate","--schema",schema);
// Explicit one-time provisioning. Keep the DB password inside Vercel Secrets.
if (mode === "build" && process.env.STAJ_INITIALIZE === "empty-demo") {
  if (process.env.VERCEL_ENV !== "production" || url.port !== "5432" ||
      !url.hostname.endsWith(".pooler.supabase.com") || url.searchParams.get("sslmode") !== "require")
    throw Error("İlk kurulum için üretim ortamında Supabase Session Pooler gerekli.");
  run("prisma","db","push","--skip-generate","--schema",schema);
  run("tsx","prisma/seed.ts");
}
if(mode === "build") run("next","build");
if(mode === "init"){
  if(process.env.VERCEL || url.port === "6543") throw Error("Kurulumu yerelde doğrudan bağlantı veya session pooler ile çalıştırın.");
  run("prisma","db","push","--skip-generate","--schema",schema);
  run("tsx","prisma/seed.ts");
}
