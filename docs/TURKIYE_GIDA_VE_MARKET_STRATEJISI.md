# Türkiye odaklı yiyecek ve market kapsamı

Kalori'nin hedef kitlesi Türkiye'de yaşayan Türkçe konuşan kullanıcılardır. Beslenme
ve öğün ekleme ekranlarında Türk mutfağı ile Türkiye'deki ürün/markalar önceliklidir;
besin verisinin asıl kaynağı, doğruluk kuralı ve eski kayıt formatı değişmez.

## Beş market ve Türk markaları

- Market seçimi: **BİM, A101, ŞOK, Migros, Anpa Gross**. Seçim, bir ürünün her
  mağazada bugün satıldığını **iddia etmez**. `reportedMarketTags` yalnızca
  Open Food Facts (OFF) topluluğunun ürün için yazdığı `stores` alanından,
  tam market adı eşleşmesiyle türetilir. Ham `reportedStores` korunur.
- `store` başka bir alandır: kullanıcının kendi kaydındaki isteğe bağlı satış
  yeri veya önceden oluşturulmuş özel etiket. OFF bilgisi bu alana aktarılmaz,
  üretici markasından market ilişkisi çıkarılmaz. **Dost** markası tek başına
  BİM market bildirimi veya güncel stok kanıtı değildir.
- Gerçek katalogda bulunan **Ülker, Eti, Torku, Dost, Pınar, İçim, Tadım,
  Züber, Kızılay, Beypazarı, Altınkılıç, Uludağ** gibi markalar aranabilir;
  yazım varyantları (`ETİ` / `Eti`, `Pinar` / `Pınar`) Türkçeye duyarlı
  karşılaştırmayla aynı kullanıcı seçimine bağlanabilir. Bu liste tüm
  markaların veya ürünlerinin tek markette bulunduğu anlamına gelmez.
- Kaynağı olmayan zincir/marka eşleşmesinde liste boş durum gösterir; ürün,
  barkod, besin değeri, gram porsiyon veya stok **üretilmez**.

## Veri kanıtı, lisans ve büyüme sınırı

- OFF çevrimdışı katalog, son alınabilen Türkiye etiketli ve 100 g/100 ml
  enerji alanı mevcut **85 gerçek topluluk kaydı** içerir. OFF verisi ODbL
  lisanslıdır; `sourceReference`, barkod, özgün besin/gram alanları korunur.
  Topluluk bilgisi **ambalaj üzerinde doğrulanmalıdır**.
- İçerikte `reportedStores` bildirimi olan kayıt sayısı sınırlıdır. Son
  ithal edilen örnekle BİM için 8; A101, ŞOK ve Migros için birer eşleşme;
  Anpa Gross için sıfır eşleşme bulunur. Bir ürün birden çok markette
  bildirilebilir; bu rakamlar kapsam göstergesidir, stok göstergesi değildir.
- 13.224 USDA FNDDS/SR Legacy kaydı teknik olarak kullanılabilir kalır; Türk
  mutfağının aynı tarif/marka/eşdeğerini ispatlamadan Amerikan yemeğiyle
  bir tutulmaz. Yaklaşık yerel tarifler *yaklaşık* kalır.
- Ağ araması yalnız kullanıcı düğmeyle istediğinde yapılır. Türkiye odaklı
  OFF keşif sonuçları yine kaynak ve besin temeli kontrolünden geçer; verinin
  boş olması 0 kcal anlamına gelmez. Sıvılarda g ↔ ml çevrimi uydurulmaz.
- Yalnız marketin resmî ürün sayfasının varlığı, **kcal/100 g**, tüm makrolar
  veya kaynak porsiyonunu kanıtlamaz. Gelecekte yeni paketli ürün eklemek
  için barkod + lisanslı/açık besin etiketinin aynı ürünü doğrulaması gerekir;
  `quantity` paket büyüklüğü, otomatik bir porsiyon tahmini değildir.

## Gerçek market/marka araştırması için başlangıç kaynakları

Bu bağlantılar mağaza/marka varlığını gösterir; ürünün anlık stoku veya
besin değerinin toplu ithalat izni anlamına gelmez.

- [BİM resmî markalar — süt ve süt ürünleri](https://www.bim.com.tr/Markalar/2/sut-ve-sut-urunleri.aspx)
- [A101 Kapıda — süt ürünleri](https://www.a101.com.tr/kapida/sut-urunleri-kahvaltilik/sut)
- [ŞOK — Mis ürünleri](https://www.sokmarket.com.tr/mis-sut-urunleri-sgrp-157630)
- [Migros — Migros markalı yoğurt](https://www.migros.com.tr/migros-homojenize-yogurt-2500-g-p-bee147)
- [Anpa Gross resmî site ve reyonları](https://www.anpagross.com/hakkimizda/)
- [Ülker resmî ürünler](https://www.ulker.com.tr/tr/tum-urunler)
- [Open Food Facts veri kaynağı ve lisansı](https://world.openfoodfacts.org/)

## Korunacak yazılım sözleşmeleri

Marka/market filtreleri yalnız listede gösterimi değiştirmeli; özel yiyecek
kütüphanesinin `kalori_food_library_v1`, günlüğün `kalori_journal_v1` ve altı
bölümlü v3 yedeğin biçimi, mevcut kaynak kimlikleri, kcal ve tüm eski Android
geçiş korumaları değiştirilmemelidir. Sıfır sonuç ekranı tekrar arama/marka
temizleme seçeneği sunmalı; sonsuz kaydırma veya otomatik ağ çağrısı olmamalıdır.
