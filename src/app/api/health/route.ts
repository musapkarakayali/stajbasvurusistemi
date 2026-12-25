import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    const queued = await db.job.count({ where: { status: "QUEUED" } });
    return NextResponse.json({ status: "ok", db: "ok", queuedJobs: queued });
  } catch {
    return NextResponse.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
}
