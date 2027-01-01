import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, type SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { storage } from "@/lib/storage";
import { audit } from "@/lib/audit";

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv; charset=utf-8",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".eml": "message/rfc822",
};

type Resolved = { key: string; fileName: string; sensitive?: boolean } | null;

/** Öğrencinin kendi başvurusu mu, yoksa tüm başvuruları görebilen bir rol mü? */
const canSeeApplication = (u: SessionUser, studentId: string) => (u.role === "STUDENT" ? u.studentProfileId === studentId : can(u.role, "application.viewAll"));

async function resolve(kind: string, id: string, u: SessionUser): Promise<Resolved> {
  switch (kind) {
    case "version": {
      const v = await db.documentVersion.findUnique({ where: { id }, include: { document: { include: { application: true } } } });
      if (!v || !canSeeApplication(u, v.document.application.studentId)) return null;
      return { key: v.storageKey, fileName: v.fileName, sensitive: u.role !== "STUDENT" };
    }
    case "diarypage": {
      const v = await db.diaryPageVersion.findUnique({ where: { id }, include: { page: { include: { diary: { include: { application: true } } } } } });
      if (!v || !canSeeApplication(u, v.page.diary.application.studentId)) return null;
      return { key: v.storageKey, fileName: `defter-sayfa-${v.page.pageNo}-v${v.versionNo}.pdf` };
    }
    case "diary": {
      const d = await db.internshipDiary.findUnique({ where: { id }, include: { application: true } });
      if (!d || !canSeeApplication(u, d.application.studentId)) return null;
      return { key: d.originalKey, fileName: d.fileName };
    }
    case "sicil": {
      // Sicil fişi gizli değerlendirme belgesidir: öğrenci erişemez, yalnızca komisyon ve yönetici.
      if (!can(u.role, "sicil.view")) return null;
      const s = await db.personnelEvaluationForm.findUnique({ where: { id } });
      if (!s) return null;
      return { key: s.storageKey, fileName: s.fileName, sensitive: true };
    }
    case "portal": {
      const r = await db.portalResource.findUnique({ where: { id } });
      if (!r?.storageKey) return null;
      if (!r.isActive && !can(u.role, "content.manage")) return null;
      return { key: r.storageKey, fileName: r.fileName ?? `${r.title}.pdf` };
    }
    case "export": {
      if (!can(u.role, "application.viewAll")) return null;
      const f = await db.exportFile.findUnique({ where: { id } });
      if (!f) return null;
      return { key: f.storageKey, fileName: f.fileName, sensitive: true };
    }
    case "guide": {
      const g = await db.guideStep.findUnique({ where: { id } });
      if (!g?.imageKey) return null;
      return { key: g.imageKey, fileName: `rehber-adim-${g.stepNo}${path.extname(g.imageKey)}` };
    }
    default:
      return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  const { kind, id } = await params;
  const r = await resolve(kind, id, user);
  // Yetkisiz erişimde de 404 döner: kaydın varlığı bilgisi sızdırılmaz.
  if (!r) return NextResponse.json({ error: "Dosya bulunamadı veya erişim yetkiniz yok." }, { status: 404 });
  let data: Buffer;
  try {
    data = await storage.get(r.key);
  } catch {
    return NextResponse.json({ error: "Dosya depolamada bulunamadı." }, { status: 404 });
  }
  const download = req.nextUrl.searchParams.get("download") === "1";
  if (r.sensitive) await audit(user.id, download ? "file.download" : "file.view", kind, id);
  const ext = path.extname(r.fileName).toLowerCase() || path.extname(r.key).toLowerCase();
  if (kind === "version" && ext === ".xlsx" && req.nextUrl.searchParams.get("preview") === "sheet") {
    try {
      const { previewSheets } = await import("@/lib/services/excel");
      const sheets = await previewSheets(data);
      return NextResponse.json({sheets}, {headers:{"Cache-Control":"private, no-store"}});
    } catch {
      return NextResponse.json({error:"Excel açılamadı."},{status:422});
    }
  }
  const ascii = r.fileName.normalize("NFKD").replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Content-Length": String(data.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(r.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
