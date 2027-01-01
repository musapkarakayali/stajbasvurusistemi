"use server";

import { redirect } from "next/navigation";
import { allowExamples } from "@/lib/fixtures/first-students";
import { addWorkDays, toKey } from "@/lib/calendar/engine";
import { completionOf, loadApplicationFull } from "@/lib/services/applications";
import { db } from "@/lib/db";
import { requireStudent } from "@/lib/auth";
import { AppError, runAction, type ActionResult } from "@/lib/errors";
import { fileFromForm } from "@/lib/storage";
import { audit } from "@/lib/audit";
import { isValidIban, isValidPhone, isValidTcKimlik, normalizePhone } from "@/lib/validators";
import { loadCalendarContext } from "@/lib/calendar/service";
import { validateInternshipDates } from "@/lib/calendar/engine";
import { submitApplication, transition, uploadDocument } from "@/lib/services/applications";
import { reuploadDiaryPage, uploadDiary } from "@/lib/services/diary";

type R = Promise<ActionResult<unknown>>;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Başvurunun oturumdaki öğrenciye ait olduğunu sunucuda doğrular. */
async function ownApplication(appId: string) {
  const user = await requireStudent();
  const app = await db.internshipApplication.findUnique({ where: { id: appId }, include: { company: true, type: true } });
  if (!app || app.studentId !== user.studentProfileId) throw new AppError("Başvuru bulunamadı.", 404);
  return { user, app };
}

export async function saveProfileAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requireStudent();
    const phone = str(f, "phone");
    const tc = str(f, "tcKimlikNo");
    const birth = str(f, "birthDate");
    const classYear = Number(str(f, "classYear")) || null;
    if (phone && !isValidPhone(phone)) throw new AppError("Telefon numarası geçerli biçimde değil (örn. 0532 123 45 67).");
    if (tc && !isValidTcKimlik(tc)) throw new AppError("T.C. kimlik numarası biçim kontrolünden geçemedi.");
    if (classYear && (classYear < 1 || classYear > 6)) throw new AppError("Sınıf 1–6 arasında olmalıdır.");
    await db.user.update({ where: { id: user.id }, data: { phone: phone ? normalizePhone(phone) : null } });
    await db.studentProfile.update({
      where: { id: user.studentProfileId },
      data: { tcKimlikNo: tc || null, birthDate: birth ? new Date(birth + "T00:00:00Z") : null, classYear },
    });
    await audit(user.id, "profile.update", "StudentProfile", user.studentProfileId);
  }, "Profil bilgileriniz kaydedildi.");
}

export async function createApplicationAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requireStudent();
    const typeId = str(f, "typeId");
    const periodId = str(f, "periodId") || null;
    const isPaid = str(f, "isPaid") === "1";
    const type = await db.internshipType.findFirst({ where: { id: typeId, isActive: true } });
    if (!type) throw new AppError("Lütfen staj türünü seçiniz.");
    const period = periodId ? await db.internshipPeriod.findFirst({where:{id:periodId,isActive:true}}) : null;
    if (periodId && !period) throw new AppError("Aktif bir dönem seçin.");
    const example = str(f, "example") === "1";
    if (example && !allowExamples(user.email,user.studentNo)) throw new AppError("Bu seçenek demo hesaplarıyla sınırlı.",403);
    const sample = example ? await exampleData(period, type.requiredWorkDays, isPaid) : {};
    const app = await db.$transaction(async tx => {
      const open = await tx.internshipApplication.findFirst({
        where: { studentId: user.studentProfileId, typeId, status: { notIn: ["REJECTED", "TRANSFERRED_TO_ADVISOR"] } },
      });
      if (open) throw new AppError(`${type.name} için devam eden bir başvurunuz var. Başvurularım ekranından devam edin.`);
      return tx.internshipApplication.create({data:{
        student: {connect:{id:user.studentProfileId}}, type:{connect:{id:typeId}},
        ...(period ? {period:{connect:{id:period.id}}} : {}), isPaid, ...sample,
        statusHistory:{create:{toStatus:"DRAFT",actorId:user.id,note:"Başvuru oluşturuldu"}},
      }});
    });
    await audit(user.id, "application.create", "InternshipApplication", app.id);
    redirect(`/ogrenci/basvuru/${app.id}`);
  }, "Başvuru taslağı oluşturuldu.");
}

export async function saveApplicationAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const { user, app } = await ownApplication(str(f, "appId"));
    if (!["DRAFT", "NEEDS_STUDENT_ACTION"].includes(app.status)) throw new AppError("Başvuru bilgileri bu aşamada değiştirilemez.");
    const isPaid = str(f, "isPaid") === "1";
    const iban = str(f, "iban").replace(/\s/g, "").toUpperCase();
    const companyPhone = str(f, "companyPhone");
    const contactPhone = str(f, "contactPhone");
    if (isPaid && iban && !isValidIban(iban)) throw new AppError("IBAN geçerli değil (TR ile başlayan 26 karakter, kontrol basamağı tutmalı).");
    if (companyPhone && !isValidPhone(companyPhone)) throw new AppError("Firma telefonu geçerli biçimde değil.");
    if (contactPhone && !isValidPhone(contactPhone)) throw new AppError("İlgili kişi telefonu geçerli biçimde değil.");
    if (app.isPaid && !isPaid) {
      const fee = await db.document.findFirst({ where: { applicationId: app.id, type: { code: "FEE_FORM" } } });
      if (fee) await db.document.delete({ where: { id: fee.id } });
    }
    const employeeCount = Number(str(f, "employeeCount")) || null;
    const companyData = {
      name: str(f, "companyName"),
      address: str(f, "companyAddress") || null,
      city: str(f, "companyCity") || null,
      phone: companyPhone ? normalizePhone(companyPhone) : null,
      email: str(f, "companyEmail") || null,
      contactPerson: str(f, "contactPerson") || null,
      contactPhone: contactPhone ? normalizePhone(contactPhone) : null,
      taxNumber: str(f, "taxNumber") || null,
      taxOffice: str(f, "taxOffice") || null,
      employeeCount,
    };
    let companyId = app.companyId;
    if (companyData.name) {
      if (companyId) await db.company.update({ where: { id: companyId }, data: companyData });
      else companyId = (await db.company.create({ data: companyData })).id;
    }
    const start = str(f, "startDate") || null;
    const end = str(f, "endDate") || null;
    const includeSaturday = str(f, "includeSaturday") === "1";
    const typeId = str(f, "typeId") || app.typeId;
    const type = typeId ? await db.internshipType.findUnique({ where: { id: typeId } }) : null;
    const ctx = await loadCalendarContext();
    const v = validateInternshipDates({ start, end, includeSaturday, requiredWorkDays: type?.requiredWorkDays }, ctx);
    await db.internshipApplication.update({
      where: { id: app.id },
      data: {
        typeId,
        companyId,
        isPaid,
        bankName: isPaid ? str(f, "bankName") || null : null,
        iban: isPaid ? iban || null : null,
        startDate: start ? new Date(start + "T00:00:00Z") : null,
        endDate: end ? new Date(end + "T00:00:00Z") : null,
        includeSaturday,
        workDays: v.workDays,
      },
    });
    await audit(user.id, "application.update", "InternshipApplication", app.id);
    const errors = v.issues.filter((i) => i.level === "error" && i.code !== "DATE_MISSING");
    if (errors.length) return { ok: true as const, message: `Bilgiler kaydedildi, ancak tarihlerde düzeltilmesi gereken sorunlar var:\n${errors.map((e) => `• ${e.message}`).join("\n")}` };
  }, "Bilgiler kaydedildi.");
}

export async function uploadDocumentAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const { user, app } = await ownApplication(str(f, "appId"));
    const file = await fileFromForm(f, "file");
    if (!file) throw new AppError("Lütfen bir dosya seçiniz.");
    await uploadDocument({ appId: app.id, typeCode: str(f, "typeCode"), fileName: file.name, data: file.data, userId: user.id });
  }, "Belge yüklendi.");
}

export async function submitApplicationAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const { user, app } = await ownApplication(str(f, "appId"));
    await submitApplication(app.id, user.id);
  }, "Başvurunuz komisyona iletildi.");
}


export async function backToDraftAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const { user, app } = await ownApplication(str(f, "appId"));
    if (app.status !== "NEEDS_STUDENT_ACTION") throw new AppError("Başvuru bu aşamada düzenlemeye alınamaz.");
    await transition(app.id, "DRAFT", user.id, "Öğrenci düzenlemek için taslağa aldı");
  }, "Başvuru yeniden düzenlemeye açıldı.");
}

export async function uploadExtraAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requireStudent();
    const req = await db.extraDocumentRequest.findUnique({ where: { id: str(f, "requestId") }, include: { application: true } });
    if (!req || req.application.studentId !== user.studentProfileId) throw new AppError("Talep bulunamadı.", 404);
    if (req.status !== "OPEN") throw new AppError("Bu talep artık açık değil.");
    const file = await fileFromForm(f, "file");
    if (!file) throw new AppError("Lütfen bir dosya seçiniz.");
    const { doc } = await uploadDocument({ appId: req.applicationId, typeCode: "EXTRA", fileName: file.name, data: file.data, userId: user.id, label: req.title });
    await db.extraDocumentRequest.update({ where: { id: req.id }, data: { status: "FULFILLED", documentId: doc.id, fulfilledAt: new Date() } });
  }, "Ek belge yüklendi.");
}

export async function uploadDiaryAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const { user, app } = await ownApplication(str(f, "appId"));
    const file = await fileFromForm(f, "file");
    if (!file) throw new AppError("Lütfen defterinizin PDF dosyasını seçiniz.");
    await uploadDiary(app.id, user.id, file.name, file.data);
  }, "Defteriniz yüklendi ve sayfalara ayrıldı. Komisyon incelemesi bekleniyor.");
}

export async function reuploadDiaryPageAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requireStudent();
    const file = await fileFromForm(f, "file");
    if (!file) throw new AppError("Lütfen düzeltilmiş sayfanın PDF dosyasını seçiniz.");
    const r = await reuploadDiaryPage(str(f, "pageId"), user.id, user.studentProfileId, file.name, file.data);
    if (r.remaining === 0) return { ok: true as const, message: "Tüm düzeltmeler yüklendi; defteriniz yeniden komisyon incelemesine gönderildi." };
  }, "Sayfa yeniden yüklendi.");
}

async function exampleData(period: {startDate:Date;endDate:Date} | null, days:number|null, paid:boolean) {
  if (!period || !days) throw new AppError("Örnek için süresi tanımlı bir staj türü ve aktif dönem seçin.");
  const ctx = await loadCalendarContext();
  const start = addWorkDays(toKey(period.startDate),1,ctx);
  const end = start && addWorkDays(start,days,ctx);
  if (!start || !end || end > toKey(period.endDate)) throw new AppError("Bu dönem için örnek tarih oluşturulamadı.");
  const {fakeIban} = await import("@/lib/fixtures/scenario");
  return {
    startDate:new Date(start), endDate:new Date(end), workDays:days,
    bankName:paid ? "Demo Bankası" : null, iban:paid ? fakeIban(9901) : null,
    company:{create:{
      name:"Örnek Kıyı Su Ürünleri", city:"İzmir", address:"Demo Mahallesi, Örnek Sokak No 1, İzmir",
      phone:"02320000000", email:"firma@example.invalid", contactPerson:"Demo Yetkilisi",
      contactPhone:"02320000000", employeeCount:25, taxNumber:paid ? "1234567890" : null,
      taxOffice:paid ? "Örnek Vergi Dairesi" : null,
    }}
  };
}

export async function exampleFilesAction(_:unknown, f:FormData): R {
  return runAction(async () => {
    const {user, app} = await ownApplication(str(f,"appId"));
    if (!allowExamples(user.email,user.studentNo) || app.status !== "DRAFT") throw new AppError("Yalnızca demo taslağında kullanılabilir.",403);
    const data = await loadApplicationFull(app.id);
    if (!data || !data.company || !data.startDate || !data.endDate || !data.type || !data.student.birthDate ||
        (await completionOf(data)).missingInfo.length) throw new AppError("Önce profil, firma ve tarih bilgilerini kaydet.");
    const {buildApplicationForm,buildFeeForm} = await import("@/lib/fixtures/pdf");
    const {buildStudentExcel,keyToTr} = await import("@/lib/fixtures/scenario");
    const c = data.company;
    const s = data.student;
    const person = {
      fullName: user.firstName+" "+user.lastName, studentNo:s.studentNo, tcKimlikNo:s.tcKimlikNo ?? "",
      phone:s.user.phone ?? "", email:user.email, department:"Su Ürünleri Mühendisliği / "+s.classYear,
      companyName:c.name, companyAddress:c.address ?? "", companyPhone:c.phone ?? "",
      startDate:keyToTr(toKey(data.startDate)), endDate:keyToTr(toKey(data.endDate)),
      workDays:String(data.workDays ?? ""), saturday:data.includeSaturday ? "Dahil" : "Değil",
      supervisor:c.contactPerson ?? "Demo Yetkilisi", supervisorTitle:"Su Ürünleri Mühendisi"
    } as const;
    const fee = {taxNumber:c.taxNumber ?? "", taxOffice:c.taxOffice ?? "", employeeCount:String(c.employeeCount ?? 25),
      bankName:data.bankName ?? "", iban:data.iban ?? ""};
    const files = [
      {typeCode:"APPLICATION_FORM",fileName:"demo-basvuru.pdf",build:()=>buildApplicationForm({person})},
      {typeCode:"INSURANCE_EXCEL",fileName:"demo-sigorta.xlsx",build:()=>buildStudentExcel({...person,...fee,
        birthDate:keyToTr(toKey(data.student.birthDate!)),internshipName:data.type!.name,isPaid:data.isPaid})},
    ];
    if (data.isPaid) files.push({typeCode:"FEE_FORM",fileName:"demo-ek2.pdf",build:()=>buildFeeForm({person,...fee,wage:"ÖRNEK"})});
    for (const file of files) {
      if (data.documents.some(d=>d.type.code===file.typeCode && d.currentVersionNo>0)) continue;
      await uploadDocument({appId:data.id,userId:user.id,typeCode:file.typeCode,fileName:file.fileName,data:await file.build()});
    }
  }, "Örnek belgeler eklendi. Dosyaları inceleyip başvurunu gönderebilirsin.");
}
