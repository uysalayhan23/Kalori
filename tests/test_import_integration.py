#!/usr/bin/env python3
"""End-to-end OFF import and audit checks using synthetic rows. Never makes network calls."""
import json,subprocess,sys,tempfile,unittest,gzip,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"tools"))
from import_openfoodfacts import row_to_product
IMPORT=ROOT/"tools"/"import_openfoodfacts.py"
AUDIT=ROOT/"tools"/"audit_packaged.py"
FIXTURE=ROOT/"tests"/"fixtures"/"off_small.tsv"
PREFIX="globalThis.KaloriPackagedFoods="

def historic_product(barcode,name,kcal):
    # Synthetic OFF-like record; never evidence of actual commercial products.
    record=row_to_product({"code":barcode,"product_name_tr":name,
        "brands":"Örnek","countries_tags":"en:turkey","energy-kcal_100g":str(kcal),
        "proteins_100g":"3.5","fat_100g":"2","carbohydrates_100g":"9",
        "stores":"BİM","quantity":"45 g"})
    if record is None:raise AssertionError("Invalid synthetic GTIN fixture")
    return record

def existing_catalog(path,records):
    # Preserve exact shipped bytes on failed import; no fallback to an empty list.
    path.write_text("/* Historical ODbL test catalog */\n"+PREFIX+
                    json.dumps(records,ensure_ascii=False,separators=(",",":"))+";\n",encoding="utf-8")

def read_catalog(path):
    return json.loads(path.read_text(encoding="utf-8").split(PREFIX,1)[1].strip().removesuffix(";"))

class ImportIntegrationTests(unittest.TestCase):
    def test_off_invisible_cf_product_labels_cannot_masquerade_as_sourced_text(self):
        """Invisible formatting must not turn an altered OFF brand/name into a visual twin.

        U+200B ZERO WIDTH SPACE, U+2060 WORD JOINER and U+00AD SOFT HYPHEN
        change the underlying source claim while leaving a familiar-looking
        consumer brand or quantity in the Turkish UI. Reject raw evidence,
        not silently normalize it into a legitimate-looking label.
        """
        row={"code":"8691234567890","product_name_tr":"Sentetik ürün",
             "brands":"Örnek marka","stores":"BİM","quantity":"45 g",
             "countries_tags":"en:turkey","energy-kcal_100g":"145"}
        self.assertIsNotNone(row_to_product(row))
        self.assertIsNotNone(row_to_product({**row,"product_name_tr":"İçim kaynak"}))
        self.assertIsNotNone(row_to_product({**row,"product_name_tr":"غذاء عربي"}))
        for field,tainted in (
            ("product_name_tr","Sentetik\u200b ürün"),
            ("brands","Örnek\u2060 marka"),
            ("quantity","45\u00ad g"),
            ("stores","BİM\u200b"),
        ):
            with self.subTest(field=field):
                self.assertIsNone(row_to_product({**row,field:tainted}),
                    "Invisible Cf source text must not become verified product evidence")
        header,first,*_=FIXTURE.read_text(encoding="utf-8").splitlines()
        parts=first.split("\t")
        parts[header.split("\t").index("brands")]="Örnek\u2060 Marka"
        with tempfile.TemporaryDirectory() as tmp:
            source=Path(tmp)/"cf-source.tsv"
            source.write_text(header+"\n"+"\t".join(parts)+"\n",encoding="utf-8")
            target=Path(tmp)/"packaged-foods.js"
            old=historic_product("96385074","Korunan sentetik ürün",210)
            existing_catalog(target,[old])
            result=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                   "--output",str(target)],capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertEqual(read_catalog(target),[old],
                "Invisible source brand must not add a seemingly sourced OFF product")

    def test_historic_json_underflow_does_not_become_sourced_zero_on_tsv_reimport(self):
        """Keep damaged raw legacy kcal evidence when 1e-400 would parse to 0."""
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/"packaged-foods.js"
            old=row_to_product({"code":"96385074","product_name_tr":"Eski sentetik su",
                                "countries_tags":"en:turkey","energy-kcal_100g":"0"})
            existing_catalog(target,[old])
            raw=target.read_text(encoding="utf-8")
            self.assertIn('"kcal":0.0',raw)
            raw=raw.replace('"kcal":0.0','"kcal":1e-400',1)
            target.write_text(raw,encoding="utf-8")
            before=target.read_bytes()
            result=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                   "--output",str(target)],capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0,
                "Historical 1e-400 must not be normalized into verified 0 kcal")
            self.assertEqual(target.read_bytes(),before)

    def test_off_zero_padded_gtin14_alias_cannot_publish_conflicting_nutrition(self):
        """EAN-13 and its leading-zero GTIN-14 are one GS1 identifier.

        Synthetic source rows may not create two conflicting foods by merely
        spelling the same checked GTIN with different numeric lengths.
        """
        header, first, *_ = FIXTURE.read_text(encoding="utf-8").splitlines()
        fields = header.split("\t")
        code_index = fields.index("code")
        kcal_index = fields.index("energy-kcal_100g")
        alias = first.split("\t")
        alias[code_index] = "08691234567890"
        alias[kcal_index] = "345"
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "packaged-foods.js"
            historical = historic_product("96385074", "Korunan sentetik ürün", 210)
            existing_catalog(target, [historical])
            before = target.read_bytes()
            source = Path(tmp) / "ambiguous-gtin.tsv"
            source.write_text(header + "\n" + first + "\n" + "\t".join(alias) + "\n",
                              encoding="utf-8")
            result = subprocess.run([sys.executable, str(IMPORT), "--input", str(source),
                                     "--output", str(target)], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0,
                "One GS1 GTIN cannot acquire contradictory source kcal through zero padding")
            self.assertEqual(target.read_bytes(), before,
                "Conflicting barcode aliases must preserve existing ODbL catalog bytes")

    def test_off_historical_zero_padded_gtin_alias_cannot_be_added_as_new_food(self):
        """A changed-length source alias cannot contradict an existing GTIN."""
        header, first, *_ = FIXTURE.read_text(encoding="utf-8").splitlines()
        fields = header.split("\t")
        alias = first.split("\t")
        alias[fields.index("code")] = "08691234567890"
        alias[fields.index("energy-kcal_100g")] = "345"
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "packaged-foods.js"
            historical = historic_product("8691234567890", "Korunan sentetik kaynak", 490)
            existing_catalog(target, [historical])
            before = target.read_bytes()
            source = Path(tmp) / "alias-history.tsv"
            source.write_text(header + "\n" + "\t".join(alias) + "\n", encoding="utf-8")
            result = subprocess.run([sys.executable, str(IMPORT), "--input", str(source),
                                     "--output", str(target)], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0,
                "Importer must not add conflicting source claims under a padded historic GTIN")
            self.assertEqual(target.read_bytes(), before)

    def test_off_historical_duplicate_padded_identities_preserve_raw_catalog(self):
        """A preexisting contradictory 8/14 digit GS1 alias needs review."""
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "packaged-foods.js"
            existing_catalog(target, [
                historic_product("96385074", "İlk sentetik kayıt", 210),
                historic_product("00000096385074", "Çelişen sentetik kayıt", 345),
            ])
            before = target.read_bytes()
            result = subprocess.run([sys.executable, str(IMPORT), "--input", str(FIXTURE),
                                     "--output", str(target)], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(target.read_bytes(), before,
                "Ambiguous historic source identity must not be rewritten or deleted")

    def test_off_incomplete_padded_alias_cannot_hide_conflicting_turkey_report(self):
        """Malformed kcal in a padded alias cannot be ignored as unrelated."""
        header, first, *_ = FIXTURE.read_text(encoding="utf-8").splitlines()
        fields = header.split("\t")
        alias = first.split("\t")
        alias[fields.index("code")] = "08691234567890"
        alias[fields.index("energy-kcal_100g")] = "invalid-kcal"
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "packaged-foods.js"
            old = historic_product("96385074", "Korunmuş sentetik kayıt", 210)
            existing_catalog(target, [old])
            before = target.read_bytes()
            source = Path(tmp) / "partial-gtin-alias.tsv"
            source.write_text(header + "\n" + first + "\n" + "\t".join(alias) + "\n",
                              encoding="utf-8")
            result = subprocess.run([sys.executable, str(IMPORT), "--input", str(source),
                                     "--output", str(target)], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(target.read_bytes(), before)

    def test_off_country_tag_controls_cannot_forge_turkey_provenance(self):
        """A hidden C0/bidi control is not a clean OFF Turkey country report.

        Python strip() discards record separators from countries_tags, while
        comma splitting can hide a bidi override after a genuine-looking tag.
        Neither case justifies republishing a new barcode/nutrition label as a
        sourced Turkish product. Existing catalog bytes must survive intact.
        """
        valid={"code":"8691234567890","product_name_tr":"Sentetik kaynak",
               "countries_tags":"en:turkey","energy-kcal_100g":"120"}
        self.assertIsNotNone(row_to_product(valid))
        header,first,*_=FIXTURE.read_text(encoding="utf-8").splitlines()
        columns=header.split("\t")
        country_index=columns.index("countries_tags")
        for contaminated in ("\x1cen:turkey","en:turkey\x1f","en:turkey,\u202e"):
            with self.subTest(countries_tags=repr(contaminated)),tempfile.TemporaryDirectory() as tmp:
                self.assertIsNone(row_to_product({**valid,"countries_tags":contaminated}),
                    "source country control codes must not become trusted Turkey provenance")
                target=Path(tmp)/"packaged-foods.js"
                old=historic_product("96385074","Korunan tarihsel ürün",210)
                existing_catalog(target,[old])
                fields=first.split("\t")
                fields[country_index]=contaminated
                source=Path(tmp)/"untrusted-country.tsv"
                source.write_text(header+"\n"+"\t".join(fields)+"\n",encoding="utf-8")
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertEqual(proc.returncode,0,proc.stderr)
                self.assertEqual(read_catalog(target),[old],
                    "malformed source-country claim cannot add an OFF barcode")

    def test_historical_off_js_prelude_cannot_be_silently_discarded(self):
        """Existing catalog wrapper is source evidence, not arbitrary JavaScript.

        An older damaged file can contain executable statements before the
        expected OFF global assignment.  Looking for the assignment anywhere
        inside it rewrites that file as if it were our verified ODbL export,
        silently concealing the unauthorized prelude instead of failing closed.
        """
        for prelude in (
            'globalThis.verifiedMarket="Anpa Gross";\n',
            '/* Historical ODbL test catalog */\nglobalThis.servingGrams=250;\n',
        ):
            with self.subTest(prelude=prelude),tempfile.TemporaryDirectory() as tmp:
                target=Path(tmp)/"packaged-foods.js"
                existing_catalog(target,[historic_product("96385074","Korumalı kayıt",210)])
                original=target.read_text(encoding="utf-8")
                target.write_text(prelude+original,encoding="utf-8")
                before=target.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "A damaged historical OFF JS wrapper must not be normalized into a clean catalog")
                self.assertEqual(target.read_bytes(),before,
                    "Unknown historical wrapper code must remain intact for manual review")

    def test_historical_off_unknown_claim_fields_cannot_be_reratified(self):
        """An additive reimport must not legitimize arbitrary source claims.

        Neither a verified shop association nor a serving gram weight is
        emitted by the community importer.  A damaged legacy catalog that
        contains such fields requires review, not an unchanged republish.
        """
        for claim, value in (("verifiedMarket", "Anpa Gross"),
                             ("servingGrams", 250)):
            with self.subTest(claim=claim), tempfile.TemporaryDirectory() as tmp:
                target = Path(tmp) / "packaged-foods.js"
                original = historic_product("96385074", "Korumalı sentetik ürün", 210)
                original[claim] = value
                existing_catalog(target, [original])
                before = target.read_bytes()
                proc = subprocess.run([sys.executable, str(IMPORT), "--input", str(FIXTURE),
                                       "--output", str(target)], capture_output=True, text=True)
                self.assertNotEqual(proc.returncode, 0,
                    "Unknown historic OFF claim must fail closed: " + claim)
                self.assertEqual(target.read_bytes(), before,
                    "Invalid source must remain byte-identical for review")

    def test_off_reported_macronutrient_mass_cannot_exceed_reporting_basis(self):
        """Three independently bounded grams can still contradict 100 g basis.

        The importer currently accepts 75g protein + 35g fat + 20g carbs in
        a reported 100g portion, promoting physically contradictory label
        evidence as sourced nutrition. Do not guess a corrected macro.
        """
        row={"code":"8691234567890","product_name_tr":"Sentetik kaynak testi",
             "countries_tags":"en:turkey","energy-kcal_100g":"600",
             "proteins_100g":"75","fat_100g":"35","carbohydrates_100g":"20"}
        self.assertIsNone(row_to_product(row),
            "Contradictory reported macro mass must fail closed, not publish fabricated per-100g nutrition")

    def test_historical_off_excess_macro_mass_cannot_be_republished(self):
        """Damaged historic source mass is preserved for manual review."""
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/"packaged-foods.js"
            old=historic_product("96385074","Korunmuş sentetik besin",600)
            old.update(protein=75,fat=35,carbs=20)
            existing_catalog(target,[old]);before=target.read_bytes()
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(target)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,
                "A contradictory historical nutrition label must not be ratified as an OFF source fact")
            self.assertEqual(target.read_bytes(),before,
                "Failed source validation must leave historical catalog bytes intact")

    def test_off_visible_source_labels_reject_direction_overrides_and_controls(self):
        """A hidden bidi override can visually forge a market or label claim.

        A community-supplied product name, brand, package amount or timestamp
        must not be rendered with invisible display-order controls as if it
        were an ordinary, faithfully attributed OFF source field.
        """
        base={"code":"8691234567890","product_name_tr":"Sentetik ürün",
              "brands":"Örnek", "countries_tags":"en:turkey",
              "energy-kcal_100g":"130", "quantity":"45 g",
              "last_modified_datetime":"2024-01-01"}
        for column,unsafe in (
            ("product_name_tr", "Yoğurt\u202eBİM stokta"),
            ("product_name_tr", "\rSentetik ürün"),
            ("brands", "Örnek\u2066Market"),
            ("brands", "Örnek,İkinci\u202eBİM"),
            ("quantity", "45 g\x00stokta"),
            ("last_modified_datetime", "2024-01-01\rdoğrulandı"),
            ("stores", "\tBİM"),
        ):
            with self.subTest(column=column):
                self.assertIsNone(row_to_product({**base,column:unsafe}),
                    "Invisible source-control characters must not spoof %s"%column)

    def test_raw_gtin_controls_cannot_be_stripped_into_a_trusted_off_barcode(self):
        """A control-delimited OFF code is not the same source GTIN.

        Python str.strip() removes ASCII file/record/unit separators, which
        would otherwise ratify a visibly hidden prefix or suffix as a real
        barcode and associate the nutrition label with the stripped GTIN.
        """
        valid={"code":"8691234567890", "product_name_tr":"Sentetik kaynak testi",
               "countries_tags":"en:turkey", "energy-kcal_100g":"135"}
        self.assertIsNotNone(row_to_product(valid))
        for contaminated in ("\x1c8691234567890", "8691234567890\x1e", "\x1f8691234567890"):
            with self.subTest(contaminated=repr(contaminated)):
                self.assertIsNone(row_to_product({**valid,"code":contaminated}),
                    "OFF must not strip hidden source controls into a trusted GTIN")

        # The real CLI streaming path must also exclude the corrupted source
        # row while preserving preexisting rows and a separate valid GTIN.
        fixture_lines=FIXTURE.read_text(encoding="utf-8").splitlines()
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/"packaged-foods.js"
            original=historic_product("96385074","Korumalı sentetik ürün",210)
            existing_catalog(target,[original])
            source=Path(tmp)/"control-delimited-gtin.tsv"
            forged_row=fixture_lines[1].replace("8691234567890", "\x1c8691234567890", 1)
            source.write_text("\n".join([fixture_lines[0],forged_row,fixture_lines[3],""]),
                              encoding="utf-8")
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                 "--output",str(target)],capture_output=True,text=True)
            self.assertEqual(proc.returncode,0,proc.stderr)
            catalog={product["barcode"]:product for product in read_catalog(target)}
            self.assertNotIn("8691234567890",catalog,
                "The control-delimited GTIN must not become a clean OFF source claim")
            self.assertEqual(catalog[original["barcode"]],original)
            self.assertIn("8691234567883",catalog,
                "A separate valid community source row remains independently importable")

    def test_historic_off_visible_source_controls_do_not_republish(self):
        """A forged old source label remains available for manual review."""
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/"packaged-foods.js"
            original=historic_product("96385074","Geçmiş sentetik ürün",210)
            original["brand"]="Örnek\u202eBİM stokta"
            existing_catalog(target,[original])
            before=target.read_bytes()
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(target)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,
                "Bidi-spoofed historical OFF branding must not be ratified")
            self.assertEqual(target.read_bytes(),before,
                "Damaged historic source bytes must remain available for review")

    def test_new_off_source_fields_must_never_be_silently_truncated(self):
        """A clipped label/name can change community-supplied product facts.

        Every generated product field must be the complete bounded source
        token, never a fabricated prefix with a missing unit or caveat.
        """
        base={"code":"8691234567890","product_name_tr":"Sentetik ürün",
              "brands":"Örnek", "countries_tags":"en:turkey",
              "energy-kcal_100g":"130", "quantity":"45 g",
              "last_modified_datetime":"2024-01-01"}
        for column,oversized in (
            ("product_name_tr", "Ü"*160+" içecek"),
            ("brands", "M"*90+" başka marka"),
            ("quantity", "Ambalaj etiketi "*5+"450 ml"),
            ("last_modified_datetime", "2024-01-01"+" şüpheli bilgi"*3),
        ):
            with self.subTest(column=column):
                self.assertIsNone(row_to_product({**base,column:oversized}),
                    "Do not publish a partial OFF %s as if fully sourced"%column)

    def test_historic_source_name_too_long_must_not_be_ratified_by_reimport(self):
        """A damaged old catalog needs review, never a silent normalization."""
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/"packaged-foods.js"
            original=historic_product("96385074","Korunmuş sentetik ad",210)
            original["name"]="S"*160+" güncel stokta"
            existing_catalog(target,[original])
            before=target.read_bytes()
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(target)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,
                "Unbounded historic product names can smuggle an unsourced current-stock claim")
            self.assertEqual(target.read_bytes(),before,
                "Damaged historic source bytes must stay available for review")

    def test_historical_overlong_stores_cannot_validate_forged_market(self):
        """Legacy validation must not cut BİM kırtasiye into BİM evidence."""
        old=historic_product("96385074","Kayıtlı sentetik ürün",210)
        forged=("x"*196)+",BİM kırtasiye"
        self.assertEqual(forged[:200][-3:],"BİM")
        old["reportedStores"]=forged
        old["reportedMarketTags"]=["BİM"]
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/"packaged-foods.js"
            existing_catalog(target,[old])
            before=target.read_bytes()
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(target)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,
                "An overlong historic raw store field must not validate against a truncated different shop")
            self.assertEqual(target.read_bytes(),before,"Corrupt historical source must be left untouched")

    def test_malformed_supplied_macro_is_not_relabelled_as_missing(self):
        """An invalid reported nutrition measurement is not a missing label field."""
        base={"code":"8691234567890","product_name_tr":"Sentetik fixture",
              "countries_tags":"en:turkey","energy-kcal_100g":"130",
              "proteins_100g":"4","fat_100g":"2","carbohydrates_100g":"10"}
        for malformed in ("-2", "101", "NaN", "invalid"):
            with self.subTest(malformed=malformed):
                self.assertIsNone(row_to_product({**base,"proteins_100g":malformed}),
                    "A malformed reported protein value cannot be silently exported as unknown")
        for absent in (None, "", "   "):
            with self.subTest(absent=absent):
                valid=row_to_product({**base,"proteins_100g":absent})
                self.assertIsNotNone(valid,"Genuinely absent macro information remains optional")
                self.assertIsNone(valid["protein"])
        tiny=row_to_product({**base,"proteins_100g":"0.0004"})
        self.assertIsNotNone(tiny)
        self.assertEqual(tiny["protein"],0.0004,"Genuine low macro values remain nonzero")

    def test_tsv_rejects_malformed_macro_without_damaging_existing_catalog(self):
        """Keep sourced old products and exclude a structurally broken new row."""
        raw=FIXTURE.read_text(encoding="utf-8").splitlines()
        fields=raw[0].split("\t")
        bad=raw[1].split("\t")
        bad[fields.index("proteins_100g")]="-7"
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            original=historic_product("96385074","Geçmiş kayıt",210)
            existing_catalog(output,[original])
            source=Path(tmp)/"invalid-macro.tsv"
            source.write_text("\n".join([raw[0],"\t".join(bad),raw[3],""]),encoding="utf-8")
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                 "--output",str(output)],capture_output=True,text=True)
            self.assertEqual(proc.returncode,0,proc.stderr)
            catalog=read_catalog(output)
            self.assertEqual({item["barcode"] for item in catalog},
                             {original["barcode"],"8691234567883"},
                             "Invalid OFF macro must never be republished as a null macro")
            self.assertEqual(next(item for item in catalog if item["barcode"]==original["barcode"]),original)

    def test_duplicate_tsv_column_names_cannot_override_off_source_evidence(self):
        """DictReader otherwise silently uses the last of two conflicting nutrition columns."""
        lines=FIXTURE.read_text(encoding="utf-8").splitlines()
        header=lines[0].split("\t")
        for duplicate,forged_value in (("energy-kcal_100g","700"),("code","8691234567883")):
            with self.subTest(column=duplicate),tempfile.TemporaryDirectory() as tmp:
                directory=Path(tmp)
                source=directory/"ambiguous.tsv"
                row=lines[1].split("\t")
                self.assertIn(duplicate,header)
                source.write_text("\t".join([*header,duplicate])+"\n"+
                                  "\t".join([*row,forged_value])+"\n",encoding="utf-8")
                target=directory/"packaged-foods.js"
                existing_catalog(target,[historic_product("96385074","Protected record",210)])
                old=target.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "ambiguous OFF header must not allow a later column to forge barcode or kcal")
                self.assertEqual(target.read_bytes(),old,"failed import must preserve original bytes")

    def test_visually_duplicate_tsv_headers_cannot_hide_conflicting_gtin_or_kcal(self):
        """Whitespace/BOM/zero-width aliases are ambiguous even if DictReader keys differ.

        The importer otherwise uses the first `code`/`energy-kcal_100g` and
        silently ignores a conflicting, visually equivalent source column.
        No such ambiguous source may be republished over an existing catalog.
        """
        lines=FIXTURE.read_text(encoding="utf-8").splitlines()
        columns=lines[0].split("\t")
        row=lines[1].split("\t")
        for original,alias,contradiction in [
            ("code", " code ", "8691234567883"),
            ("energy-kcal_100g", "energy-kcal_100g ", "850"),
            ("code", "\ufeffcode", "8691234567883"),
            ("code", "code\u200b", "8691234567883"),
            ("energy-kcal_100g", "energy-kcal_100g\u2060", "850"),
            # C0/C1 control characters are invisible in source headings but
            # not Unicode Cf; don't let a second GTIN/kcal claim hide here.
            ("code", "code\x00", "8691234567883"),
            ("energy-kcal_100g", "energy-kcal_100g\x81", "850"),
        ]:
            with self.subTest(alias=alias),tempfile.TemporaryDirectory() as tmp:
                self.assertIn(original,columns)
                directory=Path(tmp)
                source=directory/"ambiguous-alias.tsv"
                source.write_text("\t".join([*columns,alias])+"\n"+
                                  "\t".join([*row,contradiction])+"\n",encoding="utf-8")
                target=directory/"packaged-foods.js"
                existing_catalog(target,[historic_product("96385074","Protected record",210)])
                before=target.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "visually duplicate OFF source header was accepted: "+repr(alias))
                self.assertEqual(target.read_bytes(),before,
                    "ambiguous headers must not modify historical OFF source records")

    def test_tsv_row_column_count_must_match_header_before_import(self):
        """An unquoted extra tab or missing cell makes the source columns ambiguous.

        DictReader otherwise silently drops extra cells into a None-key list,
        or fills absent cells with None, while publishing a seemingly verified
        OFF barcode and nutrition row. The shipped catalog must be unchanged.
        """
        lines=FIXTURE.read_text(encoding="utf-8").splitlines()
        for broken in (lines[1]+"\tunexpected-extra-cell", "\t".join(lines[1].split("\t")[:-1])):
            with self.subTest(broken=broken[-32:]),tempfile.TemporaryDirectory() as tmp:
                folder=Path(tmp)
                source=folder/"broken-columns.tsv"
                source.write_text(lines[0]+"\n"+broken+"\n",encoding="utf-8")
                target=folder/"packaged-foods.js"
                existing_catalog(target,[historic_product("96385074","Protected record",210)])
                before=target.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "malformed TSV column count must not silently publish a sourced product")
                self.assertEqual(target.read_bytes(),before,"failed import must preserve historical bytes")

    def test_truncated_off_store_name_cannot_invent_a_bim_market_report(self):
        """Cutting a long store field after 'BİM' must not turn another store into BİM."""
        # The original OFF field describes a different, longer shop name.
        # The 200-character storage cap used to cut it at precisely 'BİM'.
        original_stores=("x" * 196) + ",BİM kırtasiye"
        row={"code":"8691234567890","product_name_tr":"Sentetik fixture",
             "countries_tags":"en:turkey","energy-kcal_100g":"123",
             "stores":original_stores}
        self.assertEqual(len(original_stores[:200]),200)
        self.assertEqual(original_stores[:200][-3:],"BİM")
        product=row_to_product(row)
        self.assertIsNotNone(product)
        self.assertEqual(product["reportedMarketTags"],[],
                         "A truncated different shop must not become a reported BİM association")
        self.assertFalse(product["reportedStores"].endswith("BİM"),
                         "Do not retain a partial store segment as source evidence")

        # A genuinely complete BİM segment must still survive while a later
        # incomplete A101 look-alike segment is discarded.
        stores="BİM,"+("x" * 192)+",A101 manav"
        record=row_to_product({**row,"stores":stores})
        self.assertEqual(record["reportedMarketTags"],["BİM"])
        self.assertFalse(record["reportedStores"].endswith("A101"))

    def test_real_shipped_85_records_remain_identical_after_additive_import(self):
        """Fixture growth must never drop historical GTIN anomalies or change data."""
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            shutil.copyfile(ROOT/"packaged-foods.js",output)
            before=read_catalog(output)
            self.assertGreaterEqual(len(before),85,"the historical OFF baseline must remain available")
            old={entry["barcode"]:json.dumps(entry,ensure_ascii=False,separators=(",",":"))
                 for entry in before}
            self.assertIn("18921102",old,
                          "the historical check-digit anomaly must not be silently deleted")
            new_codes={"8691234567890","8691234567883"}
            self.assertTrue(new_codes.isdisjoint(old),"synthetic fixture must genuinely grow the catalog")
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(output),"--limit","100"],capture_output=True,text=True)
            self.assertEqual(proc.returncode,0,proc.stderr)
            after=read_catalog(output)
            self.assertEqual(len(after),len(before)+2,
                             "all historical products plus only two new fixture records")
            merged={entry["barcode"]:entry for entry in after}
            self.assertEqual(set(merged),set(old)|new_codes)
            for barcode,old_json in old.items():
                self.assertEqual(json.dumps(merged[barcode],ensure_ascii=False,separators=(",",":")),old_json,
                                 "every historic source field must remain unchanged: "+barcode)
            audit=subprocess.run([sys.executable,str(AUDIT),"--input",str(output),
                                  "--min-products","85"],capture_output=True,text=True)
            self.assertEqual(audit.returncode,0,audit.stdout+audit.stderr)

    def test_conflicting_duplicate_gtin_in_new_tsv_must_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory=Path(tmp)
            output=directory/"packaged-foods.js"
            existing_catalog(output,[historic_product("96385074","Geçmiş güvenli kayıt",210)])
            original=output.read_bytes()
            rows=FIXTURE.read_text(encoding="utf-8").splitlines()
            columns=rows[0].split("\t")
            conflicting=rows[1].split("\t")
            conflicting[columns.index("energy-kcal_100g")]="123"
            conflicting[columns.index("brands")]="Çelişkili Marka"
            source=directory/"conflicting.tsv"
            source.write_text(rows[0]+"\n"+rows[1]+"\n"+"\t".join(conflicting)+"\n",encoding="utf-8")
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                 "--output",str(output)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,
                                "conflicting source values for one barcode must require review")
            self.assertEqual(output.read_bytes(),original,
                             "conflicting TSV rows must never rewrite the previously shipped catalog")

    def test_rejected_source_row_same_gtin_must_not_hide_conflict(self):
        """An incomplete/invalid nutrition report cannot make another GTIN row trustworthy."""
        original_rows=FIXTURE.read_text(encoding="utf-8").splitlines()
        header=original_rows[0]
        columns=header.split("\t")
        valid=original_rows[1]
        for case,field,value in [
            ("missing kcal", "energy-kcal_100g", ""),
            ("contradictory zero kcal", "energy-kcal_100g", "0"),
            ("missing name", "product_name_tr", ""),
        ]:
            with self.subTest(case=case),tempfile.TemporaryDirectory() as tmp:
                target=Path(tmp)/"packaged-foods.js"
                existing_catalog(target,[historic_product("96385074","Original old product",210)])
                before=target.read_bytes()
                broken=valid.split("\t")
                broken[columns.index(field)]=value
                if case=="missing name":broken[columns.index("product_name")]=""
                source=Path(tmp)/"disagree.tsv"
                for order in ((valid,"\t".join(broken)),("\t".join(broken),valid)):
                    source.write_text("\n".join([header,*order,""]),encoding="utf-8")
                    proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),
                                         "--output",str(target)],capture_output=True,text=True)
                    self.assertNotEqual(proc.returncode,0,
                        "opposing same-GTIN source row was silently skipped: "+case)
                    self.assertEqual(target.read_bytes(),before,
                        "conflicting OFF records must never replace the shipped source catalog")

    def test_reimport_adds_only_new_barcodes_without_rewriting_existing_records(self):
        """An OFF dump page cannot silently replace a previously shipped row."""
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            originals=[historic_product("8691234567890","Önceden yayımlanan ürün",315),
                       historic_product("96385074","Eski sekiz haneli ürün",210)]
            existing_catalog(output,originals)
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(output),"--limit","100"],capture_output=True,text=True)
            self.assertEqual(proc.returncode,0,proc.stderr)
            exported=read_catalog(output)
            self.assertEqual(len(exported),3,"new OFF products must extend rather than replace the shipped catalog")
            by_barcode={p["barcode"]:p for p in exported}
            for prior in originals:
                self.assertEqual(by_barcode[prior["barcode"]],prior,
                                 "a repeated barcode must preserve the old full source record")
            self.assertEqual(by_barcode["8691234567883"]["name"],"Örnek Yoğurt",
                             "a genuinely new source barcode is added")

    def test_reimport_refuses_corrupt_existing_catalog_without_replacement(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            output.write_text("/* old data */\n"+PREFIX+"[{bad JSON];\n",encoding="utf-8")
            original=output.read_bytes()
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(output)],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,"broken old data must block replacement")
            self.assertEqual(output.read_bytes(),original,"failed reimport must preserve old bytes")

    def test_historical_catalog_duplicate_json_keys_cannot_hide_source_conflict(self):
        """A parseable OLD JSON object with duplicate keys has ambiguous evidence.

        json.loads silently uses the last occurrence. A reimport must not
        overwrite the historic bytes while normalizing away a contradictory
        kcal or crowdsourced store report from the earlier occurrence.
        """
        for field,first in (("kcal",850),("reportedStores","A101")):
            with self.subTest(field=field),tempfile.TemporaryDirectory() as tmp:
                target=Path(tmp)/"packaged-foods.js"
                original=historic_product("96385074","Eski kaynaklı sentetik kayıt",210)
                existing_catalog(target,[original])
                key=json.dumps(field,ensure_ascii=False)
                needle=key+":"+json.dumps(original[field],ensure_ascii=False)
                forged=key+":"+json.dumps(first,ensure_ascii=False)+","+needle
                raw=target.read_text(encoding="utf-8")
                self.assertEqual(raw.count(needle),1)
                target.write_text(raw.replace(needle,forged,1),encoding="utf-8")
                before=target.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "Duplicate historical %s was silently normalized away"%field)
                self.assertEqual(target.read_bytes(),before,
                    "Ambiguous OFF provenance must be preserved unchanged for review")

    def test_reimport_refuses_semantically_corrupt_old_records_without_replacement(self):
        """A parseable old array can still have invalid source and nutrient facts."""
        variants={
            "missing source kcal": lambda row:row.update(kcal=None),
            "contradictory zero kcal": lambda row:row.update(kcal=0,protein=3.5),
            "fabricated nutrient basis": lambda row:row.update(basis="100 ml (verified)"),
            "invented market sale": lambda row:row.update(store="BİM"),
            "unsourced market filter": lambda row:row.update(reportedStores="",reportedMarketTags=["BİM"]),
            "unrelated evidence URL": lambda row:row.update(sourceReference="https://example.invalid/product/96385074"),
            "unrelated product identity": lambda row:row.update(id="off-8691234567890"),
        }
        for reason,damage in variants.items():
            with self.subTest(reason=reason),tempfile.TemporaryDirectory() as tmp:
                output=Path(tmp)/"packaged-foods.js"
                old=historic_product("96385074","Geçmiş kaynaklı kayıt",210)
                damage(old)
                existing_catalog(output,[old])
                original=output.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                     "--output",str(output)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "syntactically valid but semantically corrupt old catalog must block import: "+reason)
                self.assertEqual(output.read_bytes(),original,
                    "never rewrite damaged historic data to normalize it: "+reason)

    def test_reimport_refuses_forged_historical_category_or_malformed_source_labels(self):
        """An additive import must not ratify unsourced sales or serving claims.

        All generated OFF records have a fixed category and bounded, plain
        source-text brand/quantity/modified fields. Corrupt historical JSON
        can otherwise say that a product is in stock at Anpa Gross or carry
        a machine object as its package quantity while passing every numeric
        and reportedStores check. The original bytes must remain for review.
        """
        damage_cases={
            "invented current-sale category":lambda p:p.update(category="Anpa Gross: güncel stokta"),
            "non-string brand":lambda p:p.update(brand={"name":"Sahte marka"}),
            "non-string package quantity":lambda p:p.update(quantity={"grams":500}),
            "unbounded source quantity":lambda p:p.update(quantity="500 g "+"x"*800),
            "non-string source timestamp":lambda p:p.update(lastModified={"value":"now"}),
        }
        for reason,damage in damage_cases.items():
            with self.subTest(reason=reason),tempfile.TemporaryDirectory() as tmp:
                target=Path(tmp)/"packaged-foods.js"
                old=historic_product("96385074","Kaynaklı eski sentetik kayıt",210)
                damage(old)
                existing_catalog(target,[old])
                before=target.read_bytes()
                proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                     "--output",str(target)],capture_output=True,text=True)
                self.assertNotEqual(proc.returncode,0,
                    "invalid OFF historical category/label accepted: "+reason)
                self.assertEqual(target.read_bytes(),before,
                    "failed source review must preserve historical bytes: "+reason)

    def test_reimport_size_budget_failure_preserves_existing_catalog_atomically(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            existing_catalog(output,[historic_product("96385074","Önceki ürün",210)])
            original=output.read_bytes()
            self.assertLess(len(original),1200,"fixture needs room for the newly imported rows")
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),
                                 "--output",str(output),"--max-bytes","1200"],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0,"merged catalog must respect output budget")
            self.assertEqual(output.read_bytes(),original,"size error cannot truncate a shipped catalog")

    def test_import_and_audit(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            command=[sys.executable,str(IMPORT),"--input",str(FIXTURE),"--output",str(output),"--limit","100"]
            proc=subprocess.run(command,capture_output=True,text=True,check=False)
            self.assertEqual(proc.returncode,0,proc.stderr)
            content=output.read_text(encoding="utf-8")
            self.assertIn(PREFIX,content)
            products=json.loads(content.split(PREFIX,1)[1].strip().removesuffix(";"))
            self.assertEqual(len(products),2)
            self.assertEqual({p["barcode"] for p in products},{"8691234567890","8691234567883"})
            self.assertEqual(next(p for p in products if p["name"]=="Örnek Gofret")["brand"],"Örnek Marka")
            audit=subprocess.run([sys.executable,str(AUDIT),"--input",str(output)],capture_output=True,text=True)
            self.assertEqual(audit.returncode,0,audit.stdout+"\n"+audit.stderr)
    def test_release_gate_rejects_empty_catalog(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            output.write_text(PREFIX+"[];",encoding="utf-8")
            proc=subprocess.run([sys.executable,str(AUDIT),"--input",str(output),"--min-products","1"],capture_output=True,text=True)
            self.assertNotEqual(proc.returncode,0)
            self.assertIn("at least 1 required",proc.stdout)
    def test_release_gate_accepts_valid_fixture(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),"--output",str(output)],check=True,capture_output=True)
            proc=subprocess.run([sys.executable,str(AUDIT),"--input",str(output),"--min-products","1"],capture_output=True,text=True)
            self.assertEqual(proc.returncode,0,proc.stdout+proc.stderr)
    def test_gzip_dump_import(self):
        with tempfile.TemporaryDirectory() as tmp:
            source=Path(tmp)/"foods.tsv.gz"
            output=Path(tmp)/"packaged-foods.js"
            with gzip.open(source,"wb") as handle:
                handle.write(FIXTURE.read_bytes())
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(source),"--output",str(output)],capture_output=True,text=True)
            self.assertEqual(proc.returncode,0,proc.stderr)
            rows=json.loads(output.read_text(encoding="utf-8").split(PREFIX,1)[1].strip().removesuffix(";"))
            self.assertEqual(len(rows),2)
    def test_size_limit_rejects_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            output=Path(tmp)/"packaged-foods.js"
            proc=subprocess.run([sys.executable,str(IMPORT),"--input",str(FIXTURE),"--output",str(output),"--max-bytes","1024"],capture_output=True,text=True)
            # Either the small fixture fits the limit or the importer refuses it.
            if proc.returncode!=0:
                self.assertFalse(output.exists())
                self.assertIn("size budget",proc.stderr)
            else:
                self.assertLessEqual(output.stat().st_size,1024)

if __name__=="__main__":unittest.main()
