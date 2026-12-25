import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db, parseJson } from "@/lib/db";
import { advisorCsv } from "@/lib/services/advisor";
import { audit } from "@/lib/audit";
import type { Row } from "@/lib/services/excel";

/** Danışman aktarım partisinin CSV çıktısı (komisyon ve ilgili danışmanlar). */
export async function GET(_: Request, { params }: { params: Promise<{ batchId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  const { batchId } = await params;
  const batch = await db.advisorTransferBatch.findUnique({ where: { id: batchId }, include: { items: { include: { application: { include: { student: true } } } } } });
  if (!batch) return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  let items = batch.items;
  if (user.role === "ADVISOR") items = items.filter((i) => i.application.student.advisorId === user.id);
  else if (!can(user.role, "advisor.transfer") && !can(user.role, "application.viewAll")) return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  if (!items.length) return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  const csv = await advisorCsv(items.map((i) => parseJson<Row>(i.rowData, {})));
  await audit(user.id, "file.download", "AdvisorTransferBatch", batchId, { format: "csv" });
  return new NextResponse(new Uint8Array(csv), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="danisman-aktarim-${batch.createdAt.toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
