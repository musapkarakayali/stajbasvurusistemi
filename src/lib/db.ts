import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function demoConnection(): { datasourceUrl?: string } {
  if (process.env.DEMO_MODE !== "1" || process.env.STAJ_DEMO_SCHEMA !== "staj_demo_v2") return {};
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("schema", "staj_demo_v2");
  // Sunucusuz istekler bağlantıyı yalnızca işlem boyunca tutsun.
  // Şema kurulumu ve seed, session pooler üzerinden çalışmaya devam eder.
  if (process.env.VERCEL && process.env.NEXT_RUNTIME === "nodejs" && url.hostname.endsWith(".pooler.supabase.com")) {
    url.port = "6543";
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "1");
  }
  return { datasourceUrl: url.href };
}

export const db = globalForPrisma.prisma ?? new PrismaClient({ ...demoConnection(), log: ["error"] });

globalForPrisma.prisma = db;

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
