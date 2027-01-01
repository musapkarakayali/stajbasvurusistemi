# Staj demosu

Yalnızca sentetik veri kullanın. Paylaşılan hesaplarda herkes aynı değişiklikleri görür.
İlk erişimde kullanıcı adı `demo`, parola davetle ayrı iletilen erişim parolasıdır.
Ardından giriş ekranındaki hesap kartını seçip giriş yapın.

1. Öğrenci olarak boş bir hesap seçin. Yeni başvuruda örnek firma ve belgelerle ilerleyip başvuruyu gönderin. Öğrenci numarasını not edin.
2. Çıkış yapıp komisyon başkanı hesabına geçin. Başvurular ekranından öğrenciyi bulun, PDF ve Excel belgelerini inceleyip karar verin.
3. Aynı öğrenci hesabında bildirimleri ve durumu inceleyin. Asistana “Erasmus stajımı saydırabilir miyim?” diye sorun.
4. Danışman hesabında örnek aktarımları, yönetici hesabında kullanıcıları ve işlem kayıtlarını inceleyin.

Dış mesajlar simüle edilir. OBS'ye not yazılmaz. Demo yanıtları kurum kararı değildir.
Büyük dosyalar yerine hazır örnekleri kullanın. Vercel varsayılan istek sınırına takılmamak için her gönderimde toplam 4 MB altında kalın.

## Operatör

- Yerel SQLite geliştirmesinden ayrı bir çalışma kopyasında Node 22 ile `npm ci` çalıştırın.
- Sadece demo için ayrılan Supabase projesinde Data API'ye açılmayan `staj_demo` şemasını kullanın. Bağlantı adresine `?schema=staj_demo&sslmode=require&connection_limit=2` ekleyin. Parolayı URL kodlayın. İlk kurulumda Session pooler (5432) kullanın.
- Sunucu ortamına DATABASE_URL, DEMO_MODE=1 ve rastgele en az 16 karakterlik DEMO_ACCESS_PASSWORD tanımlayın. Bunları Git'e veya NEXT_PUBLIC değişkenlerine koymayın. Dış bildirim ve model ayarlarını boş bırakın.
- Boş veritabanında bir kez `npm run cloud:init` çalıştırın. Bu işlem tablo ve sentetik örnekleri oluşturur. Özel PDF, Excel ve e-posta örnekleri DemoFile tablosunda tutulur. Büyük ölçek için nesne depolamaya geçilmelidir.
- Vercel'de aynı değişkenleri yalnızca güvenilen dağıtıma ekleyin. Transaction pooler (6543) kullanılırsa URL'ye &pgbouncer=true ekleyin. vercel.json derlemede Prisma istemcisini üretir. Yeniden yayınlama veri kurulumunu tetiklemez.
- Erişim parolası olmadan /giris için 401 beklenir. Paylaşmadan önce ayrı tarayıcıda dört rolü ve belge indirmeyi deneyin. İnceleme bitince erişim parolasını değiştirip yeniden yayınlayın veya demoyu kapatın.

Yerel kurulum yerine bağlantı Vercel'de Secret olarak saklanıyorsa ilk boş Supabase şeması için yalnızca bir kez `vercel deploy --prod --build-env STAJ_INITIALIZE=empty-demo` kullanılabilir. Sonraki dağıtımlarda bu bayrağı kullanmayın. Başka bir ortamda kurulum yapmayın.
