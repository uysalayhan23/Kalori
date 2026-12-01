#!/usr/bin/env python3
"""Offline no-dependency tests for OFF importer. Run: python -m unittest discover -s tests -p 'test_*.py'"""
import unittest,sys,json,subprocess,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from import_openfoodfacts import row_to_product, reported_market_tags, valid_existing_product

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
    def test_off_last_modified_source_must_be_an_actual_timestamp(self):
        # An arbitrary community string must not be republished under a
        # trusted-looking source modification date, e.g. a fake stock claim.
        row=self.valid();row["last_modified_datetime"]="Anpa Gross stokta"
        self.assertIsNone(row_to_product(row))
        row=self.valid();row["last_modified_datetime"]="2024-02-30"
        self.assertIsNone(row_to_product(row))
        for stamped in ("1787482638", "2024-02-29", "2024-02-29T12:30:00Z", ""):
            with self.subTest(timestamp=stamped):
                row=self.valid();row["last_modified_datetime"]=stamped
                self.assertIsNotNone(row_to_product(row))
    def test_off_timestamp_cannot_claim_impossible_utc_offset(self):
        # Python datetime.fromisoformat accepts +23:59, but civil time zones
        # never exceed UTC+14. Such text must not be republished as the OFF
        # source modification date, including through additive old-catalog QA.
        for stamped in ("2024-02-29T12:30:00+23:59",
                        "2024-02-29T12:30:00-23:59",
                        "2024-02-29T12:30:00+14:30",
                        # Civil source times do not have a symmetric -14 side:
                        # the negative limit is UTC-12, not UTC-14.
                        "2024-02-29T12:30:00-13:00",
                        "2024-02-29T12:30:00-12:30"):
            with self.subTest(invalid_timestamp=stamped):
                row=self.valid();row["last_modified_datetime"]=stamped
                self.assertIsNone(row_to_product(row))
                old=row_to_product(self.valid());old["lastModified"]=stamped
                self.assertFalse(valid_existing_product(old))
        for stamped in ("2024-02-29T12:30:00+14:00",
                        "2024-02-29T12:30:00-12:00",
                        "2024-02-29T12:30:00+03:00"):
            with self.subTest(valid_timestamp=stamped):
                row=self.valid();row["last_modified_datetime"]=stamped
                self.assertIsNotNone(row_to_product(row))
    def test_source_modified_date_cannot_claim_a_distant_future_update(self):
        # The importer previously accepted any 1..11 digit Unix timestamp
        # and syntactically valid ISO date.  A community row could claim an
        # update in the year 2099/5138 and have its lastModified published
        # as real OFF source provenance.  Reject impossible future evidence
        # for both new imports and otherwise intact historical catalogs.
        for claimed in ("4102444800", "99999999999", "2099-01-01",
                        "2099-01-01T00:00:00Z",
                        "2099-01-01T12:30:00+14:00",
                        # Conversion to UTC must also reject boundary dates
                        # that underflow/overflow datetime's year range.
                        "0001-01-01T00:00:00+14:00",
                        "9999-12-31T23:59:59-12:00"):
            with self.subTest(claimed_future=claimed):
                row=self.valid();row["last_modified_datetime"]=claimed
                self.assertIsNone(row_to_product(row),
                                  "future source date is not verified OFF provenance")
                old=row_to_product(self.valid());old["lastModified"]=claimed
                self.assertFalse(valid_existing_product(old),
                                 "historical reimport must not ratify future source dates")
        row=self.valid();row["last_modified_datetime"]="2024-02-29T12:30:00+14:00"
        self.assertIsNotNone(row_to_product(row),
                             "valid historical positive-offset timestamps stay supported")
    def test_unseen_bidi_direction_marks_cannot_be_published_as_source_labels(self):
        # LRM/RLM and the Arabic Letter Mark are invisible direction controls,
        # just like the previously rejected bidi overrides/isolates. A forged
        # OFF source label could visually reorder product and retailer claims.
        for mark in ("\u200e", "\u200f", "\u061c", "\u206a", "\u206f"):
            for field in ("product_name_tr", "product_name", "brands", "stores",
                          "quantity", "last_modified_datetime", "countries_tags"):
                with self.subTest(mark=hex(ord(mark)),field=field):
                    row=self.valid()
                    if field=="countries_tags":
                        row[field]="en:france"+mark+", en:turkey"
                    else:
                        row[field]=row.get(field,"")+mark
                    self.assertIsNone(row_to_product(row),
                                      "invisible bidi controls cannot become verified OFF source text")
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
    def test_boolean_api_nutrition_is_not_a_real_number(self):
        # The API is JSON, where true/false are distinct from numeric 1/0.
        # Python float(True)==1 and float(False)==0 must not forge a nutrient.
        row=self.valid();row["energy-kcal_100g"]=True
        self.assertIsNone(row_to_product(row))
        row=self.valid();row["energy-kcal_100g"]=False
        self.assertIsNone(row_to_product(row))
        row=self.valid();row["proteins_100g"]=True;row["fat_100g"]=False
        product=row_to_product(row)
        self.assertIsNotNone(product)
        self.assertIsNone(product["protein"])
        self.assertIsNone(product["fat"])
        self.assertEqual(product["kcal"],490)
    def test_conflicting_duplicate_source_barcode_fails_without_replacing_catalog(self):
        # Two community TSV rows for one GTIN with incompatible nutrition
        # cannot be reconciled by silently choosing the last row.
        with tempfile.TemporaryDirectory() as directory:
            source=Path(directory)/"off.tsv"
            output=Path(directory)/"packaged-foods.js"
            source.write_text("code\tproduct_name_tr\tcountries_tags\tenergy-kcal_100g\n"
                              "8691234567890\tKaynaklı ürün\ten:turkey\t490\n"
                              "8691234567890\tKaynaklı ürün\ten:turkey\t123\n",encoding="utf-8")
            proc=subprocess.run([sys.executable,str(Path(__file__).resolve().parents[1]/"tools"/"import_openfoodfacts.py"),
                                 "--input",str(source),"--output",str(output)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,"conflicting source nutrition must be reviewed")
            self.assertFalse(output.exists(),"an ambiguous TSV must not create a false catalog")
    def test_source_nutrient_precision_is_not_silently_rounded_to_zero(self):
        # OFF source fields are measurements, not values the importer may
        # invent by rounding; a small reported value is different from 0.
        row=self.valid()
        row["energy-kcal_100g"]="123.45678"
        row["proteins_100g"]="0.0004"
        row["fat_100g"]="0.12345"
        imported=row_to_product(row)
        self.assertEqual(imported["kcal"],123.45678)
        self.assertEqual(imported["protein"],0.0004)
        self.assertEqual(imported["fat"],0.12345)
    def test_underflowed_positive_source_measurement_is_not_zero(self):
        # float("1e-400") becomes 0.0, but the source did not report zero.
        # Reject unrepresentable source precision rather than forging 0 kcal
        # or a verified zero macronutrient for a packaged product.
        row=self.valid();row["energy-kcal_100g"]="1e-400"
        row["product_name_tr"]="Kaynak içecek"
        self.assertIsNone(row_to_product(row))
        row=self.valid();row["proteins_100g"]="1e-400"
        self.assertIsNone(row_to_product(row))
        row=self.valid();row["proteins_100g"]="-1e-400"
        self.assertIsNone(row_to_product(row))
        row=self.valid();row["proteins_100g"]="0"
        self.assertEqual(row_to_product(row)["protein"],0)
    def test_invisible_numeric_source_controls_do_not_become_verified_nutrition(self):
        # Python float() silently strips C0 vertical-tab/form-feed around a
        # value. An OFF source containing those hidden controls is not clean
        # nutrition evidence, including a macro containing only controls:
        # str.strip() must not transform a forged field into "unknown".
        for column in ("energy-kcal_100g", "proteins_100g", "fat_100g",
                       "carbohydrates_100g"):
            for corrupted in (self.valid()[column]+"\x0b", "\x0c"+self.valid()[column]):
                with self.subTest(column=column,corrupted=repr(corrupted)):
                    row=self.valid();row[column]=corrupted
                    self.assertIsNone(row_to_product(row))
            if column!="energy-kcal_100g":
                with self.subTest(column=column,corrupted="control-only"):
                    row=self.valid();row[column]="\x0b"
                    self.assertIsNone(row_to_product(row))
    def test_non_ascii_or_underscored_nutrition_is_not_verified_as_a_number(self):
        # float() accepts underscores and Unicode decimal digits in strings:
        # "0_5" becomes 5 g, "1_2_0" becomes 120 kcal. These are not
        # unambiguous, source-labeled OFF decimal measurements.
        for column in ("energy-kcal_100g", "proteins_100g", "fat_100g",
                       "carbohydrates_100g"):
            for corrupted in ("1_2_0", "0_5", "１２", "٠٥", "0_0"):
                with self.subTest(column=column, corrupted=corrupted):
                    row=self.valid();row[column]=corrupted
                    self.assertIsNone(row_to_product(row))
        # Plain ASCII decimal and scientific notation remain valid source
        # numbers, including small nonzero macros, signed exponent and zero.
        row=self.valid();row["energy-kcal_100g"]="+1.25e2"
        row["proteins_100g"]="5e-1"
        row["fat_100g"]="0.0"
        self.assertEqual((row_to_product(row)["kcal"],
                          row_to_product(row)["protein"],
                          row_to_product(row)["fat"]), (125,0.5,0))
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
    def test_new_import_requires_gs1_gtin_length_and_check_digit(self):
        # Known structurally valid GTIN-8/12/13/14 test identifiers.  They
        # are not claims about actual commercial products or their nutrition.
        for code in ("96385074", "036000291452", "8691234567890", "10012345678902"):
            with self.subTest(code=code):
                row=self.valid();row["code"]=code
                imported=row_to_product(row)
                self.assertIsNotNone(imported)
                self.assertEqual(imported["barcode"],code)
                self.assertEqual(imported["sourceReference"],
                                 "https://world.openfoodfacts.org/product/"+code)
        for code in ("96385075", "036000291453", "8691234567891",
                     "10012345678903", "123456789", "12345678901",
                     "٨٦٩١٢٣٤٥٦٧٨٩٠"):
            with self.subTest(invalid_code=code):
                row=self.valid();row["code"]=code
                self.assertIsNone(row_to_product(row))
if __name__=="__main__":unittest.main()
