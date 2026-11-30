# Kalori — yeni sohbete eksiksiz geliştirme devri

Bu belge, Ayhan Uysal'ın Kalori Android projesinin sohbetler arasında aynı ürün, güvenlik ve teslimat kurallarıyla geliştirilmesini sağlar. Anlık durum/commit için **her zaman canlı GitHub `main`** tek kaynak kabul edilir; geçmiş sohbetin yazdığı SHA başlangıç ipucudur, son söz değildir.

## Zorunlu okuma sırası

1. Bu belge ve [PRODUCT_BRIEF.md](PRODUCT_BRIEF.md), [DEVELOPMENT_HANDOFF.md](DEVELOPMENT_HANDOFF.md), [RELEASE_GATES.md](RELEASE_GATES.md), `README.md`, `android/README.md`.
2. Canlı `https://github.com/uysalayhan23/Kalori` `main` HEAD/tree, yerel `git status`, son commit'ler, `.github/workflows` olay/paths filtreleri. Yeni sohbetin eski çalışma kopyasının güncel olduğunu **varsayma**.
3. Aktif **Kalori Güvenli Geliştirme** otomasyonu: `Automation_002e8377d3e48191a932a28bb56158d2`; `RRULE:FREQ=HOURLY`, 59. dakikada; son test edilmiş devir SHA'sı ve prompt'u. **Yeni saatlik otomasyon oluşturma veya mevcut saat/zaman dilimini sıfırlama.** Çakışmış başka tur önce tamamlandıysa yalnız en yeni `main` üzerinden ilerle.
4. Son yüklenen `[skip ci]` commit'inin `docs` ve test kapsamını yeniden gözden geçir. Uzaktaki kodla eşleşmeyen tarihsel anlatımdan kod çıkarma.

## Ürün ve UX değişmezleri

- **Birincil ürün kalori/yiyecek/öğün ve su takibidir.** Tansiyon ve adet yalnız **Takip** içindeki isteğe bağlı alt özelliklerdir. Beş alt menü: **Bugün · Öğün ekle · Yiyecekler · Takip · Profil**.
- Son derece sade, modern, profesyonel, dokunması kolay Türkçe Android ekranları; ilk ekranda hızlı işlemler ve özet. Karmaşık sayfa, sonsuz kaydırma, anlamsız derin menü yok; büyük listeler 6–8 öğelik sayfalama veya isteğe bağlı kısa açılır bölüm kullanır. 320–430 px, %200 yazı, en az 44–48 px dokunma hedefi, semantik etiket, klavye odağı, ekran okuyucu, 4.5:1 metin kontrastı hedefi.
- Kullanıcı **ara APK kurmayacak/test etmeyecek**; yalnız tüm yapılabilir dahili otomatik testler, Android kaynak ve son kalite kapıları bittikten sonra **bir kez** Android fiziksel cihaz kabulü istenebilir. **iPhone en sondadır.** Gerçek cihaz/emülatör/TalkBack/Android PDF/SAF testleri yapılmadıysa yapılmış gibi anlatma.
- Su: 250 ve 500 ml hızlı ekleme, günlük toplam ve Pazartesi–Pazar haftalık özet; eski `water` bardak sayımları **bilinmeyen hacimli** ve ayrı tutulur, 200/250 ml tahminiyle kesinlikle ml toplamına katılmaz. Yeni `waterServings` olayları kendi kesin ml değerlerini tutar. Undo son ml olayını, yalnız yoksa eski bardak sayısını azaltır.
- Yiyecek bulma: 13.224 gerçek USDA FNDDS/SR Legacy çevrimdışı kaydı ve özgün kaynak kimlikleri/gram porsiyonları korunur; Türkçe sorgu eşlemesi özgün kaynak adını değiştirmez. `%2 süt`, `3,25% süt`, `%100 meyve suyu` gibi yüzde ifadeleri ürün niteliğidir; gerçekte %3 yoksa %3,7 ürünü yanlış eşleşmez. Tam yağlı/yağsız/laktozsuz süt/süt tozu için kaynaklı arama yapılır, belirsiz yağ yüzdesi varsayılmaz. `kola zero` kaynakta gerçekten bulunmayan bir marka/ürünse `NOS Zero` enerji içeceği diye sunulmaz; kullanıcının kendi kaydı korunur. 100 g/100 ml, çiğ/pişmiş, gram/sıvı birimi ve kaynak güvenilirliği açık olmalı. Besin değeri, gramaj, kalori **uydurulmaz**; eksik enerji 0 yapılmaz. Kaynak bulunamazsa kullanıcı adıyla enerji bilinmiyor olarak öğüne ekleyebilir. Open Food Facts yalnız kullanıcı başlatınca sorgulanır; API verisi/barkod özel kayıtları ezemez.
- **Türkiye pazarına öncelik kalıcı kuraldır:** Türkiye'de kullanılan Türkçe marka/ürün ekranları, BİM/A101/ŞOK/Migros/Anpa Gross market filtreleri ve günlük Türkçe yiyecek önerileri öne çıkar; yabancı/USDA kaynaklı yiyecekler aramayla bulunmaya devam eder. OFF `reportedStores` ve `reportedMarketTags` tarihsel/topluluk beyanıdır; **gerçek stok veya kesin market satışı diye sunulmaz**. `store` kişisel satış yeri alanıdır, bunlarla karıştırılmaz. Mevcut katalogdaki 85 gerçek OFF kaydı ve Anpa Gross için sıfır kaynak eşleşme sınırı dürüstçe korunur; market/marka/enerji/porsiyon uydurulmaz. Bir sonraki turlarda kaynak ve lisans doğrulamasıyla Türk ürünlerini büyüt. [Türkiye gıda/market veri stratejisi](TURKIYE_GIDA_VE_MARKET_STRATEJISI.md) oku.
- Tansiyon/adet: tarihsel düzenleme, silme ve filtreleme; yerel PDF çıkışı. Tanı/tedavi/tıbbi tahmin üretme. Sağlık verisi, PDF, yedekleme hassastır; HTML/JS enjeksiyonuna ve eski sekmeden güncel verinin ezilmesine karşı koruma şarttır.

## Kalıcı veri ve Android mimarisi

- Ortak HTML/CSS/JavaScript Android WebView/çevrimdışı kabukla çalışır; `android/app/src/main/java/com/kalori/journal/MainActivity.java` yerel Android köprüsüdür. `tools/sync_android_assets.py`, `android/app/build.gradle.kts` Android web varlıklarını üretir; `service-worker.js` sürümü **web dosyası değiştiğinde** test-first artırılır.
- Tek kullanıcının cihaz içi verileri: `kalori_journal_v1`, `kalori_bp_v1`, `kalori_period_v1`, `kalori_profile_v1`, `kalori_food_library_v1`, `kalori_daily_plans_v1` ve geri yükleme işareti `kalori_restore_pending_v1`. V3 tek JSON yedek bu **altı bölümün hepsini** saklar; eski v1/v2 formatların uyumu korunur. `journal-data.js`, `full-backup.js`, `health-records.js` şema ve korumaları ana sözleşmedir. Bozuk/eksik/kota dolu depolamayı sessizce sıfırlama, eski kullanıcı verisini keyfi silme veya yeniden yorumlama.
- Eski Android `file:///android_asset/` sayfalarının altı ayrı yerel depolama kökeni, yeni güvenli HTTPS `appassets` kökenine tam ve kayıpsız aktarılır. Katı v3 uyumlu veri kontrolleri, eski kaynakların korunması, kurtarma markeri kalıcılığı, `SharedPreferences.commit()` doğrulaması, callback URL/indeks sabitlemesi, çok anahtarlı rollback ve çakışmada başarısızlığı açık bildirme korunmalı. Gerçek Web Storage atomik CAS sağlamaz: snapshot recheck yarış penceresini azaltır ancak fiziksel atomiklik iddia edilmez.
- Android SAF JSON yedeği, var olan daha büyük dosyanın son baytlarının kalmaması için açık truncate (`openOutputStream(...,"wt")`) ister. Gerçek belge sağlayıcısı kabulü son aşamada açık kalır.
- Günlük/öğün/su, sağlık ve yedekleme işlemleri başka sekmedeki güncel verileri sessizce ezemez; pending restore sırasında PDF/export güvenle durmalı. İmkânsız takvim tarihleri günlükte, profil ölçümlerinde veya menü planlarında geçerli v3 yedek olarak kabul edilmemeli; gerçek artık yıllar korunmalı. Yeni sağlık kaydı ID'si başka kayda aitse düzenleme/upsert diye eski ölçümü ezemez. Barkodda Enter ile yarışan aramalarda yalnız son isteğin sonucu gösterilir/kaydedilir; kişisel yiyecek JSON dışa aktarımı eski sekme snapshot'ını tam yedek sanmaz.

## Değişmez çok ajanlı iş akışı

Her turda mümkün olan **en fazla gerçekten yararlı uzman ajanı** farklı dosya sahipliklerinde paralel çalıştır; örnek altı rol: (1) Android native/SAF/legacy, (2) v3 yedek/transaction, (3) gerçek USDA ve Türkçe besin, (4) sağlık/adet/tansiyon/PDF, (5) mobil günlük/su/erişilebilirlik, (6) salt-okunur bağımsız QA/red-team. Root ayrıca ilgili çapraz veri/journal regresyonunu ve bütünleştirmeyi sahiplenir. Dosya çatışmasını baştan önle; alt ajanlar **commit/push yapmaz**.

## 30 Kasım 2026 — d118a54 tabanlı yeni güvenlik ve kaynak devri

- Yeni tur başlangıcında canlı/yerel temiz `main`: `d118a54ff6daa21875f6cc0b69834cd305d58fe3` (tree `2daa0f307f19e7c2035fd6d5cfb6c0ab4ea0639c`). Bu **tarihsel başlangıçtır**; gelecek sohbet canlı HEAD'i her durumda yeniden okumalı. Aynı `Kalori Güvenli Geliştirme` otomasyonu `Automation_002e8377d3e48191a932a28bb56158d2` etkin, `Europe/Istanbul` ve saatlik :59; sonraki başarılı teslim yalnız prompt'u günceller.
- Altı ayrı dosya sahipliğinde kanıtlı RED→GREEN: Android sağlık PDF WebView'ında `content://` ve `file://` dahil yerel alt kaynak erişimi kapalı; v3 restore marker temizliği sonrasında değişen başka sekme öğünü/yeni restore marker'ı sahte başarı üretmez; tansiyon/adet PDF'sinde UTF-8 hazırlığı sırasında yeni kayıt/restore olursa eski rapor native bridge'e gönderilmez ve print hatası Türkçe açıklanır; altı eski Android kökeninde ayrışan aynı-gün ölçülmüş su dizileri kayıpsız birleştirilemiyorsa katı göç durur; yalın `mısır`/`pirinç`/`balık` gerçek kaynak `Corn, raw`/`Rice, cooked, NFS`/`Fish, NFS` USDA kayıtlarına bağlanır; OFF TSV'de yinelenen `code`/`energy-kcal_100g` başlığı kaynak kanıtı sayılmaz. Hiçbir özgün USDA FDC, kcal/gram, 85 OFF/şüpheli `18921102`, Anpa Gross sıfır veya eski bilinmeyen su bardakları yeniden yazılmadı.
- Bu web davranışları için offline shell `kalori-static-v51`; özel sağlık/günlük, çevrimiçi API cache'e alınmaz. Tam Python/Node/DOM/JVM, gerçek Gradle Java ve 28 Android source→generated→merged asset kapıları yeni bütünleşik ağaçta yeniden geçmeden commit yayınlanmaz. Geçerse yalnız `[skip ci]` ile `expected-HEAD` `force=false` güncel `main` ve uzak readback; aynı otomasyonun yalnız devir prompt'u. Fiziksel Android WebView yükseltme, SAF/PDF/TalkBack/%200/320–430px/güç kesintisi açık; bir ara APK veya kullanıcı ara testi istenmez.

## 30 Kasım 2026 — en son ikinci eşzamanlı devralma

- Hazırlanan `[skip ci]` teslimi sırasında uzak `main` önce `78d9ccf…`, ardından `f7131bb0f4915317fb8d21986c56e2c1b67ffb97` olarak iki kez ilerledi. Her seferinde beklenen SHA kilidi eski teslimi **durdurdu**, force uygulanmadı. Bu kaynakların Android göçü/dış HTTPS, v3 snapshot/fingerprint, sağlık/daily race, menü, Türkçe USDA ve OFF kanıt güvenliği kazanımları üç yönlü birleştirme ve yeni tam testle korundu. Bu başlangıç SHA'ları **sonraki sohbetin güncel HEAD'i sayılmaz**; canlı `main` tekrar okunur.
- Son bütünleşik yerel durum: **57/57 Python, bütün Node/DOM/JVM, gerçek Gradle Java 18/18, Android asset 28/28** PASS; çevrimdışı shell `kalori-static-v50`. 85 OFF ve 13.224 USDA bütünlüğü aynen, yeni gerçek ürün 0. Fiziksel Android SAF/PDF, TalkBack, %200 ve güç kesintisi **açık**. Başarılı yeni teslimden sonra yalnız mevcut `Automation_002e8377d3e48191a932a28bb56158d2` prompt'u yeni SHA/tree'ye eşitlenir; takvim ve etkinlik değiştirilmez.

## 30 Kasım 2026 — son canlı `main` ile birleştirme ve güvenli devam

- Önce altı uzmanla `2ee5ba38…` başlangıcından onarım yapıldı; teslim anında canlı uzak `main` `78d9ccfaa95e7062f1313907cac354d5da7a06d9` seviyesine ilerlemişti. Eski SHA bekleme kontrolü teslimi durdurdu. Çakışmalar üç yönlü birleştirilerek her iki turun ayrı Android/göç, v3/yedek, sağlık, günlük/öğün, USDA ve OFF test-first kazanımları korundu. Bu iki çalışmanın eski commit'i **son HEAD olarak tekrar kullanılmayacak**; yeni sohbet her zaman en yeni `main`i okuyacak.
- Birleşik yeni çevrimdışı shell **`kalori-static-v49`**; **56/56 Python**, tüm Node/DOM/Android JVM, gerçek Gradle Java **18/18 executed**, Android asset **28/28 byte eşit** PASS; 85 OFF ve 13.224 USDA değişmedi, gerçek yeni OFF ürün 0. Fiziksel Android SAF/PDF/TalkBack/emülatör/%200/güç kesintisi **açık**. Eşzamanlı çalışmayla güvenli teslim için yalnız `[skip ci]` expected-HEAD `force=false` ve aynı otomasyonda sadece prompt güncellemesi kabul edilir.

### Aynı gün eşzamanlı ek güvenlik ve kaynak onarımları

- Başlangıç `main` HEAD `2ee5ba38ca0a8aed88b06439e41fd5e45669437e`, tree `431c5cb48eb1729a0b38088fdb89006c093bb54d`; mevcut saatlik `Automation_002e8377d3e48191a932a28bb56158d2` yalnız başarıyla teslim edilen yeni HEAD'e göre prompt eşitlemesi alır. Bir sonraki sohbet **canlı HEAD'i yeniden doğrulayacak**.
- Altı ayrı uzman test-first: (1) Android kapanmış Activity'de kuyruğa alınan yedek/PDF köprü işlerini engelledi; (2) v3 rollback'in 32-bit FNV çakışmasında yeni öğün silme riskini çift fingerprint ile kapattı, eski marker uyumunu korudu; (3) yalın `üzüm`/`soğan`/`peynir` gerçek USDA temel kaynaklarına taşındı, kaynak gram/kcal/kimlik değişmedi; (4) tansiyon/adet tarihsel iç içe ek kayıtlarında yanlış stale uyarısı ve edit ile alan silinmesi kapandı; (5) öğün `setItem` yazıp hata fırlattığında doğrulanmış tam kayıt tekrar eklenmez, belirsiz durumda taslak korunur; (6) OFF API harici yönlendirmeyle sahte kaynağı kabul etmez. Her alan kendi somut RED testinden GREEN'e geçti.
- Ana entegrasyonda `service-worker.js` yeni web sürümü için `kalori-static-v48` test-first yenilendi. **54/54 Python**, bütün Node/DOM/Android JVM, gerçek Gradle kaynak derlemesi **18/18 executed** ve **28/28** kaynak/üretilmiş/merged asset byte eşitliği PASS; OFF audit 85/0 hata. Yeni gerçek OFF ürün **0**, mevcut **85 OFF, 13.224 USDA**, beş market ve Anpa Gross sıfır kaynak eşleşmesi korunur; uydurma besin/porsiyon/stok yok. Fiziksel Android, gerçek SAF/PDF/TalkBack, emülatör, %200 ve güç kesintisi son kabul kapıları **açık**. Actions/workflow/PR/branch/force/APK yok.
### Daha yeni uzak `main`den devralınan altıncı geliştirme
## 30 Kasım 2026 — yedinci kaynak ve kişisel kayıt koruma turu

- Başlangıç canlı ve temiz yerel `main`: `78d9ccfaa95e7062f1313907cac354d5da7a06d9`, tree `bb4ee8961281d1e925c55f2717fa4bad83aab1b5`; **bir sonraki turda yeniden canlı kontrol zorunludur**. Aynı `Kalori Güvenli Geliştirme` otomasyonu `Automation_002e8377d3e48191a932a28bb56158d2` etkin, İstanbul saatinde saatlik :59; yalnız prompt eşitlenir.
- Altı ayrı uzman ve ana bütünleştirici yeni somut RED→GREEN onarımları yaptı. **Android:** Dış HTTPS kaynağını `ACTION_VIEW` ile açarken Android `SecurityException` verirse Activity çökmez, özel günlük WebView'ında yabancı URL açılmaz; Türkçe yeniden-dene uyarısı verir. Gerçek Java davranışı test edildi, gerçek Android cihaz testi değildir.
- **V3 restore:** Önceki marker yalnız 32-bit FNV+uzunluk kullandığı için iki farklı *gerçekten geçerli* öğün JSON'unun aynı özeti verdiği deterministik gösterildi; çakışan yeni öğün yanlış rollback ile silinebiliyordu. Yeni marker iki farklı yönde/seed ile hesaplanan kompakt özeti birden doğrular, eski tek-özet marker'lar geriye uyumlu kurtarılır, bozuk marker fail-closed durur. Web Storage atomik CAS sunmaz.
- **Sağlık/günlük:** Geçerli tarihsel sağlık kaydındaki 3.000 seviyeli iç içe kaynak açıklaması özyinelemeli karşılaştırmayı yığın taşırıyordu; iteratif eşitlik karşılaştırması normal düzenlemeye ve eşzamanlı gerçek açıklama değişikliğine doğru davranır. Ana ekran geçmişinde bilinen ve enerji **bilinmeyen** öğün birlikteyse 7 günlük kcal toplamı artık **kısmi** yazılır; gerçek 0 kcal bilinmeyenle karışmaz, su/eski bardak korunur.
- **Türkçe kaynaklı USDA:** Yalın `soğan`, `mantar`, `yulaf`, `fasulye` yanlış dip/kuru mantar/yulaf sütü/fasulye kekine değil mevcut `Onions, raw` (38), `Mushrooms, raw` (31), `Oats, raw` (379), `Beans, NFS` (189 kcal/100 g) kayıtlarına gider. İngilizce kaynak adları, FDC kimlikleri, kcal/makrolar ve gram porsiyonları değiştirilmez; açık özel tür aramaları korunur.
- **OFF kaynaklı veriler:** TSV'de aynı geçerli Türk GTIN için uygun satırın yanında besin/isim eksik veya çelişkili diye reddedilen topluluk satırı varsa bu çelişki gizlenmez; içe aktarma mevcut katalog dosyasını değiştirmeden durur. `KaloriFoodDiscovery.save`, yazım sırasında başka sekmenin farklı kişisel yiyecek snapshot'ını başarıyla kaydedildi saymaz ve yeni veriye tehlikeli rollback yapmaz. Resmî OFF sorgusu HTTP 503; **0 doğrulanmış yeni ürün**, 85 tarihsel OFF (`18921102` dahil), 13.224 USDA ve Anpa Gross sıfır bildirim korunur; ürün/market/gram/kcal uydurulmaz.
- Web kaynakları için yeni offline shell `kalori-static-v49`. Bütün Python/Node/DOM/JVM, gerçek Gradle Java ve 28/28 Android kaynak-üretilmiş-birleşmiş asset bayt eşitliği **bu yeni çalışma üzerinde bağımsız tamamlanmadan PASS diye teslim edilmez**. Fiziksel Android, SAF, gerçek PDF, TalkBack, %200/dar ekran/emülatör ve güç kesintisi kabulü **açıktır**.

## 30 Kasım 2026 — altıncı veri kaybı ve kaynaklı arama turu

- Canlı ve yeniden klonlanmış temiz `main` başlangıcı `2ee5ba38ca0a8aed88b06439e41fd5e45669437e`, tree `431c5cb48eb1729a0b38088fdb89006c093bb54d`; bu SHA **sonraki turlarda tekrar canlı kontrol edilecek tarihsel başlangıçtır**. Aynı `Automation_002e8377d3e48191a932a28bb56158d2` etkin, `Europe/Istanbul` saatlik :59; sadece prompt yeni teslimle eşitlenir.
- Altı uzman ayrı dosya sahipliğiyle somut RED→GREEN: Android eski `file://` verisini HTTPS'e taşırken `setItem` yazdıktan sonra hata atarsa o anahtar da güvenli rollback'e alınır; aktarılan tüm anahtarlar son kez doğrulanır ve başka sekme değiştiyse `LEGACY_DONE` sahte başarı üretmez. v3 altı bölümlü `recoverPending`, ters geri alma sırasında başka sekmenin değiştirdiği erken menü satırını final ham snapshot kontrolüyle bulur; recovery marker'ını silmez, yeni veri korunur.
- Tansiyon/adet geçerli geçmiş JSON kayıtlarının tanınmayan üst-seviye ve kayıt içi kaynak açıklamaları ekleme/düzenleme/silmede kaybolmaz; iç içe JSON açıklamaları hatalı `STALE_EDIT` yapmaz. Ortak `KaloriJournal.write`, `setItem` sonrasında yeni restore marker'ı veya başka sekme günlük değişikliği varsa `STALE_ACTION` vererek yanlış başarıyı reddeder; daha yeni günlüğe rollback yapmaz.
- Kaydedilmiş menüde sonradan silinmiş kişisel yiyecek veya kaynaktaki belirsiz g↔ml temeli nedeniyle enerji hesabı engellenen içecek varsa `0.0 kcal` **tam toplam** diye gösterilmez. Eksik/belirsiz satırlar Türkçe açıklanır, yalnız bilinenlerin ara toplamı gösterilir; planın özgün ID/gramı ve öğün taslağı korunur.
- Gerçek 13.224 USDA kaydında yalın `üzüm`, `patlıcan`, `nohut` sorguları sırasıyla `Grapes, raw` (83), `Eggplant, raw` (25), `Chickpeas, NFS` (211 kcal/100 g) kaynaklarını önceliklendirir; üzüm suyu/patlıcan ezmesi/nohut unu açık sorguyla bulunur. Kaynak kimliği, İngilizce ad, besin değerleri ve porsiyonlar değişmez. OFF API bozuk nested besin yanıtını kontrollü exit 5 ile kaynak reddi yapar; geçersiz GTIN satırını kanıtsız ürün saymaz. Resmî OFF API tek küçük kısmi yanıt dışında tam ürün isteklerinde **503** verdi: kaynak+etiket bir arada doğrulanamadı, **0 gerçek yeni ürün**; 85 OFF, şüpheli tarihsel `18921102`, Anpa Gross sıfır market bağı korunur.
- Web dosyası değişimleri çevrimdışı shell `kalori-static-v48` sürümüyle güncellenir; eski kişisel veri/Android göçü ve v3 yedek şeması değişmez. Tüm Python, Node/DOM/JVM, gerçek Gradle Java ve 28/28 web asset eşliği **yeni değişiklikler üzerinde tekrar çalıştırılmadan teslim PASS sayılmaz**. Fiziksel cihaz/SAF/PDF/TalkBack/%200/dar ekran/emülatör/güç kesintisi açık son kabul kapılarıdır.

## 30 Kasım 2026 — beşinci kaynaklı arama ve veri güvenliği turu

- Başlangıç canlı ve yerel temiz `main` `fb0a8f477aea509707f133bf1878f2df283b179a`, tree `f57622d5fa865afe0cd078fdc1c1e15e9cdda865` idi; bunlar **sonraki tur için tarihsel başlangıçtır**, her zaman en yeni canlı SHA/tree okunur. Aynı `Kalori Güvenli Geliştirme` otomasyonu (`Automation_002e8377d3e48191a932a28bb56158d2`) etkin, `Europe/Istanbul` saat :59; takvim, zaman dilimi, etkinlik korunur.
- Altı uzman ajan ve ana bütünleştirici ayrı dosyalarda gerçek RED→GREEN yaptı. Android SAF belge seçicisi var ama `SecurityException` ile açılmıyorsa dosya içe alma ve JSON yedek dışa aktarımı Activity'yi çökertmez; WebView callback ve özel yedek baytları serbest bırakılır, Türkçe uyarı çıkar, aynı işlem yeniden denenebilir. Gerçek Java kaynak davranışı test edildi; gerçek Android belge sağlayıcısı **henüz edilmedi**.
- V3 altı bölümlü restore'da ilk `journal` yazımı diske geçip `setItem` daha sonra hata atarsa eski `applied=false` varsayımı artık marker silip öğünleri kaybettirmez; işaretin sahipliği korunarak güvenli recovery/rollback yapılır. Tansiyon/adet yazımı ve öğün/menü planı kaydı `setItem` sonrasındaki başka sekme değişikliğini veya restore marker'ını başarı saymaz, taslak/başka sekme verisi korunur. Web Storage atomik CAS değildir.
- Gerçek USDA FNDDS kayıtlarıyla Türkçe yalın `çilek` artık `Strawberries, raw` (36 kcal/100 g), `somon` `Fish, salmon, NFS` (274 kcal/100 g) kaydına öncelik verir; önceki yanlış Strawberry milk/Salmon salad sıralaması düzeltildi. Açık süt/salata/ızgara aramaları korunur, İngilizce özgün kaynak adları, gram porsiyonları, 13.224 USDA satırının besin ve kimlikleri değiştirilmez.
- OFF API tek sayfada aynı GTIN'in bir topluluk satırı geçersiz enerji/makro taşıdığı için elendiğinde diğer çelişik satırı doğrulanmış gibi almaz: ham kaynak kanıtı ve boşlukları normalize edilmiş GTIN çelişkisinde fail-closed durur, eski katalog dosyası byte-birebir korunur. Resmî OFF API 30 Kasım'da yine **HTTP 503**, dolayısıyla **0 yeni gerçek ürün**; 85 OFF, `18921102`, Anpa Gross sıfır kaynak ilişkisi aynen korunur.
- `service-worker.js` statik app-shell isteğine dış/sapmış adrese yönlendirilmiş `200 OK` yanıtı güvenilir uygulama sayfası olarak cache'e yazmaz; ilk kurulumda `addAll` girdilerini de kaynak URL ile doğrular, sahte yönlendirme görülürse bozuk yeni önbelleği silip kurulumu reddeder. Önceki temiz offline shell bozulmaz. Geçici 5xx fallback ve yalnız Kalori önbelleği koruması sürer; sürüm `kalori-static-v47`.
- Entegrasyon kapısı: **53/53 Python, bütün Node/DOM/Android JVM, gerçek Gradle Java derlemesi ve 28/28 source-generated-merged asset bayt eşitliği** teslim öncesi her tur yeni HEAD'de ayrı doğrulanır. Fiziksel Android/WebView yükseltme, SAF, gerçek PDF, TalkBack, %200 yazı, 320–430 px/emülatör, güç kesintisi son kabulü **açıktır**. Yeni turda kaynaklı Türk ürün kapsamını resmî ODbL/veri lisansıyla doğrula; ispat yoksa besin/market/barkod/gram uydurma.

## 30 Kasım 2026 — dördüncü kaynak kanıtı ve eşzamanlı veri koruma turu

- Başlangıçta canlı/yerel `main` commit `63dcfcd9102a72627982580af73678bc44d836f5`, tree `548b9462b8b4f1bdb13484c8c4c9182ed5f06d08`, çalışma ağacı temizdi. Bunlar **tarihsel başlangıç değerleridir**; sonraki tur canlı `main`i yeniden okumalıdır. Mevcut `Kalori Güvenli Geliştirme` `Automation_002e8377d3e48191a932a28bb56158d2` etkin, `Europe/Istanbul` saatlik :59; yeni otomasyon kurulmaz, takvim değişmez.
- Altı dosya-sahipli uzman ve ana bütünleştiriciyle gerçek RED→GREEN yapıldı. Android `MainActivity.onCreate` ilk `SharedPreferences` göç bayrakları yanlış türdeyse `ClassCastException` çökmesi yerine hiçbir kökeni açmadan JS/ağ/dosya erişimi kapalı Türkçe güvenli ekran gösterir; eski kayıtları veya bayrakları değiştirmez. Gerçek Java harness'ı hata ve normal üç açılış rotasını test eder.
- `full-backup.js` altı bölümün v3 restore'u bittikten sonra başka sekme daha önce yazılan öğünü değiştirdiyse yalancı başarıyla recovery marker'ını silmez. `foods.html` `setItem` sırasında başka sekme kişisel yiyeceği değiştirirse "Kaydedildi" demez; taslak ve başka sekme kaydı korunur. Tarayıcı PDF `iframe.onload` gecikmesinde sağlık verisi değiştiyse veya restore başladıysa eski rapor yazdırılmaz. Web Storage atomik CAS veya gerçek Android PDF kabulü iddia edilmez.
- OFF API örnekleyici eski katalogdaki sahte kaynak kimliği/kcal/market ilişkisini TSV ithalatçısının sıkı `valid_existing_product` kuralıyla reddeder. Bağımsız QA mevcut satırın `0 kcal` ile pozitif makrosunun çelişkisini ve kaynaksız `100 ml (verified)` besin temeli iddiasını da RED→GREEN doğruladı; bozuk eski veri sessizce onarılıp yayımlanmaz. Gerçek 85 OFF satırı, `18921102`, 13.224 USDA, bütün kaynak sayıları/gramları, Anpa Gross sıfır kanıt ilişkisi korunur. Resmî OFF ürün API'si yine 503 olduğundan **0 yeni gerçek ürün**, uydurulmuş gram/market/kcal yok.
- Geçici sunucu HTTP 5xx dönerse çevrimdışı shell daha önce önbelleğe alınmış statik sayfayı gösterebilir; gerçek 404 gizlenmez, API/günlük cache'e eklenmez. Web shell `kalori-static-v45`. Python/Node/DOM/Android JVM, 28 asset ve gerçek Gradle Java kapıları **ayrı ayrı yeniden çalıştırılmadan PASS olarak teslim edilmez**.
- Sonraki öncelik: erişilebilir resmî ODbL OFF ürün/etiket kaynağını ürün bazında doğrulayıp Türk marketleri/markaları için yalnız gerçek, lisanslı barkod + besin etiketi eklemek; doğrulanmazsa veri eklememek. Fiziksel cihaz/WebView file→HTTPS yükseltme, SAF belge sağlayıcısı, Android PDF, TalkBack, %200 yazı, emülatör ve gerçek güç kesintisi **açık son kabul kapılarıdır**.

## 30 Kasım 2026 — OFF kaynak kanıtı, kişisel kayıt ve v3 devam turu

- Başlangıç canlı `main` commit `91f4b0161fa7c588cc5163af9a8474a604ea3f1f`, tree `f97c0299d4294ff9ea1fd8e7a35c71049c9a45a6`; bu **tarihsel başlangıçtır**, yeni sohbetin en güncel HEAD'i sayılmaz. `Kalori Güvenli Geliştirme` mevcut saatlik otomasyonu etkin, `Europe/Istanbul` saat :59; yeni otomasyon açılmadı.
- OFF API örnekleme `tools/fetch_off_turkey_sample.py` çelişen aynı barkodlu topluluk yanıtını sonuncu satır diye seçemez; eski katalogda iki aynı barkod veya çıktı yazılmadan önce başka yazar değişikliği varsa önceki kaydı ezmeden durur. Gerçek 85 OFF ürününün bütün alanları, tarihsel şüpheli `18921102` dahil, sentetik testle korunur.
- TSV eklemeli ithalatında mevcut katalog yalnız sözdizimsel JSON olduğu için güvenilir kabul edilmez: `off-<barcode>` kimliği, tam eşleşen OFF `sourceReference`, sayısal kaynak kcal/makro, boş kişisel `store` ve ham `reportedStores`'dan gerçekten türetilmiş `reportedMarketTags` aranır. Bozuk/eski kaynak ilişkisi **otomatik düzeltilmez veya üzerine yazılmaz**. Yeni GTIN kontrol basamağı zorunlu; tarihsel `18921102` otomatik silinmez. Bağımsız QA beş negatif kaynak kusurunu RED→GREEN test etti.
- Çevrimiçi OFF kütüphanesine aynı `user-off-<barcode>` ile gelen **farklı** yeni isim/besin/not içeriği, aynı `source='Open Food Facts'` kalsa bile kullanıcının önceki kaydını değiştiremez; birebir aynı tekrar idempotenttir. `foods.html` içinde kaynaklı USDA öğünü düzenlendikten sonra kişisel kopyası silindiğinde özgün kaynak tekrar görünmesin diye `deleted` tombstone korunur; saf kişisel ürünler normal silinir.
- `meal-builder.html` öğün günlüğü veya menü planı `setItem`/`KaloriJournal.write` sırasında başka sekme v3 restore marker'ı açarsa sahte “kaydedildi” başarısı göstermez, taslağı ve başkasının işaretini zorla geri almaz. Web Storage atomik CAS iddia edilmez.
- `full-backup.js` yeni v3 profil değerlerinde `0xB9`, `0b10111001`, `0o271` gibi Android sayı girişinde görünmeyen metinleri kabul etmez; geçerli ondalık/exponent sürer. Tarihsel **sahipli** restore marker'ındaki eski sayı metni kurtarma sırasında ham JSON olarak aynen korunur. Android `MainActivity` eski HTTPS göçü sırasında `SharedPreferences` yanlış tür/hata atarsa çökmez, kullanıcıyı uyarır ve yeniden denemeyi sağlar; ilk `onCreate` preference okumalarının ayrı sınırı açıktır.
- Resmî OFF API 503 ve ürün web sayfaları robots erişim engeli yüzünden yeni gerçek barkod+besin etiketi doğrulanamadı; **0 yeni gerçek paketli ürün**. Mevcut **85 OFF, 13.224 USDA**, beş market filtresi ve Anpa Gross sıfır kaynak ilişkisi değişmedi. Başka satış/gram/stock iddiası yok. Testler: **50/50 Python, tüm Node/DOM/JVM, gerçek Gradle Java 18 görev ve 28/28 Android asset byte eşliği** geçti; offline shell `kalori-static-v44`. Fiziksel cihaz/SAF/PDF/TalkBack/emülatör/%200/güç kesintisi **açık**.
- Sonraki iş: resmî ODbL/açık lisanslı Türk ürün kayıtları gerçekten okunabilir olunca ürün başına barkod+etiket+100 g/100 ml makro ve varsa yalnız kaynak porsiyonu doğrula. Yalnız doğrulanabileni kat; yeni `main` SHA/tree'yi ve otomasyon prompt'unu yeniden okuyup RED→GREEN, tüm test, `[skip ci]` expected-HEAD `force=false` main teslimi, aynı otomasyonun sadece prompt eşitlemesini sürdür. Eksiksiz yeni sohbet prompt'u ve gerçek Devam Et düğmesi ver.

## 30 Kasım 2026 — eklemeli ithalat ve barkod bütünlüğü devam turu

- Başlangıçtaki canlı `main` commit'i `176c44c9ab528d738a8fdb6bf3a802afdab669c4`, tree'si `42caadb2f1e6ed8ac96ce3be41697ae0575a473f` idi. Saatlik otomasyonun son koşusu erişim engeli nedeniyle yeni commit oluşturmadan tamamlandı. **Bu değerler bir sonraki sohbetin güncel SHA'sı değildir**; canlı GitHub `main` ve aynı otomasyon yeniden okunur.
- `tools/import_openfoodfacts.py` TSV içe aktarması artık **eklemeli**: var olan paketli yiyeceklerin tüm alanları korunur, yalnız yeni ve doğrulanmış GTIN eklenir. Gerçek katalogdaki 85 kaydın tamamı, tarihsel şüpheli `18921102` dahil, sentetik yeni ürünlerle birleşirken değiştirilmeden kalır. Bozuk mevcut dosya, çelişkili aynı barkod TSV satırları, birleşik boyut aşımı ve eşzamanlı dosya değişiminde işlem önceki kataloğu bozmadan durur; başarılı çıktı geçici dosyadan atomik yer değiştirilir. OFF `true/false` besin sayısı değildir; bilinmiyor ile gerçek sıfır ayrımı korunur. Bu güvenlik **yeni gerçek ürün eklendiği anlamına gelmez**.
- `food-discovery.js` kullanıcı tarafından başlatılan çevrimiçi sonuçları ve kütüphaneye kayıtlarını GS1 kontrol basamağı doğru ASCII GTIN-8/12/13/14 ile sınırlar. Barkod ekranı da kullanıcı girdisini kaynaklı veri sorgusundan önce doğrular; boş/boolean besin alanından gerçek `0 kcal` üretmez, boş Türkçe ad için kaynak adını korur, `50 g` gibi miktarı marka sanmaz. Kaynakta olmayan besin/market/stok **uydurulmaz**. Mevcut tarihsel katalog satırları otomatik temizlenmez.
- Kişisel yiyecek ekleme sırasında farklı sekme v3 geri yükleme başlatırsa `foods.html` depolama yazımı sonrasında tekrar marker denetleyerek sahte "Kaydedildi" başarısı göstermeyi bırakır. Öğün oluşturucuda URL'den `?grams=` ile verilen ilk gramaj başka yiyeceğe taşınmaz; kullanıcının el ile düzenlediği gram korunur.
- Kimlikli tarihsel v3 restore işaretinin eski `YYYY-MM-DD` biçimli fakat takvimde imkânsız günü, önceden yazılmış geçerli bölüm gövdeleriyle güvenli kurtarmayı kilitlemez; yeni v3 restore girişleri katı gerçek takvim tarihi zorunluluğunu korur. Son eski Android WebView sayfasında `LEGACY_CAPTURE_DONE` kalıcı `commit()` başarısızsa aktarım indeksi ilerletilmez ve aynı Activity'de yeniden deneme mümkün kalır. Eski veriler silinmez.
- Çevrimdışı kabuk `kalori-static-v43`; yalnız eski Kalori cache kayıtları silinir. Yeni Türk ürünü sayısı **0**; çevrimdışı **85 OFF** ve **13.224 USDA** kaynak kaydı korunur. Fiziksel Android, belge sağlayıcısı SAF, PDF, TalkBack, %200 metin, güç kesintisi ve emülatör kabulü **hâlâ yapılmadı**.
- İleri iş: resmî/izinli OFF kayıt ve etiketleri gerçekten doğrulayabildiğinde Türkiye'nin BİM, A101, ŞOK, Migros, Anpa Gross ve Türk markaları kapsamını **kanıtlı** genişlet; önce lisans+barkod+kcal/100g veya /100ml+makro+porsiyon+market ilişkisinin kaynak sınırlarını ayrı ayrı test et. Doğrulanmayan bilgiyi ithal etme. Aynı eski SHA ile tekrar push yapma; testler ve canlı HEAD doğrulamasından sonra `[skip ci]` expected-HEAD/force=false yalnız `main`, sonra aynı otomasyon prompt'una eşitle.

## 30 Kasım 2026 — Türkiye ürün kaynak ve porsiyon güvenliği devri

- Altı ayrık uzman işiyle OFF ithalatı, Türkçe market/marka ekranı, öğün
  porsiyonu, yalnız isteğe bağlı ağ keşfi, gerçek veri kaynak taraması ve
  bağımsız negatif QA ele alındı. Önce RED sonra hedefli GREEN test kullanıldı.
- OFF TSV ithalatı kaynakta ölçülmüş küçük makro değerlerini üç ondalığa
  yuvarlayıp gerçek sıfıra dönüştürmez; yeni barkod için GTIN-8/12/13/14
  ASCII ve GS1 kontrol basamağı aranır. OFF API örnek sayfa birleştirmesi
  aynı barkodlu mevcut kayıtları **asla sessizce değiştirmez**, yalnız yeni
  barkod ekler. Önceki 85 katalog kaydı byte-birebir yerinde kalır.
- `foods.html` OFF ham `reportedStores` yoksa veya `reportedMarketTags`
  alanıyla çelişiyorsa market filtresinde sahte BİM/diğer mağaza ilişkisi
  üretmez. Birleşik filtrelerde boş sonuç ile markette hiç bildirim olmaması
  farklı açıklanır; tek dokunuşla filtreler sıfırlanır. Marka/market ekleme
  kişisel `store` alanını veya v3 JSON yedeğini değiştirmez.
- `food-discovery.js` boşluk/boolean/nesne besin girdisini `0 kcal` saymaz;
  gerçek kaynak sıfırı korunur. Boş Türkçe ürün adında kaynak İngilizce ada
  döner, `brands: '50 g'` gibi ambalaj miktarını marka diye göstermez.
- `meal-builder.html` mevcut, gerçek Züber/Tadım/Kızılay/Mis OFF ürünlerini
  de başlangıç marka adaylarına alır. Bir yiyeceğin otomatik seçilmiş kaynak
  porsiyon gramı sonraki yiyeceğe taşınmaz, el ile girilen miktar korunur.
  Web kabuğu `kalori-static-v42` olur; yalnız eski Kalori kabukları temizlenir.
- OFF resmî ürün verisine ağ erişimi doğrulanamadığından dört **ikincil kaynak
  adayı** paketlenmedi: kaynakla birebir doğrulanmamış ürün, barkod/besin veya
  market bilgisi ekleme. Katalog **85** kayıt olarak korunur. Mevcut
  `18921102` GTIN-8 kontrol basamağı şüpheli, kaynak karşılaştırması açık;
  eski satır otomatik silinmez/değiştirilmez. Anpa Gross için uydurma satış
  kaydı yok. Tam kaynak ve lisans notları Türkiye strateji belgesindedir.
- Yeni turda canlı `main` ve otomasyonun son kaydını yeniden oku; yeni
  katalog satırlarını yalnız resmî OFF ODbL ihracı/ürün kayıtları veya açıkça
  yeniden kullanım izni doğrulanmış eşdeğer verilerle kaynak bazında test et.
  Gerçek Android fiziksel cihaz, SAF, PDF, TalkBack ve güç kesintisi kabulünü
  yerel testlerden çıkarsama.

## Sonraki test-first güvenlik ve beslenme onarımında korunan davranışlar

### Yeni tur — veri kaybı, kaynaklı arama ve Android PDF korumaları

- Eski Android WebView kökeninden kayıt okunurken veya HTTPS kökenine aktarılırken `evaluateJavascript()` senkron hata atarsa Activity çökmemeli; işlem kilidi çözülmeli, eski ham veri/marker korunmalı ve aynı ekranda yeniden deneme mümkün kalmalıdır. Gerçek Java davranış testi RED→GREEN doğrular.
- Eski restore marker'ındaki sahipli `transactionId` yeni tarih doğrulamasından önce eklenmişse tarihsel regex-biçimli takvim ölçümü, sağlam kurtarmayı kilitlememelidir. Ancak negatif kilo veya bozuk ölçüm türü gibi gerçek geçersiz profil verileri hâlâ reddedilir; eski ham değerler byte-byte saklanır.
- Android yerel PDF köprüsünün UTF-8 rapor sınırı 3.000.000 bayttır; UI raporu köprüye vermeden önce gerçek UTF-8 boyutunu ölçer, aşımda başarı mesajı yazmaz, PDF işlemini durdurur ve tam v3 JSON yedeğini hatırlatır.
- Günlükte `Tüm öğün ve su kayıtlarını sil` düğmesi başka sekmede henüz görünmeyen yeni öğün/su kaydını sessizce silemez; görünen günlük snapshot'ı değiştiyse açık yenile uyarısıyla toplu silme iptal edilir. Güncel ve kullanıcı tarafından onaylanmış silme aynı şekilde çalışır.
- Profilde 365 kayıtlı ölçüme yeni bir ölçüm eklemek en eski kaydı gizlice düşürmez. V3 şema sınırına ulaşılınca yeni ekleme güvenle durdurulur ve kullanıcıya önce tam yedek alması gerektiği açıklanır.
- USDA kaynaklı ürünün kişisel kütüphanede düzenlenmiş kopyası ikinci kez düzenlense bile özgün `replaces` kimliği korunur. Resmî ürün tekrar listede belirmez; kullanıcı adı/notları kaybolmaz.
- Open Food Facts kişisel yiyecek kaydı, birleşik v3 geri yükleme işareti ilk okumadan sonra başka sekmede aktifleşirse yazmaya devam etmez. Depolama yazma sırasında yeni marker belirirse sahte başarı gösterilmez; eşzamanlı başka sekmenin verisini zorla geri alma yapılmaz. LocalStorage atomik transaction değildir.
- Gerçek USDA aramasında tek kelimelik `badem`, `zeytin`, `ceviz`, `domates`, `havuç` sorguları aynı adın yağı/tozu/suyu gibi farklı kaynak ürünlerini yanlış ilk sonuç yapmamalı. Açıkça yağ/su/toz arandığında özgün kaynak sonuçları yine bulunmalıdır. `patates püresi` gerçek kaynağa bağlanır; kcal veya porsiyon üretilmez.
- Çevrimdışı shell `kalori-static-v40` ile güncellenir; yalnız eski Kalori kabuğu temizlenir, başka uygulamaların cache'i ve özel günlük/API verileri korunur.

- Android SAF belge seçici yedek dışa aktarma ve dosya içe aktarma sonucu olarak yalnız `content://` URI kabul eder; beklenmedik `file://` veya ağ URI'sini güvenli Türkçe uyarıyla durdurur. Java davranış testi ve daha önceki callback/`"wt"` truncate korumaları devam eder.
- V3 kurtarma işareti, altı bölümün eski ham değerlerinin geri alınabilir JSON yapısını işlem başlamadan doğrular; bozuk `before` sağlam günlük/sağlık verisini geçersiz JSON'la ezemez. Kimliksiz eski marker'ların tarihsel uyumluluğu korunur; şema/porsiyon değiştirilmez.
- Başka sekmede değişen tansiyon/adet verisi PDF'nin uzun hazırlanması sırasında değişmişse rapor eski snapshot'tan üretilmez; liste yenilenir ve tekrar-deneme mesajı verilir. V3 pending marker engeli korunur.
- Ana günlükte ekrandaki bir öğün başka sekmede değiştirildiyse eski `Sil` düğmesi onu silemez. Su `Geri al` yalnız gösterilen günün aynı ml olayları/eski bardakları için çalışır; görünmeyen diğer sekme eklemesini silmez ve diğer günler engellenmez. Web Storage atomik CAS iddiası yoktur.
- Profil ölçümünün yerel depolama yazımı başarısız olduğunda geçici ölçüm, sonraki başarılı profil kaydında hayalet geçmişe dönüşmez. Boş/geçersiz günlü menü planı kalıcı plan anahtarı olarak yazılamaz; geçersiz tarihi bir plan v3 yedeğini zehirleyemez; mevcut sağlıklı planlar korunur.
- Gerçek USDA kaynağındaki `Bread, NS as to major flour`, `Bread, white`, `Bread, whole wheat`, `Bread, rye` arama eşleştirmeleri Türkçe `ekmek`, `beyaz ekmek`, `tam buğday ekmeği`, `çavdar ekmeği` sorgularına eklenmiştir. Belirsiz un türü beyaz varsayılmaz; sandviç/egg ürünleri ekmek yerine önerilmez. Orijinal İngilizce ad, kaynak kimliği, kcal/100g ve gerçek porsiyonlar değişmez.
- Offline shell `kalori-static-v39`; yalnız uygulamanın eski sürüm önbelleği temizlenir, gizli günlük/API içeriği cache'e girmez. Her yeni turda gerçek son sürümü doğrula.

1. **TESPİT:** Güncel canlı `main` ve kaynak/test sözleşmesi üzerinden yüksek öncelikli, kullanıcıyı etkileyen gerçek kusuru seç.
2. **KANIT/RED:** Deterministik negatif test önce başarısız olsun; eski regresyon ve yeniden üretilemeyen varsayımı iş tamamlandı diye sunma.
3. **ONAR:** Gereken en dar tutarlı değişikliği yap; USDA gerçek besin kaynakları, tüm eski kayıtlar, v3 yedek ve Android migration sınırlarını koru.
4. **GREEN:** Hedef test, çapraz negatif QA, **bütün** yerel Python/Node/DOM/Android davranış/şema/erişilebilirlik testleri, asset eşleşmesi ve **gerçek Java kaynak derlemesi** geçsin. Ara APK yok.
5. **TESLİM:** `.github/workflows` dosyasına dokunma, Actions/PR/branch/create/workflow_dispatch/re-run/Pages dağıtımı başlatma. Canlı uzak `main` SHA ve yerel parent eşleşmesini doğrula. `[skip ci]` commit, GitHub **expected_sha** kilidi ve **force=false**, fast-forward; uzaktan geri oku ve yerel/uzak tree birebir eşleşmesini doğrula. Çakışırsa force yok, yeniden devral.
6. **OTOMASYON:** Yalnız **var olan** saatlik otomasyonun prompt'una yeni SHA, tree, RED→GREEN düzeltmeler, tam test sonuçları ve açık gerçek cihaz kapılarını ekle. Zamanlama/etkinlik/çok ajanlı kural değişmesin; yeniden peek ile doğrula.
7. **DEVİR:** Bu belge, `DEVELOPMENT_HANDOFF.md`, `RELEASE_GATES.md` ve sonraki sohbet prompt'u en yeni gerçek commit ile tutarlı kalsın; **her tamamlanan işin sonunda yeni SHA/tree ve yeni onarımları içeren güncellenmiş, yeni sohbete doğrudan yapıştırılabilecek TAM prompt** ve kullanıcının istediği **Devam et** butonu sun.

## Yerel doğrulama yolları

Çalışma ortamı her sohbette yeniden başlatılabilir; aşağıdaki yollar varsa kullan, **yoksa keşfet** ve eksik derleme aracını PASS gösterme:

```bash
JAVA_HOME=/workspace/scratch/6490ab364cb6/kalori-toolchain/jdk-17.0.21.1+2 \
PATH=/workspace/scratch/6490ab364cb6/kalori-toolchain/jdk-17.0.21.1+2/bin:$PATH \
python3 tools/verify_pre_apk.py --release
```

```bash
JAVA_HOME=/workspace/scratch/6490ab364cb6/kalori-toolchain/jdk-17.0.21.1+2 \
ANDROID_HOME=/workspace/scratch/6490ab364cb6/kalori-toolchain/sdk \
GRADLE_USER_HOME=/workspace/scratch/6490ab364cb6/kalori-toolchain/gradle-cache \
PATH=/workspace/scratch/6490ab364cb6/kalori-toolchain/jdk-17.0.21.1+2/bin:$PATH \
/workspace/scratch/6490ab364cb6/kalori-toolchain/gradle-8.9/bin/gradle \
  -p android --no-daemon --console plain --max-workers=2 \
  :app:mergeDebugAssets :app:compileDebugJavaWithJavac
```

**YASAK:** Gradle APK paketleme görevleri, GitHub Actions kullanımı, tekrar tekrar kullanıcıya cihaz testi yaptırma, uydurma kaynak/gram/kcal, force push, main dışı yeni dal/PR, eski kullanıcı kayıtlarını temizleme.

## Son kabulde açık kalanlar

Android fiziksel cihazda eski sürümden yükseltme, farklı WebView depolama kökenleri, güç kesintisi/izin/depolama hatası, gerçek Android SAF kaydet/geri yükle, Android yazdırma PDF, TalkBack ve %200 metin/320–430 px ekran, tamamen çevrimdışı davranış; ardından tek final APK kabulü. iPhone ancak bundan **sonra**. Yerel testlerin geçtiğini cihaz PASS diye adlandırma.

## Sohbet devri için açılış şablonu

Yeni sohbete aşağıdaki talimatı yapıştır; `main` ve saatlik otomasyondan **canlı** bilgi okunmadan yeni değişiklik yapma:

> `uysalayhan23/Kalori` Android projesini bu sohbetin devamı olarak devral. Önce GitHub canlı `main` HEAD/tree, çalışma kopyası, mevcut **Kalori Güvenli Geliştirme** saatlik otomasyonu (`Automation_002e8377d3e48191a932a28bb56158d2`) ve repodaki `docs/NEW_CHAT_HANDOFF.md`, `docs/PRODUCT_BRIEF.md`, `docs/DEVELOPMENT_HANDOFF.md`, `docs/RELEASE_GATES.md` belgelerini oku. O belgelerdeki TÜM ürün ilkelerini, veri/USDA/porsiyon doğruluğunu, su-eski bardak ayrımını, adet/tansiyon/PDF, v3 yedek ve eski Android veri geçişi garantilerini, Android önceliğini ve maksimum yararlı uzman ajanlı test-first geliştirme protokolünü aynen uygula. Sıradaki kanıtlanabilir yüksek öncelikli hatayı bağımsız RED testle bul, en dar onarımı yap, tüm yerel test/Android asset/gerçek Java derlemesini çalıştır. `[skip ci]` ile beklenen HEAD `force=false` yalnız mevcut `main`e güvenle teslim et; yeni commit'i bu aynı saatlik otomasyonun prompt'una eşitle. GitHub Actions, workflow değiştirme, branch/PR/create, Pages dağıtımı, ara APK ve benden test isteme yok. Tamamlananları ve açık gerçek cihaz kabul kapılarını dürüstçe aktar. Yeni sohbette de bu düzenle otomatik ilerle ve her tamamlanan tur sonunda **Devam et** butonu ver. Kullanıcı bu iş kapsamındaki olağan onarım ve testlere izin verdi; erişim/koruma engellerini aşmadan işlemleri yürüt.`
