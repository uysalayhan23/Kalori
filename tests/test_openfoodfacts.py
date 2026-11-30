#!/usr/bin/env python3
"""Offline no-dependency tests for OFF importer. Run: python -m unittest discover -s tests -p 'test_*.py'"""
import unittest,sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from import_openfoodfacts import row_to_product, reported_market_tags

class OFFTests(unittest.TestCase):
    def valid(self):
        return {"code":"8691234567890","product_name_tr":"Test gofret",
                "brands":"Örnek Marka","stores":"Örnek mağaza","countries_tags":"en:turkey",
                "energy-kcal_100g":"490","proteins_100g":"7.2",
                "fat_100g":"21","carbohydrates_100g":"68"}
    def test_parses_and_preserves_nutrients(self):
        obj=row_to_product(self.valid())
        self.assertEqual(obj["kcal"],490)
        self.assertEqual(obj["protein"],7.2)
        self.assertEqual(obj["verification"],"community_reported")
        self.assertEqual(obj["store"],"")
        self.assertEqual(obj["reportedStores"],"Örnek mağaza")
        self.assertEqual(obj["barcode"],"8691234567890")
    def test_brand_survives_import(self):
        obj=row_to_product(self.valid())
        self.assertEqual(obj["brand"],"Örnek Marka")
    def test_turkish_market_tags_are_directly_sourced_not_inferred_from_brand(self):
        row=self.valid();row["brands"]="Dost, Ülker";row["stores"]="BİM, a101, ŞOK Marketler, Migros Jet, Anpa Gross Market"
        obj=row_to_product(row)
        self.assertEqual(obj["reportedStores"],row["stores"])
        self.assertEqual(obj["reportedMarketTags"],["BİM","A101","ŞOK","Migros","Anpa Gross"])
        row["stores"]=""
        self.assertEqual(row_to_product(row)["reportedMarketTags"],[])
        self.assertEqual(row_to_product(row)["store"],"")
    def test_market_substring_collision_does_not_invent_merchant(self):
        self.assertEqual(reported_market_tags("Bimer, BİMKAR, migroskop, şokleyici, Anpa Grossier"),[])
        self.assertEqual(reported_market_tags("Bim; Şok; Migros"),["BİM","ŞOK","Migros"])
    def test_turkish_name_whitespace_falls_back_to_original_name(self):
        row=self.valid();row["product_name_tr"]="   ";row["product_name"]="Yulaf ezmesi"
        self.assertEqual(row_to_product(row)["name"],"Yulaf ezmesi")
    def test_quantity_is_not_misrepresented_as_brand(self):
        row=self.valid();row["brands"]="50 g"
        self.assertEqual(row_to_product(row)["brand"],"")
    def test_bundled_turkish_retailer_tags_are_source_grounded(self):
        """A packaged UI must not guess the store based on Turkish-looking brands."""
        data=(Path(__file__).resolve().parents[1]/"packaged-foods.js").read_text(encoding="utf-8")
        products=json.loads(data.split("globalThis.KaloriPackagedFoods=",1)[1].strip()[:-1])
        for product in products:
            self.assertEqual(product.get("reportedMarketTags"),
                             reported_market_tags(product.get("reportedStores","")),
                             product.get("barcode"))
            self.assertEqual(product.get("store"),"",product.get("barcode"))
            self.assertNotRegex(product.get("brand",""),r"^\d+\s*(?:g|kg|ml|l)$")
    def test_country_tags_with_spaces(self):
        row=self.valid();row["countries_tags"]="en:france, en:turkey"
        self.assertIsNotNone(row_to_product(row))
    def test_not_marking_stores_verified(self):
        obj=row_to_product(self.valid())
        self.assertNotIn("Örnek mağaza",obj["name"])
    def test_missing_energy_rejected(self):
        row=self.valid();row["energy-kcal_100g"]=""
        self.assertIsNone(row_to_product(row))
    def test_non_turkey_rejected(self):
        row=self.valid();row["countries_tags"]="en:france"
        self.assertIsNone(row_to_product(row))
    def test_missing_macro_preserved_null(self):
        row=self.valid();row["fat_100g"]=""
        self.assertIsNone(row_to_product(row)["fat"])
    def test_zero_energy_chocolate_rejected(self):
        row=self.valid();row["product_name_tr"]="Çikolata";row["energy-kcal_100g"]="0"
        self.assertIsNone(row_to_product(row))
    def test_generic_unknown_name_rejected(self):
        row=self.valid();row["product_name_tr"]="unknown"
        self.assertIsNone(row_to_product(row))
    def test_valid_zero_energy_water_allowed(self):
        row=self.valid();row["product_name_tr"]="Su";row["energy-kcal_100g"]="0"
        row["proteins_100g"]="0";row["fat_100g"]="0";row["carbohydrates_100g"]="0"
        self.assertEqual(row_to_product(row)["kcal"],0)
    def test_bad_barcode_rejected(self):
        row=self.valid();row["code"]="bad"
        self.assertIsNone(row_to_product(row))
if __name__=="__main__":unittest.main()
