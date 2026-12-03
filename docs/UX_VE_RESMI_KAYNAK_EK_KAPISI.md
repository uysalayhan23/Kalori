# UX ve resmî kaynak ek kabul kapısı — tur 38

Durum: OPEN. Bu belge bir kabul kuralı önerisini kayda geçirir; katalog denetiminin veya Android tesliminin tamamlandığı anlamına gelmez. Tam klon sonrası mevcut yedi devir belgesine bağlanmalıdır.

## Özgün menü ergonomisi
- Samsung Health yalnız kullanım ergonomisi referansıdır; marka, görseller ve ekran kopyalanmaz.
- Temel işlemler doğrudan erişilebilir, sağlık kayıtları isteğe bağlı, Türkçe başlıklar kısa ve anlaşılır olmalıdır. Alt gezinme, klavye, ekran okuyucu, 320–430 px ve %200 yazı ölçeği korunur.
- Hedefli web testi Android WebView, TalkBack, gerçek cihaz veya tam sürüm kabulünün yerine geçmez.

## Resmî kaynak doğrulaması
- Türkiye Beslenme Rehberi (TÜBER 2022): https://hsgm.saglik.gov.tr/depo/birimler/saglikli-beslenme-ve-hareketli-hayat-db/Dokumanlar/Rehberler/Turkiye_Beslenme_Rehber_TUBER_2022_min.pdf
- TürKomp: https://turkomp.tarimorman.gov.tr/main ; kullanım şartları: https://turkomp.tarimorman.gov.tr/useofdata . Erişim, ticari kullanım veya yeniden dağıtım izni değildir; lisans doğrulanmadan veri ithal edilmez.
- Türk Gıda Kodeksi: https://www.tarimorman.gov.tr/Konular/Gida-Ve-Yem-Hizmetleri/Gida-Hizmetleri/Kodeks
- USDA FoodData Central: https://fdc.nal.usda.gov/data-documentation/ . FDC kimliği, veri türü, sürüm ve birim doğrulanır.
- OFF topluluk verisi resmî otorite değildir; ürün/GTIN/etiket ve kaynak tarihi ayrı doğrulanır. Market etiketi güncel stok kanıtı değildir.
- Her kayıt için kaynak, kimlik, tarih/sürüm, 100 g/100 ml/porsiyon, yenilebilir kısım, çiğ/pişmiş ayrımı, karşılaştırma sonucu ve kanıt saklanır. Sonuçlar: doğrulandı, çelişiyor, doğrulanmadı, karşılaştırılamaz. Bilinmeyen değer sıfır sayılmaz. Farklı ürün veya hazırlanışların değer farkı tek başına hata değildir.
- Kanıtlanmış yanlışlık düzeltilir; giderilemeyen çelişkili veya doğrulanamayan kayıt aktif öneri/katalogdan ayrılır. Ham kaynak ve geçmiş kişisel kayıtlar sessizce silinmez veya değiştirilmez. Değişiklikler izlenebilir olmalıdır.
- Sağlık ekranları kayıt amaçlıdır; doğrulanmamış tanı, tedavi, otomatik hedef veya gebelik tahmini eklenmez. V3 yedekleme, geçmiş kayıt, geri yükleme ve gizlilik sözleşmeleri korunur.

## Teslim sınırı
- 85 OFF ve 13224 USDA kaydının tamamı bu turda denetlenmedi. Resmî uyum kapısı OPEN; toplu veri düzeltmesi yapılmadı.
- Tam kabul, gerçek JDK17/Gradle8.9/SDK, bütün regresyonlar ve kaynak/üretilen/birleştirilen asset eşliği olmadan main teslimi yapılmaz. Actions kullanılmaz.

## 38. tur — Bugün hızlı erişim aday değişikliği
- Seçilen tarih ve isteğe bağlı öğün türü `meal-builder.html#day=...&meal=...` fragmentiyle taşınır; ağ isteğine kişisel tarih/öğün sorgusu eklenmez. Tarih doğrulanır; tekrar eden veya yabancı parametreler reddedilir. Geçersiz seçili tarihte hızlı öğün bağlantıları devre dışıdır. Öğün ekranı mevcut kayıt işlemini kendiliğinden başlatmaz; tarih alanı görünür yapılır ve mevcut change olayını kullanır.
- Hızlı kartlar başlangıçta kapalıdır; yalnız `kalori_ui_quick_links_v1` anahtarında dört izinli kart kimliği tutulur. Bozuk tercih verisinin üzerine yazılmaz. V3 sağlık/öğün/yedek verisi değiştirilmez. Bu anahtar kişisel sağlık içeriği veya ölçüm tutmaz. Tam yedek/geri yükleme regresyonu henüz koşulmadı.
- Cache aday sürümü v83; hedefli cache regresyonu PASS. Eski v82 Takip patch'i dahil birleşik patch hazırlanır. Hedefli Chromium testleri gerçek JS/CSS ve doğrulanmış HTML sözleşmelerinden türetilen fixture üzerinde PASS 8/8; gerçek navigasyon testi ortam politikası ERR_BLOCKED_BY_ADMINISTRATOR nedeniyle BLOCKED. Önceki Takip Chromium embedded 8/8 ve Python 4/4 PASS. Tam depo, gerçek Android asset, JDK17/Gradle8.9/SDK ve fiziksel kabul OPEN/BLOCKED. Gıda verilerine değişiklik yapılmadı, 13309 kayıt tam resmî karşılaştırması OPEN.
- Bu aday değişiklik main'e gönderilmedi. Tam kaynak eşitlemesi sonrasında testler mevcut test koşucusuna eklenmeli, bütün regresyon ve resmî kaynak kapıları uygulanmalıdır. Mevcut otomasyonun çalışma kuralları korunur.

## 38 — yiyecek kısayolları ve profil
- Son kullanılanlar, doğrulanmış mevcut katalog kimlikleri ile günlük okumasından türetilir; yeni günlük yazımı yapılmaz. Bekleyen geri yüklemede son kullanılanlar gösterilmez. En çok altı kısayol gösterilir.
- Favori kimlikleri yalnız `kalori_ui_favorite_foods_v1` yerel UI anahtarında saklanır; v3 altı bölümlü yedeğine dahil edilmez. Bu tercih cihazda kalır; yedek geri yükleme veya cihaz değişiminde taşınma garantisi yoktur. Kişisel veri silme ve yedek politikası tam entegrasyonda ayrıca denetlenmelidir. Bozuk/çakışan ayar veya aktif restore marker durumunda yazma engellenir.
- Mevcut seçicinin kabul etmediği kimlik seçilmez; özel ürünler normal aramadan kullanılabilir. Kısayol seçiminde miktar temizlenir; kullanıcı yeniden belirler. Hızlı porsiyon düğmeleri yalnız mevcut doğrulanmış seçicideki etiket/değerleri kullanır. Yeni besin/gramaj üretilmez. Favori olmak resmî kaynak doğrulaması değildir.
- Profil beslenme tercihleri yanındaki kaydet düğmesi mevcut formun doğrulanmış submit yolunu kullanır; yeni kayıt yolu yoktur.
- Chromium fixture testi 320/360/390/430 px ve %100/%200 yazıda 8/8; önceki Tracking/Home 16/16, Python 4/4, Node cache v84 PASS. Tam uygulama, v3, TalkBack ve Android kabulü henüz yapılmadı; 13.309 gıda kaydının resmî kaynak denetimi OPEN.

## 38. tur — Favorilerin v3 profil bölümüne alınması (aday, teslim edilmedi)
- `profile.favoriteFoodIds` isteğe bağlı, benzersiz 1–200 karakterli katalog kimlikleri (en fazla 100). V3 altı bölüm değişmez; alanı olmayan eski v3 geçerlidir. V1/v2 geri yükleme profili değiştirmemelidir. V3 profil geri yükleme ve açık profil silme yeni favorileri kapsar. Ayrı, yayınlanmamış aday `kalori_ui_favorite_foods_v1` anahtarı otomatik okunmaz/aktarılmaz; silme sonrası yeniden ortaya çıkmayı önlemek için eski taslak anahtarına dönüş yok. Taslağı kişisel cihazda deneyenler için açık geçiş/temizleme politikası kabul öncesi gereklidir.
- Profil ve favori yazmaları aynı `readProfileSnapshot` / `writeProfileSnapshot` yordamını kullanır; ham JSON duplicate/precision/underflow, restore marker, stale raw ve yazma sonrası okuma kontrolleri. Bu yerelStorage karşılaştırmaları atomik çok sekme kilidi değildir. Tam Android ve yarış koşulu regresyonları hâlâ zorunludur.
- Profil kişisel alanı açılır karta taşınır; durum mesajı açık erişilebilir konumda tutulur. Kaydetme ve silme gerçek tam profil ekranı üzerinde henüz test edilmedi.
- Hedefli gerçek Chromium fixture 8/8 profil favorileri, önceki 24/24 gömülü/fixture ve Python4/4, cache v85 PASS. GitHub API ile alınan gerçek backup/journal/health kaynakları üzerinde JS izolasyonu ile hedefli RED/GREEN doğrulaması; Node tam depo testi henüz koşulmadı. Kaynak hunkları uzak SHA'ya sabit; tam klon ve birleşik patch'in tamamı `git apply --check` bekliyor.
- Resmî kaynak statik taraması: USDA 13224 (5431 FNDDS 2021–2023, 7793 SR Legacy 2018), FDC referans biçimi 13224/13224, yinelenen ID 0, geçersiz/negatif enerji 0. OFF 85, sourceReference mevcut 85, kalite uyarısı 28, özel barkod uyarısı 6. Ek yerel örnek 195 (tamamı estimate/unverified, kaynak bağlantısı yok). Toplam üç kaynak grubu 13504; bu sayım resmî besin değeri karşılaştırması değildir. 195 yerel örnek ve uyarılı OFF kayıtları kanıtlı inceleme/aktif katalog karantinası gerektirir; bu turda gıda değerleri ve tarihsel veriler değiştirilmedi. TürKomp veri dağıtım izni doğrulanmadan aktarım yok. Resmî uygunluk OPEN, RELEASE BLOCKED.

## 38. tur gıda karantinası (aday)
195 kaynaksız seed + 28 OFF kalite uyarılı kaydın aktif katalogdan ayrılması; ham kayıtlar, kişisel geçmiş ve v3 korunur. Detay: FOOD_QUARANTINE_QA.md. Yayımlanmamış deneme favori anahtarı için yalnız açık kullanıcı onaylı temizleme. Cache v86; tam kabul olmadan teslim yok.

### Katalog büyümesi (45/30)
Yiyecek kütüphanesi tüm çevrimdışı eşleşmeleri 40 kayıtlık sayfalarda gösterir. Arama veya filtre değiştiğinde ilk sayfaya dönülür; liste kısalırsa sayfa sınırlandırılır. Sonuç sayısı, görünür kayıt aralığı ve sayfa numarası kullanıcıya gösterilir. Seçilen tek detay kartı, kaynak kimliği, kişisel kayıt ve eski öğün güvenliği korunur. `tools/verify_catalog_paging_browser.py` gerçek Chromium'da tam katalog, kategori, 305 yapay kişisel eşleşme, son sayfa, boş sonuç, filtre sıfırlama, depolama eşliği ve yeni düğmelerin dokunma hedeflerini denetler. Bu test fiziksel Android kabulü değildir. Öğün araması ve porsiyon hesaplayıcısının mevcut sınırları bu değişiklik kapsamında değildir.
