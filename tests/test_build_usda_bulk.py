"""Small deterministic fixtures for the source-accurate USDA bulk importer."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_usda_bulk", ROOT / "tools" / "build_usda_bulk.py")
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)


class FoodDataCentralImporterTests(unittest.TestCase):
    def test_numeric_missing_and_invalid_are_not_fabricated(self):
        self.assertIsNone(importer.number(None))
        self.assertIsNone(importer.number("NaN"))
        self.assertIsNone(importer.number(-2))
        self.assertIsNone(importer.number("Infinity"))
        self.assertEqual(importer.number("4.250"), 4.25)
        self.assertEqual(importer.number("0"), 0)

    def test_portions_use_source_gram_weights(self):
        rows = [
            {"portionDescription": "1 cup", "gramWeight": 244},
            {"portionDescription": "1 cup", "gramWeight": 244},
            {"portionDescription": "1 tbsp", "gramWeight": 15.25},
            {"portionDescription": "missing", "gramWeight": None},
        ]
        self.assertEqual(importer.portions(rows), [
            {"label": "1 cup", "grams": 244},
            {"label": "1 tbsp", "grams": 15.25}
        ])

    def test_no_food_without_official_energy(self):
        definition = {"1003": {"name": "Protein", "unit": "g"}}
        self.assertIsNone(importer.make_food(1, "Mystery", "Sample", {1003: 4}, [], "USDA", definition))
        self.assertIsNone(importer.make_food(1, "Mystery", "Sample", {1008: 1200}, [], "USDA", definition))
        self.assertEqual(importer.make_food(23, "Test", "Foods", {1008: 80, 1003: 5}, [], "USDA", definition)["protein"], 5)

    def test_fndds_archive_keeps_exact_provenance_and_measures(self):
        import json
        fixture = {"SurveyFoods": [{
            "fdcId": 2705385, "description": "Milk, whole", "foodCode": "11111000",
            "wweiaFoodCategory": {"wweiaFoodCategoryDescription": "Milk, whole"},
            "foodNutrients": [
                {"nutrient": {"id": 1008, "name": "Energy", "unitName": "kcal"}, "amount": 61},
                {"nutrient": {"id": 1003, "name": "Protein", "unitName": "g"}, "amount": 3.27}
            ],
            "foodPortions": [{"portionDescription": "1 cup", "gramWeight": 244}]
        }]}
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "fndds.zip"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("surveyDownload.json", json.dumps(fixture))
            definitions = {}
            rows = importer.read_fndds(archive, definitions)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["name"], "Milk, whole")
        self.assertEqual(rows[0]["kcal"], 61)
        self.assertEqual(rows[0]["protein"], 3.27)
        self.assertEqual(rows[0]["portions"], [{"label": "1 cup", "grams": 244}])
        self.assertEqual(rows[0]["source"], "USDA FNDDS 2021-2023")
        self.assertEqual(rows[0]["sugars"], None)
        self.assertEqual(rows[0]["nutrients"]["1003"], 3.27)
        self.assertIn("2705385", rows[0]["sourceReference"])

    def test_sr_legacy_joins_nutrients_categories_and_portions(self):
        files = {
            "nutrient.csv": "id,name,unit_name\n1008,Energy,kcal\n1003,Protein,g\n",
            "food_category.csv": "id,description\n1,Dairy and Egg Products\n",
            "food.csv": "fdc_id,description,food_category_id\n123,Whole egg cooked,1\n",
            "food_nutrient.csv": "fdc_id,nutrient_id,amount\n123,1008,143\n123,1003,12.58\n",
            "food_portion.csv": "fdc_id,portion_description,gram_weight,modifier\n123,1 large egg,50,\n",
        }
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "sr.zip"
            with zipfile.ZipFile(archive, "w") as z:
                for name, content in files.items():
                    z.writestr("dataset/" + name, content)
            rows = importer.read_sr(archive, {})
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["category"], "Dairy and Egg Products")
        self.assertEqual(rows[0]["kcal"], 143)
        self.assertEqual(rows[0]["protein"], 12.58)
        self.assertEqual(rows[0]["portions"], [{"label": "1 large egg", "grams": 50}])


if __name__ == "__main__":
    unittest.main()
