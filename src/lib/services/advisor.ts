import { db } from "../db";
import { AppError } from "../errors";
import { audit } from "../audit";
import { notify } from "../notify";
import { getSetting, type ExportColumn } from "../settings";
import { newKey, storage } from "../storage";
import { buildCsv, buildXlsx, type Row } from "./excel";
import { transition } from "./applications";
import { formatTr } from "../calendar/engine";

/**
 * Danışman not aktarımı. Sigorta Excel'inden ayrı bir süreçtir.
 * Online Excel platformu (Google Sheets / OneDrive / SharePoint) henüz belirlenmediğinden
 * aktarım bir "sağlayıcı" arayüzü üzerinden yapılır. Varsayılan sağlayıcı dosya dışa aktarımıdır.
 */
export interface AdvisorSheetProvider {
  id: string;
  label: string;
  configured: boolean;
  append(rows: Row[], columns: ExportColumn[]): Promise<{ ok: boolean; error?: string }>;
}

const providers: Record<string, AdvisorSheetProvider> = {
  FILE_EXPORT: { id: "FILE_EXPORT", label: "Dosya dışa aktarımı (XLSX/CSV)", configured: true, append: async () => ({ ok: true }) },
  GOOGLE_SHEETS: { id: "GOOGLE_SHEETS", label: "Google Sheets (yapılandırılmadı)", configured: false, append: async () => ({ ok: false, error: "Google Sheets servis hesabı ve tablo kimliği tanımlı değil." }) },
  MS_GRAPH: { id: "MS_GRAPH", label: "OneDrive / SharePoint – Microsoft Graph (yapılandırılmadı)", configured: false, append: async () => ({ ok: false, error: "Microsoft Graph uygulama kaydı ve dosya kimliği tanımlı değil." }) },
};

export const advisorProviders = Object.values(providers);

const appInclude = { student: { include: { user: true, advisor: true } }, company: true } as const;

export async function advisorRowsFor(appIds: string[]) {
  const apps = await db.internshipApplication.findMany({ where: { id: { in: appIds } }, include: appInclude });
  return apps.map((a) => ({
    app: a,
    row: {
      firstName: a.student.user.firstName,
      lastName: a.student.user.lastName,
      studentNo: a.student.studentNo,
      startDate: a.startDate ? formatTr(a.startDate) : "",
      endDate: a.endDate ? formatTr(a.endDate) : "",
      companyName: a.company?.name ?? "",
    } as Row,
  }));
}

export async function transferToAdvisors(appIds: string[], userId: string) {
  if (!appIds.length) throw new AppError("En az bir öğrenci seçiniz.");
  const existing = await db.advisorTransferItem.findMany({ where: { applicationId: { in: appIds } }, include: { application: { include: { student: true } } } });
  if (existing.length) throw new AppError(`Mükerrer aktarım engellendi; şu öğrenciler zaten aktarılmış: ${existing.map((e) => e.application.student.studentNo).join(", ")}.`);
  const items = await advisorRowsFor(appIds);
  const wrong = items.filter((i) => i.app.status !== "INTERNSHIP_APPROVED");
  if (wrong.length || items.length !== appIds.length) throw new AppError("Yalnızca stajı onaylanmış öğrenciler aktarılabilir.");

  const providerId = await getSetting("advisor.provider");
  const provider = providers[providerId] ?? providers.FILE_EXPORT;
  const columns = await getSetting("advisor.columns");
  const rows = items.map((i) => i.row);
  const xlsx = await buildXlsx("Danışman Not Listesi", columns, rows);
  const fileName = `danisman-aktarim-${new Date().toISOString().slice(0, 10)}-${rows.length}.xlsx`;
  const key = newKey("exports/advisor", fileName);
  await storage.put(key, xlsx);
  const file = await db.exportFile.create({ data: { kind: "ADVISOR_XLSX", storageKey: key, fileName, createdById: userId } });
  const batch = await db.advisorTransferBatch.create({
    data: { createdById: userId, provider: provider.id, exportFileId: file.id, items: { create: items.map((i) => ({ applicationId: i.app.id, rowData: JSON.stringify(i.row) })) } },
  });
  return runAdvisorBatch(batch.id, userId);
}

export async function runAdvisorBatch(batchId: string, userId: string) {
  const batch = await db.advisorTransferBatch.findUniqueOrThrow({ where: { id: batchId }, include: { items: { include: { application: { include: { student: true } } } } } });
  if (batch.status === "DONE") throw new AppError("Bu aktarım zaten tamamlandı.");
  const provider = providers[batch.provider];
  if (!provider) throw new AppError("Aktarım sağlayıcısı bulunamadı.");
  const columns = await getSetting("advisor.columns");
  const rows = batch.items.map(i => JSON.parse(i.rowData));
  const claimed = await db.advisorTransferBatch.updateMany({
    where: { id: batch.id, status: { in: ["PENDING", "FAILED"] }, attempts: batch.attempts },
    data: { status: "SENDING" }
  });
  if (!claimed.count) throw new AppError("Aktarım işleniyor veya tamamlandı.");
  const res = await provider.append(rows, columns).catch(() => ({ok: false, error: "Sağlayıcı bağlantı hatası"}));
  await db.advisorTransferBatch.update({
    where: { id: batchId },
    data: { status: res.ok ? "DONE" : "FAILED", attempts: batch.attempts + 1, lastError: res.error ?? null, completedAt: res.ok ? new Date() : null },
  });
  await audit(userId, "advisor.transfer", "AdvisorTransferBatch", batchId, { ok: res.ok, provider: provider.id, count: batch.items.length });
  if (!res.ok) throw new AppError(`Aktarım başarısız: ${res.error} Kayıt saklandı; yeniden deneyebilirsiniz.`);
  for (const it of batch.items) {
    if (it.application.status !== "INTERNSHIP_APPROVED") continue;
    await transition(it.applicationId, "TRANSFERRED_TO_ADVISOR", userId, "Danışman listesine aktarıldı", { completedAt: new Date() });
    await notify(
      it.application.student.userId,
      "ADVISOR_TRANSFERRED",
      "Staj süreciniz tamamlandı",
      "Staj süreciniz staj komisyonu tarafından tamamlanmıştır. Danışmanınızın not girişi beklenmektedir.",
      `/ogrenci/basvuru/${it.applicationId}`,
    );
    if (it.application.student.advisorId) {
      await notify(it.application.student.advisorId, "ADVISOR_TRANSFERRED", "Not girişi bekleyen öğrenci", `${it.application.student.studentNo} numaralı öğrencinin stajı onaylandı; OBS not girişi bekleniyor.`, "/danisman");
    }
  }
  return batch;
}

export async function advisorCsv(rows: Row[]) {
  return buildCsv(await getSetting("advisor.columns"), rows);
}
