import { db } from "../src/lib/db";
import { termString } from "../src/lib/chat/text";

// 01.01.2027 tarihinde herkese açık SSS bölümünden özetlenen taslaklar.
// Başlık bir öğrenci sorusu, içerik kaynak bölümün yanıtıdır.
const drafts = [
  ["defter", "Staj defterimi nasıl ve ne zaman teslim etmeliyim?",
    "Defteri eksiksiz ve okunaklı biçimde tarayıp tek PDF olarak sisteme yükleyin. Fiziksel nüshayı talep edilirse teslim edin. Yaz stajında güz döneminin başlangıcından, dönem içi stajda ise stajın bitişinden itibaren 30 gün içinde teslim edin. Sicil fişinden önce defter teslimi beklenir."],
  ["zarf", "Sicil fişinin zarfında sadece imza olması yeterli mi?",
    "Yalnız imza yeterli değildir. Zarfın açılmadığını göstermek için işyeri, kapağın birleştiği yere mühür veya kaşe basmalıdır."],
  ["erasmus", "Erasmus stajım zorunlu staj yerine geçer mi?",
    "Önce Erasmus stajınızın ayrıntılarını komisyona iletin ve onay alın. Ardından staj defteri ve sicil fişi için olağan teslim sürecini izleyin."],
  ["logo", "Tarama uygulamasının logosu belgede kalabilir mi?",
    "Uygulamanın eklediği logo belgedeki bilgilerin okunmasını zorlaştırmadığı sürece kabul edilir."],
  ["fotograf", "Staj belgelerini taramak yerine fotoğrafını yükleyebilir miyim?",
    "Tarayıcı ya da kamera kullanabilirsiniz. Yüklediğiniz belgedeki tüm bilgiler net biçimde okunabilmelidir."],
  ["mezuniyet", "Mezuniyet için sadece stajım kaldı. Ne zaman yapabilirim?",
    "Diğer mezuniyet koşullarının tamamını sağladıysanız yılın herhangi bir döneminde staj yapabilirsiniz. Bunun için ders seçmeniz gerekmez."],
  ["muhur", "Staj sicil fişi zarfını kim mühürler?",
    "Zarfı kapatıp kaşe veya mühür basma görevi staj yaptığınız işyerine aittir. Öğrenci işleri bu işlemi yapmaz."],
  ["hafta", "Haftada iki boş günle dönem içinde staj yapabilir miyim?",
    "İki gün yeterli olmaz. Dönem devam ederken staj için her hafta en az üç gün ayırmanız gerekir."],
] as const;

export async function importCivaFaq() {
  return db.$transaction(async tx => {
    let added = 0;
    for (const [slug,title,content] of drafts) {
      const id = "civa-sss-" + slug;
      if (await tx.knowledgeDocument.findUnique({where:{id},select:{id:true}})) continue;
      await tx.knowledgeDocument.create({data:{
        id, title, content, kind:"FAQ", isActive:false, isPlaceholder:false,
        sourceUrl:"https://staj.civa.gen.tr/bilgi", version:"BAÜN Bilgisayar Müh. · erişim 01.01.2027",
        chunks:{create:{content,terms:termString(title+" "+content)}}
      }});
      added++;
    }
    if (added) await tx.auditLog.create({data:{action:"knowledge.importDrafts",entityType:"KnowledgeDocument",details:JSON.stringify({source:"https://staj.civa.gen.tr/bilgi",added})}});
    return added;
  });
}
