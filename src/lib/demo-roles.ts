export const demoRoles = [
  ["STUDENT","Öğrenci","yeni@ogr.demo.edu.tr","Ada Deniz · Başvuru oluştur ve takip et"],
  ["COMMISSION","Komisyon","komisyon@demo.edu.tr","Evrakları incele ve başvuruya karar ver"],
  ["ADVISOR","Danışman","danisman@demo.edu.tr","Not girişi bekleyen öğrencileri görüntüle"],
  ["ADMIN","Yönetici","admin@demo.edu.tr","Kullanıcıları ve sistem ayarlarını yönet"],
  ["STUDENT","Duru Mercan","ilk@ogr.demo.edu.tr","Yeni başvuru"],
  ["STUDENT","Ege Kaya","deneme@ogr.demo.edu.tr","Onaylanan başvuru"],
  ["STUDENT","Elif Yılmaz","elif.yilmaz@ogr.demo.edu.tr","Komisyon incelemesi"],
  ["STUDENT","Hakan Demir","hakan.demir@ogr.demo.edu.tr","Taslak"],
  ["STUDENT","İrem Şen","irem.sen@ogr.demo.edu.tr","Staj defteri yükleme"],
  ["STUDENT","Tolga Ay","tolga.ay@ogr.demo.edu.tr","Sayfa düzeltme"],
] as const;
export const publicDemo = process.env.DEMO_MODE === "1" && process.env.STAJ_DEMO_SCHEMA === "staj_demo_v2";
