#!/usr/bin/env python3
"""Build a reproducible offline nutrient+portion catalogue from official USDA archives.

USDA FoodData Central data are public domain (CC0). Source archives are not
committed; every output row retains its FDC ID and original English description.
No automated Turkish translations or nutritional values are synthesized.

Usage: python tools/build_usda_bulk.py --fndds FNDDS-2024.zip --sr SR-2018.zip --output usda-foods.js
Also writes usda-nutrients.json next to the index, loaded only for expanded details.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
from pathlib import Path
import zipfile

KEY_NUTRIENTS = {
    "protein": 1003,
    "fat": 1004,
    "carbs": 1005,
    "fiber": 1079,
    "sugars": 2000,
    "sodium": 1093,
    "potassium": 1092,
    "calcium": 1087,
    "iron": 1089,
    "vitaminC": 1162,
    "cholesterol": 1253,
    "saturatedFat": 1258,
}
ENERGY_IDS = (2048, 2047, 1008)
MAX_RECORDS = 30000


def number(value, *, maximum=1_000_000):
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(n) or n < 0 or n > maximum:
        return None
    rounded = round(n, 6)
    return int(rounded) if rounded.is_integer() else rounded


def portions(items, weight="gramWeight", description="portionDescription"):
    result, seen = [], set()
    for portion in items:
        grams = number(portion.get(weight), maximum=100000)
        label = str(portion.get(description) or portion.get("modifier") or "").strip()
        if grams is None or grams <= 0 or not label or len(label) > 120:
            continue
        key = (label.casefold(), grams)
        if key in seen:
            continue
        seen.add(key)
        result.append({"label": label, "grams": grams})
    return result


def make_food(fdc_id, name, category, nutrients, portion_rows, source, definitions, code=""):
    if not isinstance(fdc_id, int) or fdc_id <= 0 or not isinstance(name, str) or not name.strip():
        return None
    energy = next((nutrients[n] for n in ENERGY_IDS if n in nutrients), None)
    if energy is None or energy > 1000:
        return None
    food = {
        "id": "usda-" + str(fdc_id), "name": name.strip()[:260],
        "category": str(category or "USDA foods")[:100], "kcal": energy,
        "source": source, "verification": "published_dataset", "basis": "per_100g",
        "language": "en", "sourceReference": "https://fdc.nal.usda.gov/food-details/" + str(fdc_id) + "/nutrients",
        "fdcId": fdc_id,
    }
    if code:
        food["foodCode"] = code
    for name, nutrient_id in KEY_NUTRIENTS.items():
        food[name] = nutrients.get(nutrient_id)
    food["portions"] = portion_rows
    # Full numeric nutrient measurements stay with the row; units are in
    # the separate nutrientDefinitions dictionary to avoid repeating labels.
    food["nutrients"] = {str(k): v for k, v in sorted(nutrients.items()) if str(k) in definitions}
    return food


def read_fndds(archive, definitions):
    with zipfile.ZipFile(archive) as z:
        matches = [name for name in z.namelist() if name.endswith("surveyDownload.json")]
        if len(matches) != 1:
            raise ValueError("FNDDS archive missing unique surveyDownload.json")
        source = json.loads(z.read(matches[0]))
    foods = source.get("SurveyFoods") if isinstance(source, dict) else None
    if not isinstance(foods, list):
        raise ValueError("FNDDS must include SurveyFoods")
    records = []
    for row in foods:
        if not isinstance(row, dict):
            continue
        nutrient_values = {}
        for nutrient in row.get("foodNutrients") or []:
            meta = nutrient.get("nutrient") or {}
            nutrient_id = meta.get("id")
            amount = number(nutrient.get("amount"))
            if not isinstance(nutrient_id, int) or amount is None:
                continue
            unit = str(meta.get("unitName") or "").strip()
            if not unit:
                continue
            definitions[str(nutrient_id)] = {"name": str(meta.get("name") or nutrient_id), "unit": unit}
            nutrient_values[nutrient_id] = amount
        cat = (row.get("wweiaFoodCategory") or {}).get("wweiaFoodCategoryDescription")
        record = make_food(row.get("fdcId"), row.get("description"), cat,
                           nutrient_values, portions(row.get("foodPortions") or []),
                           "USDA FNDDS 2021-2023", definitions, str(row.get("foodCode") or ""))
        if record is not None:
            records.append(record)
    return records


def csv_rows(archive, suffix):
    matches = [name for name in archive.namelist() if name.endswith("/" + suffix) or name == suffix]
    if len(matches) != 1:
        raise ValueError("SR Legacy archive missing unique " + suffix)
    with archive.open(matches[0]) as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))


def read_sr(archive, definitions):
    with zipfile.ZipFile(archive) as z:
        nutrient_ids = {}
        for row in csv_rows(z, "nutrient.csv"):
            try:
                nid = int(row["id"])
            except (KeyError, ValueError):
                continue
            unit = str(row.get("unit_name") or "")
            definitions[str(nid)] = {"name": row.get("name") or str(nid), "unit": unit}
            nutrient_ids[nid] = True
        categories = {row["id"]: row["description"] for row in csv_rows(z, "food_category.csv")}
        nutrient_by_food = {}
        for row in csv_rows(z, "food_nutrient.csv"):
            try:
                fdc_id, nid = int(row["fdc_id"]), int(row["nutrient_id"])
            except (ValueError, KeyError):
                continue
            amount = number(row.get("amount"))
            if nid in nutrient_ids and amount is not None:
                nutrient_by_food.setdefault(fdc_id, {})[nid] = amount
        portions_by_food = {}
        for row in csv_rows(z, "food_portion.csv"):
            try:
                fdc_id = int(row["fdc_id"])
            except (ValueError, KeyError):
                continue
            portions_by_food.setdefault(fdc_id, []).append(row)
        records = []
        for row in csv_rows(z, "food.csv"):
            try:
                fdc_id = int(row["fdc_id"])
            except (ValueError, KeyError):
                continue
            record = make_food(fdc_id, row.get("description"), categories.get(row.get("food_category_id")),
                               nutrient_by_food.get(fdc_id, {}),
                               portions(portions_by_food.get(fdc_id, []), weight="gram_weight", description="portion_description"),
                               "USDA SR Legacy 2018", definitions)
            if record is not None:
                records.append(record)
    return records


def build(fndds, sr):
    definitions = {}
    records = read_fndds(fndds, definitions) + read_sr(sr, definitions)
    if not records or len(records) > MAX_RECORDS:
        raise ValueError("Unexpected number of USDA foods")
    ids = [food["id"] for food in records]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate USDA FDC ID")
    return {"version": 1, "sources": ["USDA FNDDS 2021-2023", "USDA SR Legacy 2018"],
            "nutrientDefinitions": definitions, "foods": records}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fndds", type=Path, required=True)
    parser.add_argument("--sr", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--nutrients-output", type=Path, help="Optional nutrient detail JSON target")
    args = parser.parse_args()
    if not args.fndds.is_file() or not args.sr.is_file():
        parser.error("USDA source archive missing")
    result = build(args.fndds, args.sr)
    nutrients = {str(row["fdcId"]): row.pop("nutrients") for row in result["foods"]}
    definitions = result.pop("nutrientDefinitions")
    details = {"version": 1, "definitions": definitions, "foods": nutrients}
    body = "/* Official USDA FoodData Central FNDDS and SR Legacy; CC0. Generated index. */\n"
    body += "globalThis.KaloriUSDAFoods=" + json.dumps(result, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";\n"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(body, encoding="utf-8")
    nutrient_path = args.nutrients_output or args.output.with_name("usda-nutrients.json")
    nutrient_path.write_text(json.dumps(details, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")
    print("USDA records:", len(result["foods"]), "with portions:", sum(bool(x["portions"]) for x in result["foods"]),
          "nutrient definitions:", len(definitions), "index bytes:", args.output.stat().st_size,
          "detail bytes:", nutrient_path.stat().st_size)


if __name__ == "__main__":
    main()
