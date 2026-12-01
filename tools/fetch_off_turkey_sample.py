#!/usr/bin/env python3
"""Fetch ONE bounded Open Food Facts Turkey search page and export to packaged-foods.js.
This is a manually run data-acquisition tool, NOT a scheduled task or APK build.
Requires internet, uses one search request (OFF rate limits apply).
"""
import argparse,json,sys,urllib.parse,urllib.request,os,tempfile
from pathlib import Path
from import_openfoodfacts import (row_to_product,valid_existing_product,valid_gtin,
                                  canonical_gtin_key,HISTORIC_JS_PRELUDE,unambiguous_json_object,
                                  lossless_off_json_float)

API="https://world.openfoodfacts.org/api/v2/search"
FIELDS="code,product_name_tr,product_name,brands,stores,countries_tags,nutriments,quantity,last_modified_t"
def from_api(item):
    n=item.get("nutriments") or {}
    stores=item.get("stores") or ""
    # The shared TSV mapper keeps only 200 characters of reportedStores.
    # Cutting halfway through a segment like 'BİMx' could manufacture a
    # complete 'BİM' match even though the source never reported that shop.
    # Reject unrepresentable raw provenance rather than assigning a market.
    if isinstance(stores,str) and len(stores.strip())>200:
        raise ValueError("OFF stores source exceeds lossless 200-character limit")
    return {"code":item.get("code") or "",
      "product_name_tr":item.get("product_name_tr") or "",
      "product_name":item.get("product_name") or "",
      "brands":item.get("brands") or "", "stores":stores,
      "countries_tags":",".join(item.get("countries_tags") or []),
      "energy-kcal_100g":n.get("energy-kcal_100g"),
      "proteins_100g":n.get("proteins_100g"), "fat_100g":n.get("fat_100g"),
      "carbohydrates_100g":n.get("carbohydrates_100g"),
      "quantity":item.get("quantity") or "",
      "last_modified_datetime":str(item.get("last_modified_t") or "")}
def main():
    p=argparse.ArgumentParser(description="Single bounded OFF Turkey sample search")
    p.add_argument("--output",default="packaged-foods.js")
    p.add_argument("--page-size",type=int,default=100)
    p.add_argument("--page",type=int,default=1)
    p.add_argument("--max-bytes",type=int,default=5_000_000)
    args=p.parse_args()
    if not 1<=args.page_size<=100:p.error("page-size must be 1..100")
    if not 1<=args.page<=10000:p.error("page must be positive")
    if not 1024<=args.max_bytes<=100_000_000:p.error("invalid size budget")
    query=urllib.parse.urlencode({"countries_tags":"en:turkey","page":args.page,
                                   "page_size":args.page_size,"fields":FIELDS})
    request=urllib.request.Request(API+"?"+query,
       headers={"User-Agent":"KaloriApp/0.1 (https://github.com/uysalayhan23/Kalori; educational offline catalog)",
                "Accept":"application/json"})
    try:
        with urllib.request.urlopen(request,timeout=35) as response:
            # urllib follows HTTP redirects automatically. Do not label JSON
            # supplied by a different origin as an Open Food Facts record.
            # BytesIO-only test doubles have no geturl(); network responses do.
            final_url=response.geturl() if hasattr(response,"geturl") else request.full_url
            endpoint=urllib.parse.urlsplit(final_url)
            if (endpoint.scheme!="https" or endpoint.netloc!="world.openfoodfacts.org"
                    or endpoint.path!="/api/v2/search"):
                raise ValueError("OFF API response redirected to an untrusted endpoint")
            raw=response.read(3_000_001)
            if len(raw)>3_000_000:raise ValueError("API payload unexpectedly large")
    except Exception as exc:
        p.exit(2,f"OFF API unavailable: {exc}\n")
    # Python's default JSON parser keeps only the last of duplicate source
    # members. A second raw OFF energy, barcode or country claim must not
    # silently disappear before its GTIN and nutrition evidence is audited.
    try:
        response=json.loads(raw,object_pairs_hook=unambiguous_json_object,
                            parse_float=lossless_off_json_float)
    except (ValueError,UnicodeError,TypeError) as exc:
        p.exit(5,f"Ambiguous or malformed OFF API JSON; catalog unchanged: {exc}\n")
    if not isinstance(response,dict):p.error("Unexpected OFF response")
    items=response.get("products")
    if not isinstance(items,list):p.error("Unexpected OFF response")
    products={}
    source_rows={}
    source_gtin_spellings={}
    for item in items:
        if not isinstance(item,dict):continue
        raw_code=item.get("code")
        # A malformed, unrelated non-GTIN row should not prevent processing
        # the rest of a usable page. Once the GTIN is structurally valid,
        # however, malformed source fields are provenance uncertainty and
        # must fail closed, not disappear in favour of a second report.
        if not isinstance(raw_code,str) or not valid_gtin(raw_code.strip()):
            continue
        try:
            source=from_api(item)
            normalized=row_to_product(source)
        except (AttributeError,TypeError,ValueError) as exc:
            p.exit(5,f"Malformed OFF API source row for barcode {raw_code.strip()}; existing catalog unchanged: {exc}\n")
        code=source["code"]
        if isinstance(code,str):
            # The TSV normalizer trims ASCII GTIN text. Use that same identity
            # for source evidence, so padding cannot hide a contradictory row.
            code=code.strip()
            source["code"]=code
        if isinstance(code,str) and valid_gtin(code):
            identity=canonical_gtin_key(code)
            prior_spelling=source_gtin_spellings.get(identity)
            if prior_spelling is not None and prior_spelling!=code:
                p.exit(5,"Conflicting zero-padded OFF API GTIN aliases; catalog unchanged.\n")
            # A malformed or implausible nutritional report still contributes
            # conflicting source evidence. Checking duplicates *after* row
            # normalization silently discards that row and chooses its peer.
            if identity in source_rows and source_rows[identity]!=source:
                p.exit(5,f"Conflicting OFF API source rows for barcode {code}; existing catalog unchanged.\n")
            source_rows[identity]=source
            source_gtin_spellings[identity]=code
        if normalized:
            barcode=normalized["barcode"]
            if barcode in products and products[barcode]!=normalized:
                p.exit(5,f"Conflicting OFF API product records for barcode {barcode}; existing catalog unchanged.\n")
            products[barcode]=normalized
    if not products:p.exit(3,"No usable Turkey products found. Existing catalog unchanged.\n")
    ordered=sorted(products.values(),key=lambda x:(x["name"].casefold(),x["barcode"]))
    output="/* Open Food Facts ODbL https://world.openfoodfacts.org/ - community data; not verified shop availability. */\n"
    output+="globalThis.KaloriPackagedFoods="+json.dumps(ordered,ensure_ascii=False,separators=(",",":"))+";\n"
    if len(output.encode("utf-8"))>args.max_bytes:p.exit(4,"Output exceeds size budget; existing file unchanged.\n")
    target=Path(args.output)
    existing_raw=None
    if target.exists():
        try:
            existing_raw=target.read_text(encoding="utf-8")
        except (OSError,UnicodeError) as exc:
            p.exit(5,f"Existing catalog unreadable; refusing to overwrite: {exc}\n")
        prefix="globalThis.KaloriPackagedFoods="
        assignment_start=existing_raw.find(prefix)
        if (assignment_start<0 or
                HISTORIC_JS_PRELUDE.fullmatch(existing_raw[:assignment_start]) is None or
                not existing_raw.strip().endswith(";")):
            p.exit(5,"Existing catalog is unrecognized; refusing to overwrite.\\n")
        try:
            # Reuse the TSV importer’s exact raw-catalog provenance rules;
            # duplicate decoded keys and executable prelude cannot be
            # laundered into a fresh, apparently authoritative OFF catalog.
            previous=json.loads(existing_raw[assignment_start+len(prefix):].strip()[:-1],
                                object_pairs_hook=unambiguous_json_object,
                                parse_float=lossless_off_json_float)
            if not isinstance(previous,list):raise ValueError("catalog must be an array")
            historical_barcodes=set()
            historical_gtin_spellings={}
            for entry in previous:
                # Share the TSV importer's strict historic-provenance rules.
                # An additive API page must never re-publish a damaged catalog
                # with invented 0 kcal, OFF attribution, or retailer tags.
                # The older shipped barcode checksum anomaly is preserved.
                if not valid_existing_product(entry):
                    raise ValueError("invalid existing product or source evidence")
                if entry["barcode"] in historical_barcodes:
                    raise ValueError("duplicate historical barcode "+entry["barcode"])
                historical_barcodes.add(entry["barcode"])
                identity=canonical_gtin_key(entry["barcode"])
                prior_spelling=historical_gtin_spellings.get(identity)
                if (prior_spelling is not None and prior_spelling!=entry["barcode"] or
                        identity in source_gtin_spellings and
                        source_gtin_spellings[identity]!=entry["barcode"]):
                    raise ValueError("conflicting zero-padded historical GTIN aliases")
                historical_gtin_spellings[identity]=entry["barcode"]
                # A later community response can be incomplete or corrected without
                # review. This *additive* acquisition must never silently replace
                # a product already shipped with an existing barcode.
                products[entry["barcode"]]=entry
        except (ValueError,TypeError) as exc:
            p.exit(5,f"Existing catalog invalid; refusing to overwrite: {exc}\\n")
        ordered=sorted(products.values(),key=lambda x:(x["name"].casefold(),x["barcode"]))
        output="/* Open Food Facts ODbL https://world.openfoodfacts.org/ - community data; not verified shop availability. */\n"
        output+="globalThis.KaloriPackagedFoods="+json.dumps(ordered,ensure_ascii=False,separators=(",",":"))+";\n"
        if len(output.encode("utf-8"))>args.max_bytes:
            p.exit(4,"Merged output exceeds size budget; existing file unchanged.\n")
    target.parent.mkdir(parents=True,exist_ok=True)
    handle=tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=target.parent,delete=False,suffix=".tmp")
    try:
        with handle as out:out.write(output)
        # A parallel import/manual edit must not disappear behind our older
        # snapshot. This checks the race just before replacement; it is not
        # an atomic filesystem compare-and-swap across separate processes.
        if existing_raw is None:
            if target.exists():p.exit(5,"Catalog appeared during import; refusing to overwrite.\n")
        elif not target.exists() or target.read_text(encoding="utf-8")!=existing_raw:
            p.exit(5,"Catalog changed during import; refusing to overwrite.\n")
        os.replace(handle.name,target)
    finally:
        if os.path.exists(handle.name):os.unlink(handle.name)
    print(json.dumps({"products_exported":len(ordered),"search_page":args.page,
                      "page_size":args.page_size,"output":args.output},ensure_ascii=False))
if __name__=="__main__":main()
