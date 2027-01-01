import { db } from "../src/lib/db";
import { termString } from "../src/lib/chat/text";

// Sadece demo komisyonunun daha önce onayladığı sentetik örnekler.
export async function demoAnswers(approvedById: string) {
  if (process.env.DEMO_MODE !== "1") return;
  await db.knowledgeDocument.updateMany({
    where: {id: { in: ["civa-sss-muhur", "civa-sss-logo", "civa-sss-fotograf"] }},
    data: {isActive:true},
  });
  const question = "Erasmus stajım zorunlu staj yerine geçer mi?";
  const answer = "Erasmus stajınızın zorunlu staj yerine sayılabilmesi için stajın içeriğini ve tarihlerini komisyona iletip uygunluk onayı isteyin. Otomatik olarak sayılacağını varsaymayın. Onay alırsanız staj defteri ve sicil fişi için normal teslim sürecini izleyin.";
  await db.approvedAnswer.create({data:{question, answer, approvedById, terms:termString(question+" "+answer)}});
}
