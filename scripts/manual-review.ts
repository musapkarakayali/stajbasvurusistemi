import { db } from "../src/lib/db";
import { chunkText } from "../src/lib/chat/knowledge";
import { termString } from "../src/lib/chat/text";

async function migrate() {
  await db.$transaction(async tx => {
    const apps = await tx.internshipApplication.findMany({where:{status:{in:["NEEDS_STUDENT_ACTION","AUTO_CHECKING"]}}});
    for(const app of apps) {
      const status = app.status === "AUTO_CHECKING" ? "UNDER_REVIEW" : "DRAFT";
      await tx.internshipApplication.update({where:{id:app.id,status:app.status},data:{status,aiResult:null}});
      await tx.applicationStatusHistory.create({data:{applicationId:app.id,fromStatus:app.status,toStatus:status,note: status==="DRAFT" ? "Komisyona iletmek için başvurunuzu gönderin." : "Komisyon incelemesine taşındı."}});
    }
    await tx.job.updateMany({where:{type:{in:["analyze-document","finalize-check","analyze-diary"]},status:{in:["QUEUED","RUNNING"]}},data:{status:"CANCELLED",finishedAt:new Date()}});
    await tx.document.updateMany({where:{status:{in:["CHECKED","CHECKING"]}},data:{status:"UPLOADED"}});
    await tx.internshipDiary.updateMany({where:{status:"ANALYZING"},data:{status:"IN_REVIEW",aiStatus:"SKIPPED"}});
    await tx.announcement.updateMany({where:{body:"Başvuru formunun yalnızca portaldaki güncel sürümü (2026.1) kabul edilmektedir. Eski formlar otomatik ön kontrolde işaretlenir."},data:{body:"Başvuru için portaldaki güncel formu kullanınız. Belgeleri staj komisyonu inceler."}});
    const docs=await tx.knowledgeDocument.findMany({where:{title:"Staj Süreci Bilgi Notu (görüşme notlarından derlenmiştir)",content:{contains:"Sistem imzayı algılayamazsa"}}});
    for (const doc of docs) {
      const content=doc.content.replace(/^Madde 7 – Başvuru formu, imza veya kaşe gibi alanlar otomatik ön kontrolden geçer\..*$/m,"Madde 7 – Başvuru belgelerini staj komisyonu inceler. Düzeltme istenirse yalnızca belirtilen belgeleri yeniden yükleyiniz.");
      await tx.knowledgeDocument.update({where:{id:doc.id},data:{content}});
      await tx.knowledgeChunk.deleteMany({where:{documentId:doc.id}});
      await tx.knowledgeChunk.createMany({data:chunkText(content).map(c=>({...c,documentId:doc.id,terms:termString([doc.title,c.ref,c.content].join(" "))}))});
    }
    await tx.auditLog.create({data:{action:"system.manualReview",details:JSON.stringify({applications:apps.length,documents:docs.length})}});
    console.log("Güncellenen başvuru",apps.length,"bilgi notu",docs.length);
  });
}
migrate().finally(()=>db.$disconnect());
