# Kalori Android — yerel APK derleme

**On yedinci gerçek yerel derleme:** `python3 tools/verify_pre_apk.py --release` Python **73/73** ve bütün Node/DOM/JVM/Android Java davranış PASS; JDK17 Gradle8.9 `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` **18/18 executed BUILD SUCCESSFUL**, **28/28** kaynak→generated→merged byte-identical asset. APK üretilmedi, fiziksel Android/SAF/PDF/TalkBack kabulü yapılmadı.

**30 Kasım 2026, on yedinci test-first tur:** WebView renderer ayrıldıktan sonra `MainActivity.onPause/onResume` RuntimeException ile Activity çökmesin; gerçek Java davranış testi başarısız RED ile kanıtlandı, bağımsız korunmuş lifecycle çağrıları GREEN. Android altı eski `file://`→HTTPS köken göçünde silinen son 250 ml'nin açık boş geçmişten dirilmesi RED→GREEN engellendi; orijinal ham kayıt/SharedPreferences/SAF/altı v3 bölüm saklı. Browser sağlık PDF `about:blank` erken onload ile boş rapor bastırmaz. Offline `kalori-static-v61` yalnız canonical Kalori cache isimlerini temizler; `v00059` gibi başka kaynağa ait olabilecek cache korunur. Bütün Python/Node/DOM/JVM/Android Java davranış, gerçek JDK17 Gradle `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` 18 görev ve 28/28 byte source→generated→merged asset geçmeden teslim yok; fiziksel SAF/PDF/TalkBack/%200/dar ekran/emülatör/gerçek yükseltme ve güç kesintisi AÇIK, APK üretilmez.

**On altıncı taze gerçek yerel sonuç:** `tools/verify_pre_apk.py --release` Python 71/71 + tüm Node/DOM/JVM/Java davranış PASS; JDK17 Gradle 8.9 `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` **18/18 executed BUILD SUCCESSFUL**, **28/28** source→generated→merged byte-identical asset. Ara APK üretilmedi; fiziksel Android PDF/SAF/TalkBack kabulü yapılmadı.

**30 Kasım 2026, on altıncı test-first tur:** Gerçek Java davranış testi önce RED: eski ayrılmış sağlık PDF WebView `destroy()` RuntimeException atınca sonraki kullanıcı başlattığı PDF isteği engelleniyordu; artık eski renderer referansı bırakılır, kapanış hatası yeni raporu engellemez (GREEN). Android `file://`→HTTPS strict göçte `undoWater` ile silinmiş ölçülü 250 ml geçmişi kısa-uzun prefix kopyadan diriltilmez; ham kökenler korunur. V3 yedek, SAF, diğer sağlık/su kayıtları ve SharedPreferences değiştirilmez. `kalori-static-v60` HTML 200→manifest/PNG offline cache zehirlenmesini önler; AndroidX WebViewAssetLoader 1.12.1'in `.webmanifest` için `text/plain` MIME fallback'ı bytecode seviyesinde denetlenip otomatik testle korunur. Tüm Python/Node/DOM/JVM, gerçek JDK17 Gradle `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` 18 görev ve 28/28 source→generated→merged byte-identical asset PASS olmadan teslim yok. Fiziksel SAF/PDF/TalkBack/320–430px-%200/emülatör/gerçek köken yükseltmesi/güç kesintisi kabulü AÇIK. Ara APK, GitHub Actions, workflow, branch/PR/force yok.

**30 Kasım 2026, on beşinci test-first tur:** Renderer kapanışında `MainActivity.onDestroy()` WebView `stopLoading`, JS köprüsü kaldırma veya `destroy` RuntimeException verdiğinde kalan ana WebView ve hassas sağlık PDF WebView temizliği atlanmaz; referanslar önce bırakılır, her cleanup bağımsız korunur. Gerçek Java davranış RED→GREEN. Ortak kaynakta v3 marker tam-silinme/yanlış-hata ve kullanıcı öğünü yarışı, eski bilinmeyen bardak count çakışması, BP/adet JSON ek notu, USDA Türkçe kaynak araması, OFF sahte market stoku ve offline shell MIME zehirlenmesi `kalori-static-v59` onarıldı. Tüm Python/Node/DOM/JVM, JDK17 gerçek Gradle Java 18 görev ve 28/28 web asset geçmeden teslim yok, ara APK yok. Gerçek Android SAF/PDF/TalkBack/%200/dar ekran/emülatör/file→HTTPS/güç kesintisi kabulü AÇIK.

**30 Kasım 2026, on dördüncü test-first tur:** `MainActivity` sağlık PDF sayfasının `onPageFinished` `about:blank` veya farklı URL olayı gerçek rapordan önce boş/yanlış yazdırma başlatmaz; yalnız güvenilir `https://appassets.androidplatform.net/assets/print/` ve bir kez işlenir. Gerçek Java davranış RED→GREEN. Ortak kaynakta v2 altındaki kayıp v3 kişisel bölümler, eski file-origin journal notları, browser PDF iframe çift/yasaklanmış yazdırma, gerçek USDA Türkçe keşif, OFF JSON kaynak doğruluğu onarıldı; shell `kalori-static-v58`. Bütün Python/Node/DOM/JVM, JDK17 Gradle Java 18 görev ve 28/28 asset doğrulanmadan teslim yok, ara APK yok. Fiziksel Android SAF/PDF/TalkBack, 320–430px/%200, emülatör, gerçek file→HTTPS yükseltme ve güç kesintisi kabulü hâlâ AÇIK.

**30 Kasım 2026, on üçüncü test-first tur:** `MainActivity` sağlık PDF WebView aynı rapor için `onPageFinished` iki kez çağırsa da Android yazdırmayı yalnız bir kere başlatır; ayrı sonraki rapor normal çalışır. JDK17 gerçek Java davranış testi önce RED sonra GREEN. Ortak kaynakta v3 marker write-then-throw, eski file-origin farklı profil/menü çakışması, adet tarihi, gerçek USDA Türkçe keşfi, OFF TSV kaynak güvenliği onarıldı; offline shell `kalori-static-v57`. Bütün yerel Python/Node/DOM/JVM, gerçek JDK17 Gradle Java 18 görev ve 28/28 kaynak→generated→merged asset doğrulanmadan main teslimi yok, ara APK yok. Gerçek Android belge sağlayıcısı/SAF, PDF, TalkBack, %200/dar ekran, eski file→HTTPS göçü ve güç kesintisi kabulü hâlâ açık.

**30 Kasım 2026, on ikinci test-first tur:** Eski eksik kaynak klasöründen bağımsız, canlı GitHub `b382cbb…` tree'si birebir kurtarıldı. Native `MainActivity` Activity recreate sırasında bozuk `WEBVIEW_STATE` Bundle okuma veya `WebView.restoreState` RuntimeException verdiğinde çökmeden HTTPS güvenli başlangıcı açar; SharedPreferences, eski köken ham verileri ve altı bölümlü v3 yedek değişmez. Gerçek JDK17 Java davranış RED→GREEN testleri eklendi. Ortak web kaynakta v3 ara snapshot, derin legacy JSON, sağlık erişilebilir odak, USDA Türkçe keşif ve OFF TSV sütun güvenliği onarıldı; `kalori-static-v56`. Bütün Python/Node/DOM/Java davranış, gerçek Gradle Java **18 görev** ve **28/28** source→generated→merged asset geçmeden teslim yok; fiziksel Android/SAF/PDF/TalkBack/%200/göç/güç kesintisi kabulü hâlâ açık, ara APK yok.

**Gerçek yerel on ikinci tur sonucu:** 66/66 Python JDK17 (skip 0), bütün Node/DOM/JVM, Gradle 8.9 Java `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` 18/18 executed BUILD SUCCESSFUL ve 28/28 asset byte-eşit PASS. Bu sonuç fiziksel cihaz/SAF/PDF/TalkBack değildir.

**30 Kasım 2026, on birinci test-first devri:** Native `MainActivity.onSaveInstanceState` sırasında WebView renderer kapanıp `saveState()` hata atarsa Activity çökmez, eski kayıt/SharedPreferences/göç alanına dokunulmaz; gerçek JDK17 davranış testleriyle RED→GREEN onarıldı. Birleşik web kaynakta v3 yedek dışa aktarım geç gelen öğün kontrolü, legacy `file://` göçünde iç içe JSON anahtar sırası ile çift öğün, sağlık `Sil` onayı, kaynaklı USDA kuru meyve araması, OFF uzun `reportedStores` sahte market etiketi ve `kalori-static-v55` gelecekteki cache'i koruma düzeltildi. **65/65 Python**, tüm Node/DOM/Java davranış, gerçek JDK17 Gradle 8.9 `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` **18/18**, **28/28** kaynak→üretilmiş→birleşmiş byte-identical asset testleri doğrulanmadan teslim yok; ara APK üretilmez. Fiziksel Android renderer failure, SAF/PDF/TalkBack, dar ekran/%200, emülatör, file→HTTPS migration ve güç kesintisi gerçek kabulü hâlâ açık.

**30 Kasım 2026, onuncu testli güvenlik devri:** Android `MainActivity` SAF `RESULT_OK` durumunda `Intent`/URI boşsa yedek veya geri yükleme işlemini sessizce başarı sanmaz; Türkçe hata gösterir, callback ve özel yedek verisi bırakılır. Ortak web kaynakta v3 eski marker, öğün+su eşzamanlı yazım, sağlık TalkBack etiketleri, gerçek USDA Türkçe sebze araması, OFF makro kaynak doğrulaması ve `kalori-static-v54` offline CacheStorage hata koruması RED→GREEN düzeltildi. JDK17 ile **63/63 Python**, tüm Node/DOM/Android Java davranış testleri, **gerçek Gradle 8.9 `:app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks` 18/18 görev BUILD SUCCESSFUL** ve **28/28** kaynak→üretilmiş→birleşmiş web asset byte eşitliği geçti; APK üretilmedi. Fiziksel cihazda SAF, PDF, TalkBack, %200/dar ekran, file→HTTPS yükseltme, emülatör ve güç kesintisi henüz gerçek kabul testinden geçmedi.

Android uygulaması, aynı Türkçe web arayüzünü Android WebView içinde cihazda açar. Web dosyaları APK'ya kopyalanır; günlük verileri WebView'un yerel depolamasında kalır.

## Gereksinimler

- Java JDK 17
- Android SDK `platforms;android-35` ve `build-tools;35.0.0`
- Gradle 8.9
- AndroidX WebKit 1.12.1 bağımlılığı (yerel derlemede alınır)
- İnternet bağlantısı yalnızca ilk bağımlılık/SDK indirme adımlarında (ve barkod sorgusunda)

## Derleme

1. Android SDK'nın yolunu `ANDROID_HOME` ile belirtin.
2. Proje kökünden `gradle -p android assembleDebug` çalıştırın.
3. APK `android/app/build/outputs/apk/debug/app-debug.apk` yolunda oluşur.

Bu işlem **yereldir**. GitHub Actions kullanılmaz. APK'yı Android cihazınıza yüklemeden önce günlük/geri yükleme, gezinme ve internetli barkod aramasını test edin.

## Doğrulama

Proje kökünden `python tools/verify_pre_apk.py --release` komutuyla Python, Node.js ve Java 17 yüklüyse Java kaynak testlerini çalıştırın. Bu test paketi kendi başına APK derlemez.

Ara APK oluşturmadan Android Java kaynak derlemesi ve web asset denetimi için
`gradle -p android :app:mergeDebugAssets :app:compileDebugJavaWithJavac --rerun-tasks`
görevlerini kullanın. Kaynak→üretilmiş→birleşmiş **28 web asset dosyasının**
byte-birebir eşitliği ayrıca denetlenir. Bu derleme fiziksel cihaz/SAF/PDF,
TalkBack veya emülatör testi anlamına gelmez.

## Sınırlar

- `minSdk 26` (Android 8+), `targetSdk 35`; gerçek Android cihaz uyumluluğu henüz doğrulanmadı.
- 0.3.0 sürümünde ekranlar AndroidX `WebViewAssetLoader` ile `https://appassets.androidplatform.net/assets/` güvenli yerel kaynağından açılır; dosyalar yine APK içindedir ve temel ekranlar çevrimdışı çalışır.
- Ana odak kalori/günlüktür; **Takip** altında tansiyon ve adet kayıtları bulunur. Yiyecek sonuçları sayfalıdır, basit yazım hataları aranabilir ve kullanıcı isterse ayrı düğmeyle Open Food Facts üzerinden paketli ürün sorgular. Kullanıcı başlatmadıkça sorgu gönderilmez; internet araması için bağlantı gerekir.
- **Takip → Tansiyon takibi** bölümünden ölçümleri, **Takip → Adet takvimi** bölümünden dönemleri kaydedip düzeltebilir, silebilir ve geçmişe bakabilirsiniz. PDF düğmesi Android'in sistem yazdırma ekranını açar; hedef olarak **PDF olarak kaydet** seçin. Yazdırma WebView'ında JavaScript ve ağ erişimi kapalıdır.
- Sağlık takibi ayrı cihaz-içi depolama anahtarlarında tutulur; uygulamanın **birleşik v3 JSON yedeği** öğün/su, tansiyon, adet, profil, özel yiyecek ve kayıtlı menü planlarının **altı bölümünü de** kapsar. PDF çıktısı isteğe bağlı ayrıca alınabilir. Dışa aktarılan JSON ve PDF hassas kişisel veri içerir, güvenli saklayın. Uygulamayı kaldırmak veya uygulama verilerini temizlemek cihaz-içi kayıtları silebilir.
- Önceki 0.1.0 uygulamasının `file://` depolama anahtarları ilk açılışta yalnızca yeni anahtarda veri yoksa aktarılmaya çalışılır. Eski veriler otomatik olarak silinmez.
- Eski WebView kökeninden HTTPS'e aktarım sırasında depolama yazıp sonra hata atarsa kısmen yazılmış yeni anahtarlar güvenli şekilde geri alınır; başka sekmenin güncellediği hedef satırı silmeden göç tamamlandı işareti durdurulur. Bu JDK/JS negatif kaynak testlerinden geçti; fiziksel cihaz göçü kabulü hâlâ açıktır.
- Open Food Facts internetli sorgu ve mobil ağ senaryoları fiziksel cihazda ayrıca test edilmelidir.
- Android belge seçicisi izin/güvenlik hatasıyla açılamazsa dosya içe alma ve JSON yedek dışa aktarma güvenle iptal edilip yeniden denenebilir; bekleyen özel yedek baytları tutulmaz. Bu davranış gerçek Java kaynak testinden geçmiştir, fiziksel Android SAF sağlayıcısında henüz kabul edilmemiştir.
- Android Activity kapanıp yok edildiğinde daha önce JavaScript köprüsünden UI kuyruğuna giren yedekleme/PDF işleri devam ettirilmez; hassas bekleyen yedek baytları kapanmış Activity'de yeniden tutulmaz. Gerçek Java davranış testinden geçmiştir, fiziksel cihaz kabulü hâlâ açıktır.
- SAF belge sağlayıcısından dönen Android `Intent.getData()` sonucu hatalıysa Activity çökmesi yerine güvenli Türkçe tekrar dene uyarısı çıkar; JSON dışa aktarımındaki bekleyen hassas veri temizlenir ve WebView dosya içe alma callback'i takılı kalmaz. Bu Java 17 negatif/pozitif davranış testinden geçmiştir, gerçek Android belge sağlayıcısı cihaz kabulünü geçmiş sayılmaz.
- HTTPS kökenine geçiş tamamlandıktan sonra Activity yeniden oluşturulursa önceki `file://` WebView gezinme geçmişi geri açılmaz; yalnız güvenilir HTTPS asset sayfa geçmişi korunur. Gerçek Java davranış regresyonu geçmiştir; fiziksel Android sürüm yükseltme kabulü henüz yapılmamıştır.
- Dış HTTPS yiyecek kaynağı bağlantısı Android güvenlik politikası nedeniyle başlatılamazsa Activity çökmez, kullanıcıya Türkçe uyarı verir ve kaynağı uygulamanın özel WebView günlüğünde açmaz. Bu davranış gerçek JDK kaynak testiyle doğrulanmıştır, fiziksel cihazda denenmemiştir.
- Sağlık PDF'yi hazırlayan ayrı Android WebView, JavaScript ve ağı kapatmanın yanı sıra yerel `file://` ve `content://` kaynaklarına erişimi de kapatır; özel alt kaynakları rapora aktaramaz. HTML UTF-8 hazırlığı sırasında tansiyon/adet kaydı veya v3 geri yükleme değişirse eski rapor yazdırmaya gönderilmez; yazdırma köprüsü hatasında Türkçe tekrar deneme mesajı gösterilir. Bunlar yerel JDK/DOM regresyonlarıdır, fiziksel Android SAF/PDF cihaz kabulü değildir.
- **Verileri korumak için** mevcut uygulamayı kaldırmadan aynı imzayla üretilmiş güncel APK'yı üzerine yükleyin. APK imzası farklıysa yükleme başarısız olabilir; önce eski sürümden JSON yedeği alın.
- WebView depolaması tarayıcı verisinden ayrıdır; JSON yedeği uygulama üzerinden dosyaya dışa aktarılabilir.
- Uygulama otomatik kalori hedefi ve tıbbi beslenme önerisi vermez. Kullanıcı katkılı yiyecek bilgileri kesin ölçüm olarak görülmemelidir.
- Yerel hata ayıklama APK'sı üretim yayın paketi, imzalı mağaza sürümü veya cihazda test edilmiş dağıtım olarak sunulmamalıdır.
