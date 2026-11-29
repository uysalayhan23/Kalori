# Kalori: kullanıcıyı yormayan tek son kabul süreci

Bu kayıt, kullanıcının **ara APK gönderme ve tekrar tekrar telefonda test yaptırma yasağını** kalıcı olarak uygular. Her geliştirme turu yeni test, düzeltme ve kaydedilmiş kaynak kod sağlayabilir; hiçbir ara tur kullanıcıdan APK kurmasını veya test yapmasını istemez. "Mükemmel" ifadesi, doğrulanmamış başarı iddiası değil, aşağıdaki nesnel kalite kapıları ve açık hataların kapatılması hedefidir.

## Otomatik tamamlanması gereken kapılar

- [ ] **Besin kütüphanesi:** kaynak sayıları, kaynak/lisans kimliği, yinelenen kayıtlar, yüzlerce besin ölçümü, eksik/null değerler, geçerli porsiyon gramı, kuru/çiğ/pişmiş temelinin açık sunumu; Türkçe temel ve yazım hatalı sorgular; tıklanabilir porsiyon → doğru gramaj → günlüğe doğru enerji. "2 yumurta", "1 bardak su", "şişe su", "gazoz" ve "salata" çevrimdışı arama sapmaları test-first onarıldı; bu, bulunmayan her yemeğin bilimsel porsiyon/veri garantisi değildir.
- [ ] **Öğün ve su:** hızlı ekle, aynı gün çoklu öğün, düzenleme/silme, gün değiştirme, sıfır kcal ile bilinmeyen kcal ayrımı, kısmi besin değerleri, uygulama yeniden başlatma ve depolama dolu/hatalı senaryolar. Kaynakta sıfır enerjili/makroları çelişkisiz OFF içecekleri ml ve 0 kcal olarak günlüğe kaydediyor; birimi belirsiz pozitif kalorili sıvılar için tahmin yapılmıyor. Android gerçek cihaz doğrulaması henüz yapılmadı.
- [ ] **Tansiyon/adet:** tarih ve saat, geriye dönük kayıt, değişiklik/silme, geçersiz ölçü engeli, dönem çakışmaları, yerel PDF çıktısı ve kişisel bilgi gizliliği. Çakışan dönem engeli, eski sekmeden düzenleme/silme engeli, aralığa kesişen dönem filtresi ve PDF HTML/XSS testleri yerelde geçti; Android yazdırma arayüzündeki gerçek PDF dosyası henüz cihaz/emülatörde doğrulanmadı.
- [ ] **Yedekleme:** tek dosyalık beslenme/su/tansiyon/adet/profil/özel yiyecek/menü planı dışa aktarma ve güvenli geri yükleme; v1/v2 eski sürümden yükseltme; kısmi/kötü JSON'un eski veriyi bozmaması; tüm altı bölüm için saklama bütünlüğü. v3 birim/DOM testleri tamamlandı; cihaz/emülatör doğrulaması bekliyor.
- [ ] **Arayüz:** beş sekme, ilk ekranda az dokunuş, maksimum 8 sonuç, klavye/ekran okuyucu etiketleri, uzun metin/200% yazı, 320–430 px ekran, tekrarlanan yanlış dokunuş ve sonsuz liste olmaması. Uzun öğün geçmişinin 8'li sayfalama/tarih seçimi DOM testleri geçti. Uzun kaynağa ait porsiyonlar ilk 6 + açılır diğerleri şeklinde sadeleştirildi. Öğün aramasındaki 24'ten sonraki eşleşmeler artık Önceki/Sonraki ile erişilebilir ve yeni sorgu sayfayı sıfırlar; doğrudan açılan yiyecekler de seçime ekleniyor. OFF sıvı arama etiketleri enerji birimi belirsizliğini dürüstçe gösteriyor. Gerçek tarayıcı/emülatör ekran QA'sı henüz yok.
- [ ] **Ağ ve güvenlik:** çevrimdışı ilk açılış, kullanıcı istemedikçe ağ araması yapılmaması, sağlam URL/HTML içeriği, API hata/zaman aşımı ve hız sınırlaması, Android WebView güvenliği ve gereksiz izinlerin olmaması.
- [ ] **Cihaz davranışı:** Android Java/JVM testleri, yerel Gradle derlemesi, imza/paket/sürüm kontrolü; mümkünse otomatik Android emülatör kurulum-yükseltme/geri dönüş/çevrimdışı deneyimi; erişilemeyen platformları bloklu olarak raporla, geçmiş sayma.
- [ ] **Regresyon:** tüm Python/Node/UI akış testleri ve yapı/statik kontroller temiz; açık kritik/yüksek öncelikli hata, veri kaybı veya geri dönüşsüz değişiklik yok.

## Tek son teslim kuralı

1. Yukarıdaki maddelerden kullanılabilir otomasyonla doğrulanabilenleri yeşile çevir. İnceleme bulgusunu testle yeniden üret, düzelt, tekrar test et; yalnız kontrol listesi yazıp bırakma.
2. Çalışma ortamı fiziksel Android telefonu veya gerçek cihaz altyapısı sunmuyorsa bunu açıkça **engelli/gerçek cihazda doğrulanmadı** olarak kaydet. Bu, ara APK istemenin bahanesi değildir.
3. Bütün yapılabilir otomatik testler tamamlanana, yüksek öncelikli hata kalmayana ve profesyonel UI/UX gözden geçirmesi bitene kadar **APK üretip kullanıcıya gönderme**. Gerekli dahili build çıktıları yalnız test aracıdır.
4. Tek final adayında paket kimliği, artan `versionCode`, imza devamlılığı, kaynak/geri dönüş paketi ve test kayıtlarını kontrol et. Kullanıcıdan yalnızca **bir defalık son Android kabul testi** iste; iPhone bunun ardından değerlendirilir.

Mevcut durum: v0.4.0 geniş USDA kataloğu ve mevcut otomatik testler bulunuyor. Yukarıdaki kapıların tümü henüz tamamlanmadı. Bu doküman otomatik olarak "geçti" işareti üretmez; her işaret somut test kanıtı gerektirir.
