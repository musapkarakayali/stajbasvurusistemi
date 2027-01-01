import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function demoConnection(): { datasourceUrl?: string } {
  if (process.env.DEMO_MODE !== "1" || process.env.STAJ_DEMO_SCHEMA !== "staj_demo_v2") return {};
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("schema", "staj_demo_v2");
  return { datasourceUrl: url.href };
}

export const db = globalForPrisma.prisma ?? new PrismaClient({ ...demoConnection(), log: ["error"] });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
