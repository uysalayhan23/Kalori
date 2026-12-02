#!/usr/bin/env python3
"""Read-only independent FDC source audit. Does not import build_usda_bulk.py.
Input: official FNDDS JSON ZIP and SR Legacy CSV ZIP. No download or repo writes.
PASS means content comparison only; retain official download provenance separately.
"""
import argparse
import collections
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import zipfile

MACROS = {'protein':'1003','fat':'1004','carbs':'1005','fiber':'1079','sugars':'2000','sodium':'1093','potassium':'1092','calcium':'1087','iron':'1089','vitaminC':'1162','cholesterol':'1253','saturatedFat':'1258'}
ENERGY = ('2048','2047','1008')
FNDDS = 'USDA FNDDS 2021-2023'
SR = 'USDA SR Legacy 2018'
COUNTS = {FNDDS:5431, SR:7793}

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def require(ok, message):
    if not ok: raise ValueError(message)

def numeric(raw, maximum=1_000_000):
    if isinstance(raw, bool): return None
    try: value=float(raw)
    except (ValueError,TypeError,OverflowError): return None
    if not math.isfinite(value) or not 0 <= value <= maximum: return None
    return round(value,6)

def member(z, name):
    found=[x for x in z.namelist() if x.rsplit('/',1)[-1]==name]
    require(len(found)==1, f'Expected unique archive member {name}: {len(found)}')
    return found[0]

def csvrows(z,name):
    with z.open(member(z,name)) as f:
        reader=csv.DictReader(io.TextIOWrapper(f,encoding='utf-8-sig',newline=''),strict=True)
        fields=reader.fieldnames or []
        require(bool(fields) and all(fields),f'Missing or empty CSV header: {name}')
        require(len(fields)==len(set(fields)),f'Duplicate CSV header: {name}')
        for row in reader:
            require(None not in row and all(v is not None for v in row.values()),f'Malformed CSV row: {name}:{reader.line_num}')
            yield row

def measures(rows, gram, label):
    result=[]; keys=set()
    for p in rows:
        g=numeric(p.get(gram),100000)
        s=str(p.get(label) or p.get('modifier') or '').strip()
        if g is None or g<=0 or not s or len(s)>120: continue
        k=(s.casefold(),g)
        if k not in keys:
            keys.add(k);result.append({'grams':g,'label':s})
    return result

def record(out, ident, desc, category, values, portions, source, code=''):
    if type(ident) is not int or ident<=0 or not isinstance(desc,str) or not desc.strip(): return
    energy=next((values[n] for n in ENERGY if n in values),None)
    if energy is None or energy>1000: return
    require(ident not in out,f'Duplicate official food id {ident}')
    row={'id':f'usda-{ident}','fdcId':ident,'name':desc.strip()[:260], 'category':str(category or 'USDA foods')[:100], 'source':source,'sourceReference':f'https://fdc.nal.usda.gov/food-details/{ident}/nutrients','verification':'published_dataset','basis':'per_100g','language':'en','kcal':energy,'portions':portions}
    if code: row['foodCode']=code
    row.update({k:values.get(n) for k,n in MACROS.items()})
    out[ident]=(row,values)

def reference(fndds,sr):
    rows={}; definitions={}
    with zipfile.ZipFile(fndds) as z:
        raw=json.loads(z.read(member(z,'surveyDownload.json')),object_pairs_hook=unique_json)
        require(isinstance(raw.get('SurveyFoods'),list),'Missing SurveyFoods')
        for food in raw['SurveyFoods']:
            values={}
            for entry in food.get('foodNutrients') or []:
                meta=entry.get('nutrient') or {}; ident=meta.get('id'); value=numeric(entry.get('amount')); unit=str(meta.get('unitName') or '').strip()
                if type(ident) is not int or value is None or not unit: continue
                key=str(ident);definitions[key]={'name':str(meta.get('name') or ident),'unit':unit};values[key]=value
            record(rows,food.get('fdcId'),food.get('description'),(food.get('wweiaFoodCategory') or {}).get('wweiaFoodCategoryDescription'),values,measures(food.get('foodPortions') or [],'gramWeight','portionDescription'),FNDDS,str(food.get('foodCode') or ''))
    with zipfile.ZipFile(sr) as z:
        sr_ids=set()
        for n in csvrows(z,'nutrient.csv'):
            key=str(int(n['id']));require(key not in sr_ids,f'Duplicate SR nutrient definition {key}');sr_ids.add(key);definitions[key]={'name':n.get('name') or key,'unit':str(n.get('unit_name') or '')}
        categories={n['id']:n['description'] for n in csvrows(z,'food_category.csv')}
        byfood=collections.defaultdict(dict)
        for n in csvrows(z,'food_nutrient.csv'):
            key=str(int(n['nutrient_id'])); value=numeric(n.get('amount'))
            if key in sr_ids and value is not None: byfood[int(n['fdc_id'])][key]=value
        portions=collections.defaultdict(list)
        for n in csvrows(z,'food_portion.csv'): portions[int(n['fdc_id'])].append(n)
        for n in csvrows(z,'food.csv'):
            ident=int(n['fdc_id'])
            record(rows,ident,n.get('description'),categories.get(n.get('food_category_id')),byfood[ident],measures(portions[ident],'gram_weight','portion_description'),SR)
    return rows,definitions

def unique_json(pairs):
    d={}
    for k,v in pairs:
        require(k not in d, f'Duplicate JSON key {k}'); d[k]=v
    return d

def load_catalog(root):
    index=(root/'usda-foods.js').read_text(encoding='utf-8')
    marker='globalThis.KaloriUSDAFoods='
    require(index.count(marker)==1 and index.rstrip().endswith(';'),'Unexpected USDA JS envelope')
    return (json.loads(index.split(marker,1)[1].rstrip()[:-1],object_pairs_hook=unique_json),json.loads((root/'usda-nutrients.json').read_text(encoding='utf-8'),object_pairs_hook=unique_json))

def compare(index,details,reference_rows,definitions,expected_counts=COUNTS):
    require(index.get('version')==details.get('version')==1,'Wrong catalogue version')
    require(index.get('sources')==[FNDDS,SR],'Wrong source labels')
    actual={}
    for row in index['foods']:
        ident=row['fdcId'];require(type(ident) is int and ident not in actual,f'Duplicate/invalid candidate food ID {ident}');actual[ident]=row
    require(collections.Counter(row['source'] for row in actual.values())==expected_counts,'Unexpected candidate source counts')
    require(collections.Counter(row[0]['source'] for row in reference_rows.values())==expected_counts,'Unexpected reference source counts')
    require(actual.keys()==reference_rows.keys(),'FDC ID set mismatch')
    require(set(details['foods'])=={str(i) for i in actual},'Detailed nutrient ID set mismatch')
    require(details['definitions']==definitions,'Nutrient definitions mismatch')
    errors=[]
    for ident,(expected,values) in reference_rows.items():
        a=actual[ident]
        if a!=expected:
            errors.append({'id':ident,'index_fields':[k for k in sorted(a.keys()|expected.keys()) if k not in a or k not in expected or a[k]!=expected[k]]})
        b=details['foods'][str(ident)]
        if b!=values:
            errors.append({'id':ident,'nutrient_ids':[k for k in sorted(b.keys()|values.keys()) if k not in b or k not in values or b[k]!=values[k]]})
    return {'status':'PASS_CONTENT_COMPARISON' if not errors else 'FAIL','records':len(actual),'source_counts':dict(expected_counts),'errors':len(errors),'examples':errors[:30]}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--repo',type=Path,required=True);p.add_argument('--fndds',type=Path,required=True);p.add_argument('--sr',type=Path,required=True)
    a=p.parse_args()
    try:
        paths=[a.fndds,a.sr,a.repo/'usda-foods.js',a.repo/'usda-nutrients.json']
        hashes={str(x):sha(x) for x in paths}
        ref,defs=reference(a.fndds,a.sr)
        report=compare(*load_catalog(a.repo),ref,defs)
        require(hashes=={str(x):sha(x) for x in paths},'Inputs changed during audit')
        report.update(input_sha256=hashes,official_download_provenance='Must be established externally; local hashes record supplied bytes')
        print(json.dumps(report,indent=2,ensure_ascii=False));return 0 if report['status']=='PASS_CONTENT_COMPARISON' else 1
    except (OSError,ValueError,KeyError,TypeError,csv.Error,zipfile.BadZipFile) as e:
        print(json.dumps({'status':'BLOCKED_OR_FAIL','reason':str(e)},ensure_ascii=False));return 1

if __name__=='__main__': raise SystemExit(main())
