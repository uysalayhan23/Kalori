# KALORİ V1.0 — kaynak kapanışı (2026-12-03)

Durum: kapsam donduruldu; kaynak/yerel QA kabulü tamamlandı. **APK_BLOCKED**: Android araç zinciri ve cihaz/imza kabulü tamamlanmadı. Bu bir APK veya mağaza yayını değildir.

## Değişiklik ve veri koruma
- Stage40 tree `c607d48cadf3661773fcee04d5eba73863a2ed9a` üzerinden yalnız 43 `recipe-prnt-*` yayımlanmış tarif aktif katalogdan çıkarıldı. Kalan 436 kayıt, 427 ölçülü, 52 markalı, 9 ölçüsü belirsiz kayıt birebir korundu. Yeni gıda/özellik yok. Ham USDA13224, OFF85, 195 karantina kaydı ve Pınar onaylı etiket kaynak sürümü korunur.
- Orijinal Stage40 kaynak ve QA arşivi yerel araştırma/geri dönüş için korunur; **dağıtım APK'sına veya web yayınına dahil edilmez**. Önceki PRNT pozitif testleri Stage40 arşivinde saklıdır; V1.0 testleri tarifin bulunmamasını ve mevcut kişisel kayıtların korunmasını sınar.
- `tools/verify_pre_apk.py` değişmedi. Yasak tarif işaretlerini taşıyan sentetik katalog gerçek komutla yayın öncesinde reddediliyor. Aktif katalogdan çıkarma lisans kontrolünü atlatma veya yeniden dağıtım izni değildir.
- Android applicationId `com.kalori.journal` aynı; versionName `1.0.0`, versionCode 6 (önceki 5), cache `kalori-static-v131`. Eski cache v130 temizliği test edildi. Journal, backup, sağlık, native Activity, arama ve ham gıda dosyaları değişmedi.
- Geçmiş öğün ve eski planları toplu değiştirme/silme yok. Kaynak artık bulunmadığında plan satırı korunur, enerji bilinmiyor uyarısı gösterilir. V3 restore ve Chromium sentetik tarihsel kayıt testi geçti.

## Gerçek koşular
Node 52/52, Python 113/113, JS sözdizimi 13/13, `verify_pre_apk.py --release` exit 0; Java 21 üzerindeki javac --release 17 stub ve JVM Activity davranış testleri, OFF 85 ürün sıfır hata. Chromium 17 aile (önceki 16 + V1.0 legacy), 427/427 ölçülü kayıt dört ayrı koşu, 32/32 önceki öğün, 436/436 katalog, 128/128 yemek, 741/741 hesaplayıcı (305 kişisel sentetik dahil), 432/432 menü alternatifi, 40/40 yerleşim, 88/88 dokunma, 1544 görünür kontrol, 28/28 **elle stage edilen statik asset** eşitliği. Chromium bellek içi, taklit ağ/depolama, SW kapalı. Native kabul değildir. Gerçek Gradle generated/merged asset kontrolü henüz yok.

## Açık yayın kapıları
JDK17, Gradle8.9, Android SDK35/platform-tools/build-tools35.0.0, AndroidX WebKit bağımlılığı erişimi, gerçek Gradle derlemesi ve generated/merged asset eşitliği, imza devamlılığı/versiyon, fiziksel cihaz veya emülatör testleri, SAF/PDF, TalkBack/%200, offline açılış, eski köken göçü, güç kesintisi, gerçek barkod ağı. Mevcut Java 21 JDK17 yerine gerçek kabul sayılmaz. Gradle ve SDK resmi indirmeleri DNS çözümleme hatası verdi. Bu ortamda gerçek APK üretilmedi. Diğer veri kaynaklarının dağıtım koşullarına (OFF ODbL/atıf, USDA CC0) uyum mevcut kaynak belgelerine göre ayrıca yayın öncesi teyit edilmeli; kaynak denetimi tek başına hukuki onay değildir.

## Sonraki işlem — yalnız nihai Android kabulü
Kapsam dondurulmuştur; yeni katalog/özellik geliştirme yok. Tam araç zinciri sağlanınca mevcut `tools/verify_pre_apk.py --release` ve Android derleme kapılarını tekrar doğrula. `:app:mergeDebugAssets` ve `:app:compileDebugJavaWithJavac` ile 28 kaynak→generated→merged eşitliği kanıtlanmadan APK teslimi yok. Uygun imzalama, paket kimliği ve sürüm kontrolüyle tek V1.0 APK, gerçek cihaz kabulü; eksik kapı varsa BLOKLU kal. Actions, Work, uzak yazma, otomasyon değişikliği yok. Üretim/mağaza sürümü ile debug APK ayrımı korunur. Eski kurulu APK ile imza eşleşmezse uygulamayı kaldırmaya zorlama; kullanıcı verilerini koru.
