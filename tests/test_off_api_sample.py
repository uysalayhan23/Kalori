#!/usr/bin/env python3
"""Offline mapping tests for the bounded OFF API importer: no network requests."""
import io,json,sys,tempfile,unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from fetch_off_turkey_sample import from_api,main
from import_openfoodfacts import row_to_product

class APISampleTests(unittest.TestCase):
    def test_expanding_catalog_never_replaces_existing_sourced_product(self):
        """A poorer new community snapshot must not rewrite a shipped barcode."""
        barcode="8691234567890"
        original={"id":"off-"+barcode,"barcode":barcode,"name":"Özgün ürün",
                  "brand":"Özgün marka","kcal":200,"protein":4.8,
                  "sourceReference":"https://world.openfoodfacts.org/product/"+barcode,
                  "reportedStores":"BİM","reportedMarketTags":["BİM"]}
        response={"products":[
            {"code":barcode,"product_name_tr":"Değişmiş topluluk adı",
             "brands":"Yeni marka","countries_tags":["en:turkey"],
             "nutriments":{"energy-kcal_100g":300}},
            {"code":"8691234567883","product_name_tr":"Yeni doğrulanabilir kayıt",
             "brands":"Yeni marka","countries_tags":["en:turkey"],
             "nutriments":{"energy-kcal_100g":120}}
        ]}
        with tempfile.TemporaryDirectory() as directory:
            output=Path(directory)/"packaged-foods.js"
            prefix="globalThis.KaloriPackagedFoods="
            output.write_text(prefix+json.dumps([original],ensure_ascii=False)+";\n",encoding="utf-8")
            stream=io.BytesIO(json.dumps(response,ensure_ascii=False).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                main()
            products=json.loads(output.read_text(encoding="utf-8").split(prefix,1)[1].strip()[:-1])
            self.assertEqual(len(products),2)
            self.assertEqual(next(p for p in products if p["barcode"]==barcode),original)

    def test_maps_off_v2_nutriments_and_provenance(self):
        item={"code":"8691234567890","product_name_tr":"Örnek Gofret",
              "brands":"Örnek Marka","countries_tags":["en:turkey","en:germany"],
              "stores":"Örnek mağaza","nutriments":{"energy-kcal_100g":490,"proteins_100g":7,
              "fat_100g":21,"carbohydrates_100g":68}}
        product=row_to_product(from_api(item))
        self.assertEqual(product["kcal"],490)
        self.assertEqual(product["brand"],"Örnek Marka")
        self.assertEqual(product["store"],"")
        self.assertEqual(product["verification"],"community_reported")
        self.assertEqual(product["sourceReference"],"https://world.openfoodfacts.org/product/8691234567890")
    def test_api_missing_energy_is_not_invented(self):
        item={"code":"8691234567890","product_name":"Örnek","countries_tags":["en:turkey"],"nutriments":{}}
        self.assertIsNone(row_to_product(from_api(item)))
    def test_api_non_turkey_is_rejected(self):
        item={"code":"8691234567890","product_name":"Example","countries_tags":["en:france"],
              "nutriments":{"energy-kcal_100g":300}}
        self.assertIsNone(row_to_product(from_api(item)))

if __name__=="__main__":unittest.main()
