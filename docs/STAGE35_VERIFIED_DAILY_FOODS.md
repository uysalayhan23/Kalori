# Stage35 — verified daily choices; unresolved package measurements

Base tree 1cadd520d3d01b676cc225a3c729d5668fc14783. Local only; RELEASE_BLOCKED.
Six new Turkish selection mappings from existing USDA FNDDS 2021–2023 CC0 dataset, exact FDC identifiers, English names, per-100g nutrients and weighed measures. No data import or raw nutrient modification. Details in stage35-additions.json (QA). Source reference for each is https://fdc.nal.usda.gov/food-details/<FDC ID>/nutrients.

Package review (2026-12-03):
- Billur 8690771130109: https://billurtuz.com.tr/documents/Billur_tuz_katalog.pdf#page=4 indexed manufacturer catalog confirms 500 g, separate carton 8690771130116. Direct PDF access returned challenge; no screenshot verification. Retail cross-check https://iyas.com.tr/billur-tuz-rafine-iyotlu-sofra-tuzu-500-gr-2077-p-143769. Nutrition conflict not resolved; no portion added. Full salt container is not a recommended serving.
- Tadım 8690787251010 and 8690787261033: https://erbamarket.com.tr/kategoriler/atistirmalik/kuruyemis-1/aycekirdegi lists each 180g; https://www.tadim.com.tr/ay-cekirdegi-siyah and https://www.tadim.com.tr/bol-tuzlu show distinct nutrient declarations; edible kernel yield not established. Never treat shell-on package as edible weight.
- Dost 8695077105011, 8695077004369; Kerem 8695077007018: BİM https://www.bim.com.tr/?Bim_AktuelTarihKey=1730 lists 1500g half-fat yoghurt and 300g labne, but exact barcode/nutrient/variant evidence insufficient. https://www.icerir.com/dost-yogurt-icindekiler-kalori-besin-ogeleri.html historic different sizes, producer variation. No correction.
- Lifalif 8690526069500: https://www.sariyermarket.com/eti-lifalif-yulaf-ezmesi-500-gr exact GTIN and size; prior nutrient conflict remains. No correction.
- Yurdum 8695077000873 and Bol Bol 8695077124685: exact label insufficient. No correction. Eker1500/200ml unresolved. No new liquid product activated.

All nine unresolved rows preserved; no guesses. Prior Pınar approved version, raw OFF, historic journal, 43 PRNT release blockers unchanged. v125 offline shell; tests adjusted only expected catalogue totals and cache version. Stage35 test deliberately failed before mapping then passed. Chromium is in-memory/mocked storage/network, SW off; no native Gradle/device acceptance.
