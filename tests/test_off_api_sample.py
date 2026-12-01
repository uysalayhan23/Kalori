#!/usr/bin/env python3
"""Offline mapping tests for the bounded OFF API importer: no network requests."""
import io,json,sys,tempfile,unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from fetch_off_turkey_sample import from_api,main
from import_openfoodfacts import row_to_product

class APISampleTests(unittest.TestCase):
    def test_api_invisible_cf_label_claim_does_not_publish_product(self):
        """Source API may return visibly identical but distinct invisible brand claims."""
        for field,tainted in (
            ("product_name_tr","Sentetik\u200b ürün"),
            ("brands","Örnek\u2060 marka"),
            ("quantity","45\u00ad g"),
            ("stores","BİM\u200b"),
        ):
            with self.subTest(field=field),tempfile.TemporaryDirectory() as directory:
                target=Path(directory)/"packaged-foods.js"
                original="globalThis.KaloriPackagedFoods=[];\n"
                target.write_text(original,encoding="utf-8")
                item={"code":"8691234567890","product_name_tr":"Sentetik ürün",
                      "countries_tags":["en:turkey"],"brands":"Örnek marka",
                      "nutriments":{"energy-kcal_100g":145},field:tainted}
                body=io.BytesIO(json.dumps({"products":[item]},ensure_ascii=False).encode("utf-8"))
                with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",
                                return_value=body),\
                     mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                    with self.assertRaises(SystemExit) as failure:main()
                self.assertEqual(failure.exception.code,3)
                self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_nonzero_raw_energy_underflow_never_publishes_false_zero(self):
        """A real 1e-400 OFF measurement cannot become a verified 0 kcal."""
        for raw_energy in (b"1e-400", b"-1e-400"):
            with self.subTest(raw_energy=raw_energy),tempfile.TemporaryDirectory() as directory:
                target=Path(directory)/"packaged-foods.js"
                original="globalThis.KaloriPackagedFoods=[];\n"
                target.write_text(original,encoding="utf-8")
                raw=(b'{"products":[{"code":"8691234567890",'
                     b'"product_name_tr":"Sentetik su",'
                     b'"countries_tags":["en:turkey"],'
                     b'"nutriments":{"energy-kcal_100g":'+raw_energy+b'}}]}')
                with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",
                                return_value=io.BytesIO(raw)),\
                     mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                    with self.assertRaises(SystemExit) as failure:main()
                self.assertEqual(failure.exception.code,5)
                self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_historic_catalog_nonzero_json_underflow_preserves_raw(self):
        """An additive import must not ratify a raw nonzero kcal as 0."""
        old=row_to_product({"code":"96385074","product_name_tr":"Sentetik su",
                            "countries_tags":"en:turkey","energy-kcal_100g":"0"})
        self.assertEqual(old["kcal"],0)
        historical=json.dumps([old],ensure_ascii=False,separators=(",",":"))
        self.assertIn('"kcal":0.0',historical)
        historical=historical.replace('"kcal":0.0','"kcal":1e-400',1)
        raw_existing="globalThis.KaloriPackagedFoods="+historical+";\n"
        fresh={"code":"8691234567890","product_name_tr":"Yeni sentetik kaynak",
               "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":150}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            target.write_text(raw_existing,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[fresh]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),raw_existing)

    def test_api_duplicate_raw_json_nutrient_key_fails_closed(self):
        """A raw OFF response cannot hide two conflicting reported energies."""
        raw=(b'{"products":[{"code":"8691234567890",'
             b'"product_name_tr":"Kaynak bildirimi",'
             b'"countries_tags":["en:turkey"],'
             b'"nutriments":{"energy-kcal_100g":145,"energy-kcal_100g":345}}]}')
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            original="globalThis.KaloriPackagedFoods=[];\n"
            target.write_text(original,encoding="utf-8")
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=io.BytesIO(raw)),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_historical_duplicate_raw_json_member_cannot_republish_lost_kcal(self):
        """The previous raw source must not silently choose last-value-wins."""
        original_product=row_to_product({"code":"96385074","product_name_tr":"Eski kaynak",
                                         "countries_tags":"en:turkey","energy-kcal_100g":"145"})
        source=json.dumps([original_product],ensure_ascii=False,separators=(",",":"))
        self.assertIn('"kcal":145',source)
        source=source.replace('"kcal":145','"kcal":75,"kcal":145')
        old="globalThis.KaloriPackagedFoods="+source+";\n"
        new={"code":"8691234567890","product_name_tr":"Yeni kaynak",
             "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":150}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            target.write_text(old,encoding="utf-8")
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",
                            return_value=io.BytesIO(json.dumps({"products":[new]}).encode("utf-8"))),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),old)

    def test_api_historical_executable_prelude_cannot_be_sanitized_by_merge(self):
        """Executable source data before the OFF assignment is not attribution."""
        old=("globalThis.inStockAtAnpaGross=true;\n"
             "globalThis.KaloriPackagedFoods=[];\n")
        fresh={"code":"8691234567890","product_name_tr":"Yeni kaynak",
               "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":150}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            target.write_text(old,encoding="utf-8")
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",
                            return_value=io.BytesIO(json.dumps({"products":[fresh]}).encode("utf-8"))),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),old)

    def test_api_zero_padded_gtin_alias_conflicting_source_fails_closed(self):
        """GS1 EAN-13 and zero-padded GTIN-14 denote the same trade item."""
        first={"code":"8691234567890","product_name_tr":"Sentetik kaynak",
               "countries_tags":["en:turkey"],
               "nutriments":{"energy-kcal_100g":145}}
        alias={**first,"code":"08691234567890",
               "nutriments":{"energy-kcal_100g":345}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            original="globalThis.KaloriPackagedFoods=[];\n"
            target.write_text(original,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[first,alias]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_historical_padded_gtin_alias_cannot_split_one_product(self):
        """An additive API merge cannot reclassify an old GTIN as new."""
        barcode="8691234567890"
        old=row_to_product({"code":barcode,"product_name_tr":"Korunan sentetik ürün",
                            "countries_tags":"en:turkey","energy-kcal_100g":"145"})
        fresh={"code":"08691234567890","product_name_tr":"Çelişen sentetik ürün",
               "countries_tags":["en:turkey"],
               "nutriments":{"energy-kcal_100g":345}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            original="globalThis.KaloriPackagedFoods="+json.dumps([old],ensure_ascii=False)+";\n"
            target.write_text(original,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[fresh]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_padded_gtin_alias_invalid_nutrition_cannot_be_ignored(self):
        """Malformed alias report must not disappear behind its healthy peer."""
        first={"code":"8691234567890","product_name_tr":"Sentetik kaynak",
               "countries_tags":["en:turkey"],
               "nutriments":{"energy-kcal_100g":145}}
        alias={**first,"code":"08691234567890",
               "nutriments":{"energy-kcal_100g":-1}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            original="globalThis.KaloriPackagedFoods=[];\n"
            target.write_text(original,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[first,alias]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_preexisting_padded_aliases_preserve_ambiguous_history(self):
        """A historically ambiguous 8/14-digit pair must not be republished."""
        first=row_to_product({"code":"96385074","product_name_tr":"Sentetik ilk",
                              "countries_tags":"en:turkey","energy-kcal_100g":"210"})
        alias=row_to_product({"code":"00000096385074","product_name_tr":"Sentetik ikinci",
                              "countries_tags":"en:turkey","energy-kcal_100g":"345"})
        fresh={"code":"8691234567890","product_name_tr":"Sentetik ayrı kaynak",
               "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":145}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            original="globalThis.KaloriPackagedFoods="+json.dumps([first,alias],ensure_ascii=False)+";\n"
            target.write_text(original,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[fresh]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),original)

    def test_api_merge_rejects_existing_overlong_stores_forged_market(self):
        """An API merge must not ratify a market tag cut from legacy source text."""
        code="96385074"
        prior=row_to_product({"code":code,"product_name_tr":"Sentetik eski fixture",
                              "countries_tags":"en:turkey","energy-kcal_100g":"210"})
        overlong=("x"*196)+",BİM kırtasiye"
        self.assertEqual(overlong[:200][-3:],"BİM")
        prior["reportedStores"]=overlong
        prior["reportedMarketTags"]=["BİM"]
        response={"products":[{"code":"8691234567890","product_name_tr":"Yeni fixture",
                              "countries_tags":["en:turkey"],
                              "nutriments":{"energy-kcal_100g":150}}]}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            sentinel="globalThis.KaloriPackagedFoods="+json.dumps([prior],ensure_ascii=False)+";\n"
            target.write_text(sentinel,encoding="utf-8")
            stream=io.BytesIO(json.dumps(response).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),sentinel)

    def test_api_invalid_reported_macro_cannot_be_exported_as_missing(self):
        """The API path must distinguish absent nutrition from corrupt nutrition."""
        malformed={"code":"8691234567890","product_name_tr":"Sentetik yoğurt fixture",
                   "countries_tags":["en:turkey"],
                   "nutriments":{"energy-kcal_100g":120,"proteins_100g":-2}}
        healthy={"code":"8691234567883","product_name_tr":"Sentetik ikinci fixture",
                 "countries_tags":["en:turkey"],
                 "nutriments":{"energy-kcal_100g":150,"proteins_100g":5}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            stream=io.BytesIO(json.dumps({"products":[malformed,healthy]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                main()
            prefix="globalThis.KaloriPackagedFoods="
            exported=json.loads(target.read_text(encoding="utf-8").split(prefix,1)[1].strip()[:-1])
            self.assertEqual([row["barcode"] for row in exported],[healthy["code"]],
                             "An invalid reported macro must not become null in the OFF catalog")

    def test_overlong_stores_must_not_create_market_from_cut_off_token(self):
        """Truncating 'BİMx' at byte/character 200 can fabricate a BİM report."""
        barcode="8691234567890"
        # Exactly the first 200 characters end in BİM, but the source field
        # contains the different *complete* segment BİMx, not a BİM store.
        forged="x"*196+",BİMx"
        self.assertEqual(forged[:200][-3:],"BİM")
        row={"code":barcode,"product_name_tr":"Sentetik ürün fixture",
             "stores":forged,"countries_tags":["en:turkey"],
             "nutriments":{"energy-kcal_100g":180}}
        with tempfile.TemporaryDirectory() as directory:
            output=Path(directory)/"packaged-foods.js"
            old="globalThis.KaloriPackagedFoods=[];\n"
            output.write_text(old,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[row]},ensure_ascii=False).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(output.read_text(encoding="utf-8"),old)

    def test_redirected_api_response_cannot_forge_off_source_provenance(self):
        """A redirected third-party JSON body is not verified Open Food Facts data."""
        row={"code":"8691234567890","product_name_tr":"Sahte kaynak fixture",
             "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":200}}
        class Redirected(io.BytesIO):
            def __init__(self,body,url):
                super().__init__(body)
                self.final_url=url
            def geturl(self):return self.final_url
        untrusted_urls=[
            "https://attacker.example/api/v2/search?countries_tags=en%3Aturkey",
            "http://world.openfoodfacts.org/api/v2/search?countries_tags=en%3Aturkey",
            "https://world.openfoodfacts.org/mirror/api/v2/search",
            "https://world.openfoodfacts.org.attacker.example/api/v2/search",
        ]
        for url in untrusted_urls:
            with self.subTest(url=url),tempfile.TemporaryDirectory() as directory:
                target=Path(directory)/"packaged-foods.js"
                original="globalThis.KaloriPackagedFoods=[];\n"
                target.write_text(original,encoding="utf-8")
                response=Redirected(json.dumps({"products":[row]}).encode("utf-8"),url)
                with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=response),\
                     mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                    with self.assertRaises(SystemExit) as failure:main()
                self.assertEqual(failure.exception.code,2)
                self.assertEqual(target.read_text(encoding="utf-8"),original)
    def test_unrelated_malformed_api_row_does_not_block_a_valid_sourced_row(self):
        """One corrupt non-GTIN community record must not crash a whole page."""
        valid={"code":"8691234567890","product_name_tr":"Sentetik fixture",
               "countries_tags":["en:turkey"],
               "nutriments":{"energy-kcal_100g":123}}
        invalid={"code":"not-a-gtin","product_name_tr":"Bozuk kayıt",
                 "countries_tags":["en:turkey"],"nutriments":"not-an-object"}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            body=io.BytesIO(json.dumps({"products":[invalid,valid]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                main()
            prefix="globalThis.KaloriPackagedFoods="
            result=json.loads(target.read_text(encoding="utf-8").split(prefix,1)[1].strip()[:-1])
            self.assertEqual([x["barcode"] for x in result],[valid["code"]])

    def test_valid_gtin_with_malformed_api_nutrition_fails_closed(self):
        """Do not hide an unparseable same-GTIN source row behind a valid peer."""
        barcode="8691234567890"
        valid={"code":barcode,"product_name_tr":"Kaynaklı fixture",
               "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":123}}
        broken={"code":barcode,"product_name_tr":"Bozuk kaynak bildirimi",
                "countries_tags":["en:turkey"],"nutriments":"not-an-object"}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            sentinel="globalThis.KaloriPackagedFoods=[];\n"
            target.write_text(sentinel,encoding="utf-8")
            body=io.BytesIO(json.dumps({"products":[valid,broken]}).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                with self.assertRaises(SystemExit) as failure:main()
            self.assertEqual(failure.exception.code,5)
            self.assertEqual(target.read_text(encoding="utf-8"),sentinel)

    def test_semantically_invalid_historical_catalog_refuses_api_merge(self):
        """A source-mismatched or fabricated OFF record cannot be republished."""
        barcode="8691234567890"
        valid={"id":"off-"+barcode,"barcode":barcode,"name":"Özgün ürün",
               "brand":"Özgün marka","store":"","kcal":200,"protein":4.8,
               "fat":3.2,"carbs":29.1,"source":"Open Food Facts",
               "verification":"community_reported",
               "basis":"100 g or 100 ml (verify product type/label)",
               "sourceReference":"https://world.openfoodfacts.org/product/"+barcode,
               "reportedStores":"BİM","reportedMarketTags":["BİM"]}
        response={"products":[{"code":"8691234567883","product_name_tr":"Yeni fixture",
                  "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":100}}]}
        corruptions={
            "missing kcal": {"kcal":None},
            "fabricated shop": {"reportedStores":"","reportedMarketTags":["BİM"]},
            "personal store claimed as OFF": {"store":"BİM"},
            "mismatched source barcode": {"sourceReference":"https://world.openfoodfacts.org/product/8691234567883"},
            "mismatched identifier": {"id":"off-8691234567883"},
        }
        for reason,changes in corruptions.items():
            with self.subTest(reason=reason),tempfile.TemporaryDirectory() as directory:
                output=Path(directory)/"packaged-foods.js"
                original={**valid,**changes}
                sentinel="globalThis.KaloriPackagedFoods="+json.dumps([original],ensure_ascii=False)+";\n"
                output.write_text(sentinel,encoding="utf-8")
                stream=io.BytesIO(json.dumps(response).encode("utf-8"))
                with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                     mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                    with self.assertRaises(SystemExit) as failed:main()
                self.assertEqual(failed.exception.code,5)
                self.assertEqual(output.read_text(encoding="utf-8"),sentinel)

    def test_bundled_85_off_records_survive_bounded_api_page_merge(self):
        """Every shipped product, including a legacy GTIN anomaly, survives."""
        prefix="globalThis.KaloriPackagedFoods="
        baseline=Path(__file__).resolve().parents[1]/"packaged-foods.js"
        previous_raw=baseline.read_text(encoding="utf-8")
        previous=json.loads(previous_raw.split(prefix,1)[1].strip()[:-1])
        self.assertGreaterEqual(len(previous),85)
        self.assertIn("18921102",{p["barcode"] for p in previous})
        added_code="8691234567883"
        self.assertNotIn(added_code,{p["barcode"] for p in previous})
        response={"products":[{"code":added_code,"product_name_tr":"Sentetik fixture",
              "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":100}}]}
        with tempfile.TemporaryDirectory() as directory:
            output=Path(directory)/"packaged-foods.js"
            output.write_text(previous_raw,encoding="utf-8")
            stream=io.BytesIO(json.dumps(response).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                main()
            merged=json.loads(output.read_text(encoding="utf-8").split(prefix,1)[1].strip()[:-1])
            by_code={p["barcode"]:p for p in merged}
            self.assertEqual(len(merged),len(previous)+1)
            for entry in previous:self.assertEqual(by_code[entry["barcode"]],entry)

    def test_conflicting_duplicate_api_barcode_refuses_to_choose_last_row(self):
        """An API page can contain contradictory snapshots; order proves nothing."""
        barcode="8691234567890"
        response={"products":[
            {"code":barcode,"product_name_tr":"Aynı barkod birinci ad",
             "brands":"Örnek","countries_tags":["en:turkey"],
             "nutriments":{"energy-kcal_100g":120}},
            {"code":barcode,"product_name_tr":"Aynı barkod ikinci ad",
             "brands":"Örnek","countries_tags":["en:turkey"],
             "nutriments":{"energy-kcal_100g":310}}]}
        with tempfile.TemporaryDirectory() as directory:
            output=Path(directory)/"packaged-foods.js"
            sentinel="globalThis.KaloriPackagedFoods=[];\n"
            output.write_text(sentinel,encoding="utf-8")
            stream=io.BytesIO(json.dumps(response).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                with self.assertRaises(SystemExit):main()
            self.assertEqual(output.read_text(encoding="utf-8"),sentinel)

    def test_malformed_duplicate_api_snapshot_cannot_hide_source_conflict(self):
        """Even a rejected nutrition row proves duplicate GTIN evidence conflicted."""
        barcode="8691234567890"  # Synthetic fixture; not a product claim.
        valid={"code":barcode,"product_name_tr":"Kaynak bildirimi bir",
               "countries_tags":["en:turkey"],
               "nutriments":{"energy-kcal_100g":210,"proteins_100g":4}}
        inconsistent={"code":barcode,"product_name_tr":"Kaynak bildirimi iki",
                      "countries_tags":["en:turkey"],
                      "nutriments":{"energy-kcal_100g":0,"proteins_100g":4}}
        padded={**inconsistent,"code":" "+barcode+" "}
        for rows in ([valid,inconsistent],[inconsistent,valid],[valid,padded]):
            with self.subTest(first_kcal=rows[0]["nutriments"]["energy-kcal_100g"],padded=rows[1]["code"]!=barcode),\
                 tempfile.TemporaryDirectory() as directory:
                target=Path(directory)/"packaged-foods.js"
                original="globalThis.KaloriPackagedFoods=[];\n"
                target.write_text(original,encoding="utf-8")
                body=io.BytesIO(json.dumps({"products":rows},ensure_ascii=False).encode("utf-8"))
                with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                     mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                    with self.assertRaises(SystemExit) as failure:main()
                self.assertEqual(failure.exception.code,5,
                    "conflicting same-GTIN evidence must fail closed, even when one snapshot cannot be imported")
                self.assertEqual(target.read_text(encoding="utf-8"),original,
                    "incomplete/conflicting OFF page must not overwrite historical catalog bytes")

    def test_identical_duplicate_source_reports_stay_idempotent(self):
        """Conservative conflict checks must still accept identical OFF page rows."""
        row={"code":"8691234567890","product_name_tr":"Sentetik su fixture",
             "countries_tags":["en:turkey"],
             "nutriments":{"energy-kcal_100g":0,"proteins_100g":0}}
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            body=io.BytesIO(json.dumps({"products":[row,row]},ensure_ascii=False).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=body),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(target)]):
                main()
            prefix="globalThis.KaloriPackagedFoods="
            exported=json.loads(target.read_text(encoding="utf-8").split(prefix,1)[1].strip()[:-1])
            self.assertEqual(len(exported),1,"identical source duplicates can safely collapse to one record")
            self.assertEqual(exported[0]["barcode"],row["code"])

    def test_duplicate_historical_barcodes_refuse_ambiguous_merge(self):
        """Existing record collisions must not discard one historical product."""
        barcode="8691234567890"
        old=[{"barcode":barcode,"name":"Korunması gereken ilk ad","kcal":180},
             {"barcode":barcode,"name":"Korunması gereken ikinci ad","kcal":220}]
        response={"products":[{"code":"8691234567883","product_name_tr":"Yeni",
              "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":100}}]}
        with tempfile.TemporaryDirectory() as directory:
            output=Path(directory)/"packaged-foods.js"
            sentinel="globalThis.KaloriPackagedFoods="+json.dumps(old,ensure_ascii=False)+";\n"
            output.write_text(sentinel,encoding="utf-8")
            stream=io.BytesIO(json.dumps(response).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                with self.assertRaises(SystemExit):main()
            self.assertEqual(output.read_text(encoding="utf-8"),sentinel)

    def test_other_writer_between_merge_and_replace_is_not_overwritten(self):
        """An imported page must not erase new catalog data from another writer."""
        response={"products":[{"code":"8691234567883","product_name_tr":"Yeni",
              "countries_tags":["en:turkey"],"nutriments":{"energy-kcal_100g":100}}]}
        with tempfile.TemporaryDirectory() as directory:
            output=Path(directory)/"packaged-foods.js"
            output.write_text("globalThis.KaloriPackagedFoods=[];\n",encoding="utf-8")
            concurrent="globalThis.KaloriPackagedFoods="+json.dumps([
                {"barcode":"8691234567890","name":"Eşzamanlı eklenen kaynak ürün","kcal":210}],
                ensure_ascii=False)+";\n"
            actual_temporary=tempfile.NamedTemporaryFile
            def mutate_catalog_before_staging(*args,**kwargs):
                output.write_text(concurrent,encoding="utf-8")
                return actual_temporary(*args,**kwargs)
            stream=io.BytesIO(json.dumps(response).encode("utf-8"))
            with mock.patch("fetch_off_turkey_sample.urllib.request.urlopen",return_value=stream),\
                 mock.patch("fetch_off_turkey_sample.tempfile.NamedTemporaryFile",side_effect=mutate_catalog_before_staging),\
                 mock.patch.object(sys,"argv",["fetch_off_turkey_sample.py","--output",str(output)]):
                with self.assertRaises(SystemExit):main()
            self.assertEqual(output.read_text(encoding="utf-8"),concurrent)

    def test_expanding_catalog_never_replaces_existing_sourced_product(self):
        """A poorer new community snapshot must not rewrite a shipped barcode."""
        barcode="8691234567890"
        original={"id":"off-"+barcode,"barcode":barcode,"name":"Özgün ürün",
                  "brand":"Özgün marka","kcal":200,"protein":4.8,
                  "fat":None,"carbs":None,"store":"","source":"Open Food Facts",
                  "verification":"community_reported",
                  "basis":"100 g or 100 ml (verify product type/label)",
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
