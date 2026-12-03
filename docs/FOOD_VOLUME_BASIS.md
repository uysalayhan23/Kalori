# Explicit mass and volume food nutrition — round 45, stage 7

A nutrient declared per 100 g is scaled only by grams. A nutrient declared per 100 ml is scaled only by milliliters. No density, gram equivalence, or mass is inferred. Existing USDA and OFF snapshots and historical meal totals are not rewritten. The mass-only menu idea editor refuses volume-based foods; personal food editing currently remains mass-only and cannot overwrite a volume-based sourced record.

## Eker source record

- Manufacturer: https://eker.com/urundetay/ayran/eker-ayran-1000-ml — 1000 ml bottle; nutrition per 100 ml: 35 kcal, 2 g protein, 2.1 g fat, 2.1 g carbohydrate.
- Corroborating supplier identity and nutrition: https://turkishonlinemarket.co.uk/en/eker-1000-ml-yoghurt-drink-bimarket — GTIN 8691316520119, 1000 ml and same per-100-ml values. Turkish retailer GTIN: https://www.asyasanalmarket.com/eker-ayran-pet-sise-1000-ml-16-35158.
- Reviewed 2026-12-02. No claim of stock availability. The 1000 ml bottle is an explicit selectable net-package measure, not a consumption recommendation. A user may choose a fraction or enter ml directly. The two 200 ml manufacturer variants have different nutrition tables and ambiguous GTIN mappings in third-party sources; they are not activated.

## Storage and acceptance

- `basis: per_100ml` and canonical source `milliliters` measures never use a `grams` field. Legacy DOM input ID `grams` is retained for compatibility; its label and internal quantity/unit are bound to the selected food. A gram deep link is never applied to a volume record; package values never default automatically.
- New volume diary entries store `measuredVolumeMl` and `nutritionBasis: per_100ml` as well as the original portion text and calculated nutrient totals. Old mass entries have no new required field. The existing six-section v3 backup retains these fields and validates finite, positive in-range volume. No backup version change or migration is needed.
- Unknown community liquid basis remains blocked; an explicit volume source requires manufacturer/supplier verification metadata, and canonical record identity is required for source measures.
- Tests: `tests/food-quality.test.cjs`, `tests/turkish-daily-food.test.cjs`, `tests/meal-builder-cross-screen.test.cjs`, `tests/barcode-offline-catalog.test.cjs`, `tests/backup-v3.test.cjs`, `tools/verify_volume_browser.py`. Browser checks load exact local source in memory; they do not establish native WebView or physical Android acceptance.

### 45. tur / aşama 8: Kişisel hacim kaydı
- `foods.html`: açık `per_100g` / `per_100ml` seçimi, birim değişiminde enerji değerini temizleme. Yeni kişisel kayıt `source:user`, `verification:user_declared` ile işaretlenir; üretici doğrulaması değildir. Kaynaklı sıvılar düzenlenemez. Sıvı kaydı birim olarak dönüştürülmez; kullanıcı yeni temelde değeri yeniden girmelidir.
- `food-quality.js` ve `full-backup.js`: kişisel hacim kaydı için özel kimlik/beyan kontrolü; kaynak barkodu, üretici kaynak bağlantısı, kaynak porsiyonları veya katalog override'ı taşıyan hacimli kişisel kayıt kabul edilmez. Menü gram koruması devam eder. Mevcut v3 şema sürümü değişmez.
- Gerçek Chromium testinde formun `reset` düğmesi yerleşik metodu gölgeliyordu. `HTMLFormElement.prototype.reset.call` geri dönüşüyle hata giderildi.
- `tests/personal-volume.test.cjs` ve `tools/verify_personal_volume_browser.py`: kişisel kayıt oluşturma/düzenleme, birim değişimi, v3 aktarımı, gerçek öğün, tarihsel gram kaydı.
