/* Kalori - shared food catalog (offline). No data is labeled clinically verified without record-specific traceable references. */
(function(root){'use strict';
const samples={
'Tahıllar ve unlu mamuller':[['Beyaz ekmek',265],['Tam buğday ekmeği',247],['Bulgur, pişmiş',83],['Pirinç pilavı',170],['Bulgur pilavı',150],['Makarna, pişmiş',158],['Yulaf ezmesi, kuru',389],['Simit',330],['Lavaş',290],['Mısır, haşlanmış',96]],
'Sebze ve meyveler':[['Domates',18],['Salatalık',15],['Havuç',41],['Patates, haşlanmış',87],['Brokoli',34],['Ispanak',23],['Elma',52],['Muz',89],['Portakal',47],['Mandalina',53],['Çilek',32],['Üzüm',69],['Karpuz',30],['Avokado',160]],
'Bakliyat ve kuru yemişler':[['Mercimek, pişmiş',116],['Nohut, pişmiş',164],['Kuru fasulye, pişmiş',127],['Barbunya, pişmiş',127],['Ceviz',654],['Badem',579],['Fındık',628],['Yer fıstığı',567]],
'Süt ürünleri ve yumurta':[['Süt, tam yağlı',61],['Yoğurt, sade',61],['Kefir, sade',60],['Ayran',37],['Beyaz peynir',264],['Kaşar peyniri',404],['Yumurta, haşlanmış',155]],
'Et yemekleri':[['Izgara köfte',245],['İnegöl köfte',250],['Kasap köfte',255],['Sulu köfte',140],['İzmir köfte',155],['Kadınbudu köfte',235],['Et sote',165],['Sac kavurma',220],['Et kavurma',270],['Orman kebabı',145],['Fırın kebabı',235],['Tandır',250],['Kuzu şiş',245],['Dana şiş',210],['Etli güveç',150],['Etli türlü',125],['Kıymalı patates',145],['Kıymalı kabak dolması',130],['Ali nazik kebabı',190],['Beyti kebabı',255],['Patlıcan kebabı',215],['Cağ kebabı',260],['Testi kebabı',175],['Elbasan tava',190]],
'Tavuk yemekleri':[['Izgara tavuk göğsü',165],['Tavuk şiş',180],['Tavuk sote',145],['Tavuk kavurma',205],['Fırında tavuk',195],['Fırında tavuk ve patates',170],['Tavuklu güveç',135],['Tavuk haşlama',125],['Tavuk tandır',195],['Tavuk döner',205],['Tavuklu pilav',180],['Tavuklu makarna',190],['Tavuklu sebze yemeği',125],['Tavuklu nohut',160],['Tavuk çorbası',65],['Terbiyeli tavuk çorbası',75],['Çıtır tavuk',255],['Tavuk köfte',175],['Tavuk kanat, fırında',245]],
'Balık ve deniz ürünleri':[['Levrek, ızgara',125],['Çipura, ızgara',135],['Hamsi tava',230],['Hamsi buğulama',120],['Hamsili pilav',195],['Palamut, fırında',175],['Palamut tava',235],['Uskumru, ızgara',205],['Alabalık, fırında',165],['Mezgit tava',205],['Mezgit buğulama',100],['Somon, ızgara',210],['Somon, fırında',205],['Balık buğulama',115],['Balık köftesi',175],['Balık çorbası',65],['Karides güveç',135],['Karides tava',185],['Kalamar tava',225],['Ahtapot salatası',115]],
'Et, balık ve alternatifler':[['Tavuk göğsü, pişmiş',165],['Dana eti, pişmiş',250],['Somon, pişmiş',206],['Ton balığı, suda',116],['Tofu',76]],
'Türkiye mutfağı · yöresel ve özel çorbalar':[['Düğün çorbası',85],['Beyran çorbası',105],['Arabaşı çorbası',90],['Analı kızlı çorbası',115],['Yuvalama çorbası',120],['Lebeniye çorbası',95],['Yüksük çorbası',100],['Tutmaç çorbası',105],['Toyga çorbası',75],['Ayran aşı çorbası',75],['Soğuk ayran aşı',65],['Ovmaç çorbası',95],['Erişteli yeşil mercimek çorbası',105],['Kesme çorbası',105],['Şehriyeli tavuk çorbası',75],['Terbiyeli köfte çorbası',110],['Kelle paça çorbası',95],['Paça çorbası',95],['Tirit çorbası',115],['Püşürük çorbası',105],['Mahluta çorbası',80],['Sıkıcık çorbası',110],['Kulak çorbası',100],['Topalak çorbası',110],['Ebegümeci çorbası',55],['Isırgan otu çorbası',60],['Bamya çorbası',70],['Kara lahana çorbası',80],['Mısır çorbası',80],['Balık çorbası, terbiyeli',70],['Badem çorbası',125],['Saray çorbası',95],['Sütlü mantar çorbası',85],['Kremalı brokoli çorbası',95],['Köz patlıcan çorbası',80],['Közlenmiş biber çorbası',75],['Kabak çorbası',65],['Zerdeçallı mercimek çorbası',80],['Yoğurtlu buğday çorbası',85],['Ekşili köfte çorbası',110]],
'Türkiye mutfağı · çorbalar':[['Mercimek çorbası',70],['Ezogelin çorbası',65],['Tarhana çorbası',62],['Yayla çorbası',65],['İşkembe çorbası',80],['Domates çorbası',45]],
'Türkiye mutfağı · ana yemekler':[['Kuru fasulye yemeği',140],['Nohut yemeği',150],['İmam bayıldı',120],['Karnıyarık',145],['Zeytinyağlı taze fasulye',90],['Etli yaprak sarma',160],['Zeytinyağlı yaprak sarma',155],['Mantı, yoğurtlu',190],['İçli köfte',230],['Çiğ köfte, etsiz',180],['Lahmacun',230],['Adana kebap',270],['İskender kebap',260],['Hünkar beğendi',180],['Tas kebabı',155],['Türlü',100],['Menemen',100],['Mücver',170],['Kısır',180],['Mercimek köftesi',160],['Etli dolma',140]],
'Türkiye mutfağı · hamur işleri':[['Su böreği',300],['Sigara böreği',320],['Gözleme, peynirli',260],['Poğaça, peynirli',330],['Pide, kıymalı',250],['Katmer',350],['Bazlama',260]],
'Türkiye mutfağı · tatlılar':[['Baklava',430],['Sütlaç',135],['Kazandibi',170],['Künefe',340],['Revani',300],['İrmik helvası',340],['Aşure',170],['Lokma',370],['Güllaç',150]],
'İçecekler':[['Su',0],['Çay, şekersiz',1],['Türk kahvesi, şekersiz',5],['Filtre kahve, şekersiz',1],['Portakal suyu',45]]};
const foods=Object.entries(samples).flatMap(([category,items])=>items.map(([name,kcal],i)=>({id:'seed-'+category+'-'+i,name,category,kcal,source:'estimate',verification:'unverified',basis:'per_100g_unspecified_recipe',sourceReference:null,protein:null,fat:null,carbs:null}))); 
// Preserve historical source IDs and raw values; never offer unsourced estimates for new records.
// Individual public manufacturer/supplier label facts, checked 2026-12-02.
// No inferred total carbohydrates, no generic bakery simit or cheese slice conversion.
const labels=[
  {
    "id": "label-8690347010958",
    "barcode": "8690347010958",
    "name": "Trakya tam yağlı kaşar peyniri",
    "brand": "Kaanlar",
    "quantity": "225 g",
    "category": "Paketli market ürünleri",
    "kcal": 333,
    "fat": 25,
    "protein": 23.4,
    "carbs": null,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/",
    "portions": [
      {
        "sourceLabel": "label:8690347010958:portion",
        "label": "1 porsiyon",
        "grams": 45,
        "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/"
      }
    ]
  },
  {
    "id": "label-8690347210419",
    "barcode": "8690347210419",
    "name": "Dilimli tam yağlı kaşar peyniri",
    "brand": "Kaanlar",
    "quantity": "150 g",
    "category": "Paketli market ürünleri",
    "kcal": 341,
    "fat": 27,
    "protein": 24.2,
    "carbs": null,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/",
    "portions": [
      {
        "sourceLabel": "label:8690347210419:portion",
        "label": "1 porsiyon",
        "grams": 45,
        "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/"
      }
    ]
  },
  {
    "id": "label-8690347030017",
    "barcode": "8690347030017",
    "name": "Geleneksel tam yağlı beyaz peynir",
    "brand": "Kaanlar",
    "quantity": "400 g",
    "category": "Paketli market ürünleri",
    "kcal": 253,
    "fat": 20,
    "protein": 16.4,
    "carbs": null,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/",
    "portions": [
      {
        "sourceLabel": "label:8690347030017:portion",
        "label": "1 porsiyon",
        "grams": 60,
        "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/"
      }
    ]
  },
  {
    "id": "label-8690347040139",
    "barcode": "8690347040139",
    "name": "Sürülebilir lor peyniri",
    "brand": "Kaanlar",
    "quantity": "300 g",
    "category": "Paketli market ürünleri",
    "kcal": 181,
    "fat": 13.8,
    "protein": 10.4,
    "carbs": null,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/",
    "portions": [
      {
        "sourceLabel": "label:8690347040139:portion",
        "label": "1 porsiyon",
        "grams": 30,
        "sourceReference": "https://kaanlar.com.tr/urun-kategori/peynirler/page/2/"
      }
    ]
  },
  {
    "id": "label-8690612515041",
    "barcode": "8690612515041",
    "name": "Fırından simit (dondurulmuş)",
    "brand": "SuperFresh",
    "quantity": "400 g",
    "category": "Paketli market ürünleri",
    "kcal": 287,
    "fat": 3.7,
    "protein": 10,
    "carbs": 51,
    "source": "Tedarikçi etiket beyanı",
    "verification": "supplier_label",
    "basis": "per_100g",
    "sourceReference": "https://www.migros.com.tr/superfresh-724-firindan-simit-400-g-p-1128289",
    "portions": [
      {
        "sourceLabel": "label:8690612515041:piece",
        "label": "1 adet (paket ortalaması)",
        "grams": 100,
        "sourceReference": "https://superfresh.com.tr/urun/superfresh-7-24-firindan-simit-4lu-400-g/"
      }
    ]
  },
  {
    "id": "label-8693374254364",
    "barcode": "8693374254364",
    "name": "Nohutlu bulgur pilavı",
    "brand": "Yayla",
    "quantity": "250 g",
    "category": "Paketli market ürünleri",
    "kcal": 171,
    "fat": 5,
    "protein": 4.4,
    "carbs": 25.9,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://www.yaylaagro.com/markalarimiiz/yayla-yemek-hazir",
    "portions": [
      {
        "sourceLabel": "label:8693374254364:whole",
        "label": "1 paket",
        "grams": 250,
        "sourceReference": "https://www.migros.com.tr/yayla-yemek-hazir-nohutlu-bulgur-pilavi-250-g-p-8b0a45"
      },
      {
        "sourceLabel": "label:8693374254364:half",
        "label": "Yarım paket",
        "grams": 125,
        "sourceReference": "https://www.migros.com.tr/yayla-yemek-hazir-nohutlu-bulgur-pilavi-250-g-p-8b0a45"
      }
    ]
  },
  {
    "id": "label-8694918036095",
    "barcode": "8694918036095",
    "name": "Etli nohut (hazır yemek)",
    "brand": "Tada",
    "quantity": "250 g",
    "category": "Paketli market ürünleri",
    "kcal": 130,
    "fat": 7.3,
    "protein": 5.1,
    "carbs": 9.7,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://www.tada.com.tr/urunler/etli-nohut/",
    "portions": [
      {
        "sourceLabel": "label:8694918036095:whole",
        "label": "1 paket",
        "grams": 250,
        "sourceReference": "https://www.tada.com.tr/qr-urun-bilgileri/ta-da-etli-nohut-250-gram"
      },
      {
        "sourceLabel": "label:8694918036095:half",
        "label": "Yarım paket",
        "grams": 125,
        "sourceReference": "https://www.tada.com.tr/qr-urun-bilgileri/ta-da-etli-nohut-250-gram"
      }
    ]
  },
  {
    "id": "label-8690635070022",
    "barcode": "8690635070022",
    "name": "Barbunya pilaki (hazır yemek)",
    "brand": "Tat",
    "quantity": "400 g",
    "category": "Paketli market ürünleri",
    "kcal": 134,
    "fat": 7.8,
    "protein": 4.8,
    "carbs": 10.5,
    "source": "Üretici beyanı",
    "verification": "manufacturer_declared",
    "basis": "per_100g",
    "sourceReference": "https://www.tat.com.tr/tat-barbunya-pilaki-400-gr",
    "portions": [
      {
        "sourceLabel": "label:8690635070022:half",
        "label": "Yarım kutu",
        "grams": 200,
        "sourceReference": "https://www.tat.com.tr/tat-barbunya-pilaki-400-gr"
      },
      {
        "sourceLabel": "label:8690635070022:whole",
        "label": "1 kutu",
        "grams": 400,
        "sourceReference": "https://www.tat.com.tr/tat-barbunya-pilaki-400-gr"
      }
    ]
  },
{
  "id": "label-8691316520119",
  "barcode": "8691316520119",
  "name": "Ayran 1 L",
  "brand": "Eker",
  "quantity": "1000 ml",
  "category": "Paketli market ürünleri",
  "kcal": 35,
  "fat": 2.1,
  "protein": 2,
  "carbs": 2.1,
  "source": "Üretici beyanı",
  "verification": "manufacturer_declared",
  "basis": "per_100ml",
  "sourceReference": "https://eker.com/urundetay/ayran/eker-ayran-1000-ml",
  "barcodeReference": "https://turkishonlinemarket.co.uk/en/eker-1000-ml-yoghurt-drink-bimarket",
  "portions": [
    {
      "sourceLabel": "label:8691316520119:whole",
      "label": "1 şişe (tam ambalaj; porsiyon önerisi değil)",
      "milliliters": 1000,
      "sourceReference": "https://eker.com/urundetay/ayran/eker-ayran-1000-ml"
    }
  ]
},
{
  "id": "label-8691316521079",
  "barcode": "8691316521079",
  "name": "Bardak Ayran 170 ml",
  "brand": "Eker",
  "quantity": "170 ml",
  "category": "Paketli market ürünleri",
  "kcal": 30,
  "fat": 1.5,
  "protein": 2,
  "carbs": 2.1,
  "source": "Üretici beyanı",
  "verification": "manufacturer_declared",
  "basis": "per_100ml",
  "sourceReference": "https://eker.com/urundetay/ayran/eker-bardak-ayran-170-ml",
  "barcodeReference": "https://basdasonline.com/eker-ayran-170ml",
  "portions": [
    {
      "sourceLabel": "label:8691316521079:whole",
      "label": "1 bardak (tam ambalaj; porsiyon önerisi değil)",
      "milliliters": 170,
      "sourceReference": "https://eker.com/urundetay/ayran/eker-bardak-ayran-170-ml"
    }
  ]
},
{
  "id": "label-8690565100530",
  "barcode": "8690565100530",
  "name": "Tam yağlı UHT süt 1 L",
  "brand": "Pınar",
  "quantity": "1000 ml",
  "category": "Paketli market ürünleri",
  "kcal": 60,
  "fat": 3.3,
  "protein": 3,
  "carbs": 4.5,
  "source": "Üretici beyanı",
  "verification": "manufacturer_declared",
  "basis": "per_100ml",
  "sourceReference": "https://www.pinar.com.tr/urunler/detay/Sade-Sut/591/432/0",
  "barcodeReference": "https://www.pinar.com.tr/images/pdf/PERAKENDE31.10.2018.pdf#page=4",
  "sourceVersion": "pinar-8690565100530-2026-12-03-v1",
  "supersedesSourceId": "off-8690565100530",
  "originalSourceReference": "https://world.openfoodfacts.org/product/8690565100530",
  "nutritionCorrection": "Yeni kayıtlar: üretici beyanı, 100 ml için 60 kcal / 3 g protein / 3,3 g yağ / 4,5 g karbonhidrat (2026-12-03). Ham OFF kaydı ve geçmiş öğünler değiştirilmedi.",
  "portions": [
    {
      "sourceLabel": "label:8690565100530:whole",
      "label": "1 kutu (tam ambalaj; porsiyon önerisi değil)",
      "milliliters": 1000,
      "sourceReference": "https://www.pinar.com.tr/images/pdf/PERAKENDE31.10.2018.pdf#page=4"
    }
  ]
}
];
const active=[...labels].map(f=>Object.freeze({...f,portions:Object.freeze(f.portions.map(Object.freeze))}));
root.KaloriFoodCatalog=Object.freeze({version:2,foods:Object.freeze(active),quarantined:Object.freeze(foods.map(Object.freeze))});
})(globalThis);
