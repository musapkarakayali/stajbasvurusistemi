import { db, parseJson } from "../db";
import { storage } from "../storage";
import { readPdf, type ParsedPdf } from "../analysis/pdf-reader";
import { readExcel, type ParsedExcel } from "../analysis/excel-reader";
import { ocrPage } from "../analysis/ocr";
import { runRule, type CheckInput, type RuleDef } from "../analysis/checks";
import { loadCalendarContext } from "../calendar/service";
import { toKey } from "../calendar/engine";

const OCR_MIN_CONFIDENCE = 60;

export async function getFormVersions() {
  const rows = await db.portalResource.findMany({ where: { formCode: { not: null } } });
  const out: Record<string, { current: string; known: string[] }> = {};
  for (const r of rows) {
    const code = r.formCode!;
    out[code] ??= { current: "", known: [] };
    out[code].known.push(r.versionLabel);
    if (r.isCurrent && r.isActive) out[code].current = r.versionLabel;
  }
  return out;
}

/** PDF'i okur; metin katmanı olmayan sayfalarda yerel OCR dener. */
export async function parsePdfWithOcr(buf: Buffer) {
  const pdf = await readPdf(buf);
  const unreadablePages: number[] = [];
  const ocrPages: number[] = [];
  for (const page of pdf.pages) {
    if (page.lines.length > 0) continue;
    const ocr = await ocrPage(page);
    page.ocr = ocr;
    const text = ocr?.text.trim() ?? "";
    if (ocr && ocr.confidence >= OCR_MIN_CONFIDENCE && text.replace(/\s/g, "").length > 40) {
      page.lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      page.text = page.lines.join("\n");
      ocrPages.push(page.pageNo);
    } else {
      unreadablePages.push(page.pageNo);
    }
  }
  return { pdf, unreadablePages, ocrPages };
}

export async function analyzeDocumentVersion(versionId: string) {
  const version = await db.documentVersion.findUnique({
    where: { id: versionId },
    include: {
      document: {
        include: {
          type: true,
          application: { include: { student: { include: { user: true } }, type: true, company: true } },
        },
      },
    },
  });
  if (!version) return;
  await db.documentVersion.update({ where: { id: versionId }, data: { analysisStatus: "RUNNING" } });
  const doc = version.document;
  const app = doc.application;
  try {
    const buf = await storage.get(version.storageKey);
    let pdf: ParsedPdf | null = null;
    let excel: ParsedExcel | null = null;
    let parseError: string | null = null;
    let unreadablePages: number[] = [];
    let ocrPages: number[] = [];
    try {
      if (version.mimeType === "application/pdf") {
        const r = await parsePdfWithOcr(buf);
        pdf = r.pdf;
        unreadablePages = r.unreadablePages;
        ocrPages = r.ocrPages;
      } else if (version.mimeType.includes("spreadsheet")) {
        excel = await readExcel(buf);
      }
    } catch (e) {
      parseError = (e as Error).message;
    }

    const rules = await db.validationRule.findMany({ where: { documentTypeId: doc.typeId, isActive: true }, orderBy: { sortOrder: "asc" } });
    const input: CheckInput = {
      fileName: version.fileName,
      mimeType: version.mimeType,
      pdf,
      excel,
      parseError,
      unreadablePages,
      ocrPages,
      application: {
        fullName: `${app.student.user.firstName} ${app.student.user.lastName}`,
        studentNo: app.student.studentNo,
        tcKimlikNo: app.student.tcKimlikNo,
        startDate: app.startDate ? toKey(app.startDate) : null,
        endDate: app.endDate ? toKey(app.endDate) : null,
        includeSaturday: app.includeSaturday,
        requiredWorkDays: app.type?.requiredWorkDays ?? null,
        companyName: app.company?.name,
        iban: app.iban,
      },
      formVersions: await getFormVersions(),
      calendar: await loadCalendarContext(),
    };

    const results = rules.map((rule) => {
      const def: RuleDef = { id: rule.id, code: rule.code, name: rule.name, checker: rule.checker, params: parseJson(rule.params, {}), severity: rule.severity, studentMessage: rule.studentMessage };
      // Dosya açılamadıysa yalnızca biçim kuralı anlamlıdır
      const out = parseError && rule.checker !== "file.format" ? { result: "NOT_CHECKED" as const, message: "Dosya açılamadığı için kontrol edilemedi." } : runRule(def, input);
      return { rule, out };
    });

    await db.$transaction([
      db.documentCheck.deleteMany({ where: { versionId } }),
      db.documentCheck.createMany({
        data: results.map(({ rule, out }) => ({
          versionId,
          ruleId: rule.id,
          ruleCode: rule.code,
          ruleName: rule.name,
          result: out.result,
          severity: rule.severity,
          message: out.message,
          page: out.page ?? null,
          details: out.details ? JSON.stringify(out.details) : null,
        })),
      }),
      db.documentVersion.update({
        where: { id: versionId },
        data: {
          analysisStatus: "DONE",
          analyzedAt: new Date(),
          analysisError: null,
          pageCount: pdf?.pageCount ?? null,
          extractedText: pdf ? pdf.pages.map((p) => `--- Sayfa ${p.pageNo} ---\n${p.text}`).join("\n").slice(0, 20000) : excel ? JSON.stringify(excel.rows.slice(0, 3)) : null,
        },
      }),
      db.document.update({ where: { id: doc.id }, data: { status: doc.status === "ACCEPTED" ? "ACCEPTED" : "CHECKED" } }),
    ]);
  } catch (e) {
    await db.documentVersion.update({ where: { id: versionId }, data: { analysisStatus: "ERROR", analysisError: (e as Error).message } });
    throw e;
  }
}
