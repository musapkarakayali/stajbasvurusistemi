# Akıllı Staj Yönetim Sistemi

Su Ürünleri Fakültesi için sentetik verili yerel prototip. Öğrenci belgeleri, defter sayfaları ve sicil fişleri komisyon tarafından incelenir. Dosyalar OCR ya da dil modeline gönderilmez. Chatbot yayımlanmış bilgiler ve onaylı cevaplar üzerinden ayrı çalışır.

## Çalıştırma

Mevcut kurulumda `npm run dev` ile [giriş ekranını](http://localhost:3000/giris) açın. Aynı dizinde çalışan üretim sunucusunu geliştirme moduna geçmeden önce durdurun. Üretim derlemesini yerelde denemek için `npm run build` ve ardından `npm start` kullanın.

İlk kurulum için Node.js 22 veya daha yeni bir sürüm ve npm kullanın. Referans Excel dosyasını docs/referans altında tutun.

```sh
npm ci
cp -n .env.example .env
npm run setup
npm run dev
```

Kurulum mevcut dolu demo veritabanı varsa durur. `npm run db:reset` veritabanını ve storage altındaki bütün dosyaları siler. Normal kurulumda kullanmayın. Önceki otomatik kontrol sürümünden geçerken web ve worker süreçlerini durdurun. Veritabanı ve storage yedeğini proje dışında saklayın. `npm run db:manual` eski öğrenci uyarılarını taslağa, kontrol sırasında bekleyen gönderimleri komisyon sırasına taşır. Bu çalışma dizininde geçiş uygulandı. Önceki karar ve bildirimler geçmişte kalır.

## Demo hesapları

Ortak parola `Demo123!`. Bu hesapları ve örnek verileri canlı ortamda kullanmayın.

| Rol | E-posta | Deneme |
|---|---|---|
| İlk başvuru | ilk@ogr.demo.edu.tr | Sıfır başvuruyla başla |
| İlk başvuru | yeni@ogr.demo.edu.tr | Ücretsiz stajı dene |
| İlk başvuru | deneme@ogr.demo.edu.tr | Ücretli stajı dene |
| Öğrenci | hakan.demir@ogr.demo.edu.tr | Taslağı tamamlayın |
| Öğrenci | tolga.ay@ogr.demo.edu.tr | 3 ve 7. sayfaları ayrı PDF olarak düzeltin |
| Komisyon | komisyon@demo.edu.tr | Belgeleri karşılaştırın ve düzeltme isteyin |
| Danışman | danisman@demo.edu.tr | Atanmış öğrencilerin aktarımlarını inceleyin |
| Yönetici | admin@demo.edu.tr | Takvim, kullanıcı, ayarlar ve kayıtları inceleyin |

İlk kurulumda üç deneme hesabı başvurusuz gelir. Mevcut demo veritabanına bu hesapları eklemek için `npm run demo:students` kullanın. Bu komut eski kayıtları silmez. Giriş ekranındaki etiketler gerçek başvuru sayısına göre değişir.

Geliştirme modunda harici mesaj kanalları kapalıyken bu üç hesapta **Örnek firma ve tarihlerle başla** seçilebilir. Taslakta **Örnek belgeleri ekle** yalnızca eksik dosyaları üretir. Kayıtlı bilgileri sonradan değiştirirseniz ilgili dosyaları kendiniz güncelleyin. **Başvuruyu gönder** ile komisyona iletilir.

Ücretsiz başvuruda form ve Excel, ücretli başvuruda ayrıca Ek-2 gerekir. Öğrenci başvuruyu gönderdiğinde komisyon incelemesi başlar. Komisyon onayından sonra sigorta Excel dosyasını oluşturur, önizler ve gönderir. SMTP tanımlı değilken ileti yalnızca storage/outbox dizinine yazılır. İmzalı belge eklenince öğrenci defter yükleyebilir. Sicil fişi mühürlü zarfla teslim edilir ve komisyon arşivler. Defter ve sicil fişi tamamlanınca komisyon stajı onaylar. Danışman aktarımı ayrı dosya ve panel kaydı üretir. OBS notunu danışman girer.

## Kontroller

- `npm test` birim testlerini çalıştırır. Eski analiz yardımcılarının izole testleri de bu gruptadır.
- `npm run typecheck` ve `npm run build` tip ve üretim derlemesini doğrular.
- `npm run test:flow` geçici dizinde 23 sentetik başvuru oluşturur. Gerçek gönderimleri kapatır. Belge eksikleri, yeniden yükleme, eşzamanlı karar ve sigorta gönderimi, başarısız gönderimi yeniden deneme, sayfa düzeltmeleri ve mükerrer danışman aktarımı denetlenir. Analiz işi veya sonucu oluşursa test başarısız olur.

[Bileşenler ve canlıya geçiş koşulları](docs/MIMARI.md)
