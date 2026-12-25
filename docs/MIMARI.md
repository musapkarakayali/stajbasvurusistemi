# Mimari ve işletim

Next.js 15, React 19 ve TypeScript aynı uygulama içinde çalışır. Sunucu eylemleri oturum ve rolü denetler. Öğrenci işlemleri kullanıcıya bağlı öğrenci profili üzerinden yürür. Prisma ve SQLite ilişkisel kayıtları, web kökü dışındaki storage dosya sürümlerini tutar. PDF sayfaları pdf-lib ile ayrılır. ExcelJS dosya üretir. Nodemailer demo iletiyi yerel dosyaya yazar.

```mermaid
flowchart LR
  U[Öğrenci ve personel] --> W[Next.js ve sunucu eylemleri]
  W --> A[Oturum ve rol denetimi]
  A --> C[Başvuru ve komisyon kararları]
  A --> P[Portal ve staj asistanı]
  P --> T[Takvim ve onaylı bilgi]
  C --> D[Defter ve sicil arşivi]
  C --> S[Sigorta Excel ve e-posta]
  D --> N[Staj onayı ve danışman listesi]
  C --> DB[(Prisma ve SQLite)]
  D --> DB
  N --> DB
  S --> DB
  T --> DB
  D --> F[Özel dosya deposu]
  C --> F
  S --> F
  N --> F
```

Belge yüklemeleri yalnızca teknik dosya denetimlerinden geçer. Başvuru alanları ve takvim kuralları ayrıca doğrulanır. Komisyon kararları belge durumları ve geçmişle aynı veritabanı işleminde kaydedilir. Dosya yazımı ayrı olduğundan yarıda kesilen yüklemeler için sahipsiz dosya taraması planlanmalıdır. Eski analiz kaynakları ve geçmiş kayıtlar korunur. Bu sürümde belge işçisi başlatılmaz.

## 100.000 kayıtlı kullanıcı hedefi

Bu kapasite test edilmedi. Önce dönem sonu eşzamanlı yükleme sayısı, sayfa boyutları, API p95 yanıt süresi ve Excel üretim süresi ölçülmeli. Hedef mimaride HTTPS yük dengeleyici birden çok uygulama kopyasına dağıtım yapar. Oturum ve veriler ortak PostgreSQL üzerinde, dosyalar kurumun erişim denetimli nesne deposunda tutulur. Geçiş ayrı şema ve veri taşıma provası gerektirir. Birden çok kurumdan önce tüm sorguların kurum ve bölüm kapsamı doğrulanmalıdır.

Redis ortak hız sınırları ve yayımlanmış içerik önbelleği için kullanılabilir. PDF ayırma, dışa aktarma ve bildirimler yük arttığında kuyrukla ayrılabilir. Gönderim sırasında süreç kesilirse SENDING durumundaki partiyi yeniden göndermeden önce sağlayıcı geçmişiyle karşılaştırın. Hatalı gönderim, kuyruk yaşı, disk doluluğu ve veritabanı bağlantıları izlenmelidir.

## Kurumsal kararlar ve yedekleme

17 rehber adımı, resmî yönerge, iş günü sayısı, tatiller, defter kriterleri ve saklama süresi kurum tarafından doğrulanmalı. Demo takvimi ve örnek 20 günlük süre bağlayıcı değildir. SMTP, mesajlaşma sağlayıcıları, çevrimiçi danışman tablosu, KVKK işleme koşulları ve erişim yetkileri canlıya geçmeden belirlenmelidir. OBS ve e-Devlet bağlantısı yoktur.

Yerelde yazmayı durdurun, SQLite tutarlı yedeğiyle storage dosyalarını aynı tarihli ayrı bir güvenli konuma alın. Geri yüklemeyi izole bir kopyada deneyin, dosya özetlerini ve sürüm ilişkilerini karşılaştırın. Üretimde veritabanı için zamana bağlı geri dönüş, nesne sürümleme, şifreli otomatik yedekler ve düzenli geri yükleme tatbikatı planlanmalıdır. Kurtarma hedeflerini kurum belirler.
