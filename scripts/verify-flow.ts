import { importCivaFaq } from "../prisma/civa-faq";
import { generateReply } from "../src/lib/chat/engine";
import { firstStudents } from "../src/lib/fixtures/first-students";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { decideApplication, submitApplication, uploadDocument, requiredDocTypes } from "../src/lib/services/applications";
import { createInsuranceBatch, sendInsuranceBatch } from "../src/lib/services/insurance";
import { reuploadDiaryPage } from "../src/lib/services/diary";
import { transferToAdvisors } from "../src/lib/services/advisor";
async function main() {
  assert(process.env.DATABASE_URL?.includes("staj-flow-") && !process.env.SMTP_HOST);
  const where = { id: { startsWith: "civa-sss-" } };
  const drafts = await db.knowledgeDocument.findMany({ where });
  assert.equal(drafts.length, 8);
  for (const doc of drafts) {
    assert.equal(doc.isActive, false);
    assert.equal((await generateReply(doc.title)).outcome, "NO_ANSWER");
  }
  const variants = [
    ["muhur", "Zarfa kaşeyi kim basacak?"],
    ["muhur", "Sicil fişini öğrenci işleri mi mühürlüyor?"],
    ["fotograf", "telefonla çeksem tarayıcı şart mı"],
    ["fotograf", "evraklarin fotosunu yuklesem olur mu"],
    ["logo", "CamScanner filigranı sorun olur mu?"],
    ["logo", "Taranmış PDF’de uygulama logosu gözüküyor kabul edilir mi?"],
    ["zarf", "Zarfta sadece imza yeter mi?"],
    ["hafta", "Donem icinde haftada 2 gun staj yeter mi?"],
  ];
  for (const [, question] of variants) assert.equal((await generateReply(question)).outcome, "NO_ANSWER");
  await db.knowledgeDocument.updateMany({ where, data: { isActive: true } });
  for (const [slug, question] of variants) {
    const reply = await generateReply(question);
    const doc = drafts.find(d => d.id === "civa-sss-" + slug)!;
    assert.equal(reply.content, doc.content);
    assert.equal(reply.sources[0].title, doc.title);
    assert.equal(reply.sources[0].url, doc.sourceUrl);
  }
  assert.equal(await importCivaFaq(), 0);
  for (const doc of drafts) {
    const reply = await generateReply(doc.title.toLocaleUpperCase("tr-TR"));
    assert.equal(reply.content, doc.content);
    assert.equal(reply.sources[0].url, "https://staj.civa.gen.tr/bilgi");
  }
  await db.knowledgeDocument.updateMany({ where, data: { isActive: false } });
  for (const account of firstStudents) {
    const profile = await db.studentProfile.findUniqueOrThrow({
      where:{studentNo:account.no}, include:{user:true, _count:{select:{applications:true}}}
    });
    assert.equal(profile.user.email,account.email);
    assert.equal(profile.user.role,"STUDENT");
    assert.equal(profile._count.applications,0);
  }
  const chair = await db.user.findFirstOrThrow({where:{isCommissionChair:true}});
  const erasmus = drafts.find(d => d.id === "civa-sss-erasmus")!;
  const sample = "Komisyonun deneme yanıtı";
  const approved = await db.approvedAnswer.create({data:{
    question: erasmus.title, answer: sample, terms: "erasm eras staj zorun zoru", approvedById: chair.id,
  }});
  const alternate = "erasmus staji mecburi stajdan sayilir mi";
  for (const question of [alternate, "Erasmus stajımı saydırabilir miyim?", "Erasmus stajı ile zorunlu stajdan muaf olur muyum?"]) {
    const reply = await generateReply(question);
    assert.equal(reply.content, sample);
    assert.equal(reply.sources[0].kind, "APPROVED_ANSWER");
  }
  assert.notEqual((await generateReply("Zorunlu Erasmus stajı hibesi ne kadar?")).content, sample);
  await db.approvedAnswer.update({where:{id:approved.id},data:{isActive:false}});
  assert.equal((await generateReply(alternate)).outcome, "NO_ANSWER");
  const find = (status:string) => db.internshipApplication.findFirstOrThrow({where:{status},include:{student:true}});
  assert.equal((await requiredDocTypes(false)).length,2);
  assert.equal((await requiredDocTypes(true)).length,3);
  const draft = await find("DRAFT");
  await assert.rejects(submitApplication(draft.id,draft.student.userId),/Zorunlu belgeler/);
  const rev = await find("REVISION_REQUESTED");
  await assert.rejects(submitApplication(rev.id,rev.student.userId),/güncellenmedi/);
  const doc = await db.document.findFirstOrThrow({where:{applicationId:rev.id,status:"REVISION_REQUESTED"},include:{versions:true,type:true}});
  const old = doc.versions[0];
  await uploadDocument({appId:rev.id,userId:rev.student.userId,typeCode:doc.type.code,fileName:old.fileName,data:await storage.get(old.storageKey)});
  await submitApplication(rev.id,rev.student.userId);
  assert.equal((await db.internshipApplication.findUniqueOrThrow({where:{id:rev.id}})).status,"UNDER_REVIEW");
  assert.equal(await db.documentVersion.count({where:{documentId:doc.id}}),2);
  const decisions = await Promise.allSettled([1,2].map(()=>decideApplication({appId:rev.id,reviewerId:chair.id,decision:"APPROVED"})));
  assert.equal(decisions.filter(d=>d.status==="fulfilled").length,1);
  assert.equal(await db.applicationReview.count({where:{applicationId:rev.id,decision:"APPROVED"}}),1);
  const app = await find("APPROVED");
  const batch = await createInsuranceBatch([app.id],chair.id);
  await assert.rejects(sendInsuranceBatch(batch.id,chair.id,{recipient:"fail@example.invalid"}),/gönderilemedi/);
  const sends = await Promise.allSettled([1,2].map(()=>sendInsuranceBatch(batch.id,chair.id,{recipient:"demo@example.invalid"})));
  assert.equal(sends.filter(s=>s.status==="fulfilled").length,1);
  assert.equal(await db.emailLog.count({where:{relatedId:batch.id,status:"SIMULATED"}}),1);
  const diaryApp = await find("DIARY_REVISION");
  const pages = await db.diaryPage.findMany({where:{diary:{applicationId:diaryApp.id},status:{in:["UNREADABLE","REVISION_REQUESTED"]}},include:{versions:true}});
  assert.equal(pages.length,2);
  for (const page of pages) await reuploadDiaryPage(page.id,diaryApp.student.userId,diaryApp.studentId,"duzeltme.pdf",await storage.get(page.versions[0].storageKey));
  assert.equal((await db.internshipApplication.findUniqueOrThrow({where:{id:diaryApp.id}})).status,"DIARY_REVIEW");
  const done = await find("TRANSFERRED_TO_ADVISOR");
  await assert.rejects(transferToAdvisors([done.id],chair.id),/Mükerrer/);
  assert.equal(await db.job.count(),0);
  assert.equal(await db.documentCheck.count(),0);
  assert.equal(await db.applicationStatusHistory.count({where:{toStatus:{in:["AUTO_CHECKING","NEEDS_STUDENT_ACTION"]}}}),0);
  assert.equal(await db.internshipDiary.count({where:{aiStatus:{not:"SKIPPED"}}}),0);
  console.log("Manuel başvuru, düzeltme, sigorta, defter ve danışman senaryoları geçti.");
}
main().finally(()=>db.$disconnect());
