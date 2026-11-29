# Kalori — eşzamanlı geliştirme ve saatlik otomasyon devri

Bu dosya, bu sohbet ve mevcut **Kalori Güvenli Geliştirme** saatlik otomasyonunun çakışmadan çalışması içindir. Ana ürün belgesi [PRODUCT_BRIEF.md](PRODUCT_BRIEF.md), final kalite kapıları [RELEASE_GATES.md](RELEASE_GATES.md).

## Başlama ve devralma protokolü

1. Her çalışmada önce `git status --short`, `git log -3 --oneline`, yerel dal ve **canlı uzak `main` SHA** değerini oku. Daha önce bu belgede veya otomasyonda yazan SHA'yı tek gerçek kaynak sayma.
2. Kirli çalışma alanı varsa kullanıcıya ait veya başka oturumun değişiklikleri olabilir: bunların üzerine yazma, reset/checkout/force-push yapma. Ayrı görev dosyalarında çalış veya mevcut oturumun bitmesini bekle.
3. Uzak ve yerel kaynak farklıysa dosya değişikliğinin son tarihine değil **commit ilişkisine ve içerik farkına** bak. Önce testle doğrula, sonra dikkatli birleştir; eski çalışmayı sessizce düşürme.
4. Her turda bir veya birkaç gerçek hata/eksiklik için **test → kod onarımı → regresyon → commit** tamamla. Sadece analiz listesi üretme. Test araçlarının yokluğunu "geçti" olarak kaydetme.
5. Otomasyon tamamlanan turun commit kimliğini, düzeltme özetini, kalan kalite kapılarını ve güvenli kurtarma konumunu sonraki turun devrine taşır. Manuel sohbet de en güncel turu devralır; önceki sürüme dönmez.

## GitHub Actions yasağı ve güvenli yayın

- **Actions, workflow_dispatch, re-run, PR, otomatik Pages yayımlaması ve workflow dosyası değiştirme yok.** Bu kural kullanıcı iptal edene kadar geçerlidir.
- Uzak `main` değişmeden önce en yeni SHA'yı yeniden doğrula. Kodun tamamı otomatik testlerden geçmediyse GitHub'a yükleme; yarım veya çalışmayan ara sürüm bırakma.
- Repo erişimi yetkiliyse yalnız mevcut `main` için doğrulanmış fast-forward/lease güncellemesi yap; yeni branch'in `create` olayı otomatik iş akışı başlatabilir. Mevcut `.github/workflows/` tetikleyicilerini **her teslimde yeniden kontrol et**. Actions tetiklenme riski varsa dur ve yerel + kalıcı kurtarma paketiyle devam et.
- Kod yükleme sırasında Git kimlik doğrulaması yoksa güvenlik kısıtlarını aşma; mevcut yetkili GitHub bağlayıcısını değerlendir. Hiçbir aktarım kanalında erişim yoksa bunu açıkça bildir, source/bundle ile güvenli checkpoint bırak.

## Kalite odakları ve sınırlar

- Kalori/yiyecek/su ana modüller, **Takip** altında tansiyon ve adet isteğe bağlı alt modüllerdir. Beş alt menü korunur. Az dokunuş, küçük ekran ve erişilebilirlik önce gelir.
- USDA FNDDS + SR Legacy resmî kaynak verileri aynen korunur; yanlış/eksik besin değeri uydurulmaz. Çok çeşitli Türkçe sorguların USDA'daki özgün İngilizce adlara eşleşmesi kaynak kaydını değiştirmez.
- **v3 birleşik JSON yedeği** artık öğün/su/tansiyon/adet + profil/ölçüm, özel yiyecek ve günlük menü planlarını kapsar. v1 yalnız beslenme ve v2 sağlık yedekleri, içermedikleri bölümlerin üzerine yazmaz. Veri kaybı, depolama doluluğu ve bozuk kayıt durumları ayrıca test edilmeye devam edilmelidir.
- Yiyecek ekranı büyük çevrimdışı katalog için kategori ve birleştirilmiş listeyi kişisel veri değişene kadar önbellekte tutar. Profil/özel yiyecek/menü düzenlemeleri, diğer sekmede yapılmış daha yeni kayıtları fark edince sessizce üzerine yazmaz; kullanıcıyı sayfayı yeniden açmaya yönlendirir. 20.000 özel yiyecek sınırı kayıt sırasında korunur.
- Yiyecek aramasında **"2 yumurta", "2 adet yumurta", "1 bardak su", "su 250 ml"** gibi günlük porsiyon ifadeleri ürün adına karışmaz; sayıdan dolayı "%2 sütlü tatlı" gibi yanlış sonuç çıkmaz. Kaynak kayıtlarındaki gram/porsiyon değerlerini değiştirmeden kullanıcıya öğün miktarını ayrıca seçmesi gerektiği açıkça bildirilir. "Şişe su" kaynaklı şişe su kayıtlarına, "gazoz" kaynaklı genel alkolsüz içeceğe eşlenir; "salata" aramasında salatalık veya salata sosu öne çıkmaz. Tam tarifi bulunamayan "sucuk" veya "börek" için kalori uydurulmaz, öğüne adıyla bilinmeyen enerji kaydı ekleme yolu korunur. `tests/food-search.test.cjs`, `tests/usda-database.test.cjs` ve `tests/meal-builder-cross-screen.test.cjs` bunları doğrular.
- **Open Food Facts içecek temeli:** Kaynağın `energy-kcal_100g` son eki [OFF veri alanı tanımına](https://github.com/openfoodfacts/openfoodfacts-server/blob/main/html/data-fields.txt) göre 100 g **veya** 100 ml demektir; ambalaj miktarı (500 ml vb.) tek başına bu temeli doğrulamaz. Sıvılarda enerji sıfır **ve** mevcut makrolar sıfır olduğunda birimden bağımsız 0 kcal bilgisi `ml` miktarıyla kaydedilebilir; eksik makro otomatik 0'a çevrilmez. Enerjisi sıfır olmayan veya birbiriyle çelişen sıvı kayıtlarında kalori hesabı bloke kalır. Canlı Open Food Facts sorgusuyla eklenen sıfır kcal/makro çelişkili veya çikolata/bisküvi türünde açıkça şüpheli ürünler de (çevrimdışı ithalat gibi) kaydetmeden reddedilir. Kütüphane, detay, porsiyon ve öğün ekranları aynı kuralı uygular. `tests/food-quality.test.cjs`, `tests/food-discovery.test.cjs`, `tests/food-nutrition-ui-flow.test.cjs`, `tests/food-ui-flow.test.cjs` ve `tests/meal-builder-cross-screen.test.cjs` güvence sağlar.
- Ana günlük ve öğün geçmişi günlük **8 satırlık sayfalar** kullanır; geçmiş tarihi yerel takvim alanından seçilir. Ana ekran geçmiş özeti 7 kayıtlı güne sınırlıdır; sayfalama istatistikleri gereksiz yere yeniden hesaplamaz. `tests/journal-pagination.test.cjs` uzun geçmiş regresyonunu korur.
- **Kütüphaneden öğüne güvenli geçiş ve kompakt porsiyonlar:** 24 yiyecekli öğün seçicisi dışında kalan ancak `?foodId=...` ile doğrudan açılan kaynak kaydı mutlaka seçiciye eklenir; URL'deki geçerli gramaj korunur. Aynı adlı 42 USDA kayıtlı testte 42. ürünün gerçek kcal hesabıyla öğüne eklenebildiği doğrulandı. Besin ayrıntılarında 6 kaynak porsiyonu ilk görünümde listelenir; 7–16. porsiyonlar gizli açılır bölümde erişilebilir kalır; kaynakta bulunan hiçbir porsiyon silinmez. `tests/meal-builder-cross-screen.test.cjs` ve `tests/food-nutrition-ui-flow.test.cjs` test-first korumasıdır.
- **Öğün araması tüm sayfalara erişir:** 24 seçenekli alanın 25–250. eşleşmeleri de küçük Önceki/Sonraki denetimleriyle seçilebilir; ilk 6 hızlı seçim her sayfada o sayfanın kayıtlarıdır. Yeni arama ilk sayfaya döner, kaynak kütüphanesinden derin bağlantı seçimi korunur. 42 aynı adlı USDA kaydının sonuncusu hem sayfadan hem doğrudan bağlantıdan doğru kcal hesabıyla öğüne eklenebilir. Arama önerileri, seçim listesi ve derin bağlantıdaki OFF sıvı etiketleri aynı güvenlik kuralını kullanır: kalori temeli belirsiz içeceklerde `kcal/100 g` iddiası yoktur; çelişkisiz sıfır enerji ayrı gösterilir. `tests/meal-builder-cross-screen.test.cjs` doğrular.
- **Sağlık kayıt bütünlüğü:** Adet dönemlerinin tarih aralıkları (başlangıç/bitiş dahil) çakışıyorsa yeni kayıt veya düzenleme engellenir; bitişi belirtilmeyen dönemin yalnız başlangıç günü kesin kabul edilir, sonraki aylar bloke edilmez. Eski çakışmalı kayıtlara geriye dönük erişim/yedek geri yükleme devam eder; otomatik silme yoktur. Bir başka sekmede değişmiş/silinmiş tansiyon veya adet kaydı eski ekrandan düzenlenemez ya da silinemez; özgün kayıt korunur. Dönem geçmişi filtresinde aralıkla kesişen tarihler görünür; belirtilmemiş bitiş günleri "Devam ediyor" diye varsayılmaz. `tests/health-records.test.cjs` ve `tests/health-ui-flow.test.cjs` bu senaryoları kontrol eder.
- **Ara APK veya tekrar tekrar fiziksel telefon testi istenmez.** Dahili birim/entegrasyon/Android/erişilebilirlik testleri ve [son kabul kapıları](RELEASE_GATES.md) tamamlanmadan kullanıcıya APK verilip test görevi devredilmez. Sonunda tek final cihaz kabul turu vardır.
- iPhone testleri Android son kabulünden sonradır. Kullanıcıdan yeni onay istemeden kapsam dışına çıkma.

## Önerilen sonraki teknik açıklar

1. v3 birleşik yedeklemeyi otomatik Android/emülatör akışlarında, güç kesintisi ve depolama doluluğu senaryolarında daha geniş doğrulama; profil, yiyecek ve menü kaydetme ekranlarında veri kaybını regresyon testleriyle engelleme.
2. Android emülatör/gerçek Chrome otomasyon ortamında 320–430 px ve 200% yazı boyutuyla ekrana taşma, WebView ve çevrimdışı açılış denetimi. Araç yoksa dürüstçe açık bırak.
3. Türkçe yiyecek isimlerinin bilimsel kaynaklı eşleşmeleri ve Türkiye marka/tarif içeriklerinin lisanslı genişlemesi.
4. Uzun geçmiş, büyük arama kataloğu, kısmi JSON/depolama hatası ve yinelenen dokunma performans testleri.

Bu liste tamamlanmadan "her şey bitti" veya "fiziksel Android testleri geçti" denmez.
