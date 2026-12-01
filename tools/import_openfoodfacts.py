#!/usr/bin/env python3
"""Stream an Open Food Facts TSV dump into a compact JS food catalog.

Usage:
  python tools/import_openfoodfacts.py --input en.openfoodfacts.org.products.csv --output packaged-foods.js
The OFF export file is tab-separated (despite the .csv extension); .gz is supported. No network or pip.
Only rows tagged as Turkey, with a real product name, barcode and reported kcal/100 g
(or kcal/100 ml) are retained. Do not infer a store from a brand.
License: Open Food Facts ODbL; attribution/share-alike obligations apply.
"""
import argparse,csv,json,re,sys,gzip,unicodedata,os,tempfile,math
from decimal import Decimal, InvalidOperation
from datetime import datetime, timedelta, timezone
from pathlib import Path

FIELDS=("code","product_name_tr","product_name","brands","stores","countries_tags",
        "energy-kcal_100g","proteins_100g","fat_100g","carbohydrates_100g",
        "quantity","last_modified_datetime")

# Reimports preserve historic records verbatim, so each accepted field becomes
# a newly republished source claim. Unknown keys (e.g. guessed retailer stock
# or made-up serving grams) have no OFF importer provenance. Fail closed on
# such catalog damage without rewriting the original file.
HISTORIC_PRODUCT_FIELDS=frozenset({
    "id","barcode","name","brand","store","reportedStores","reportedMarketTags",
    "category","kcal","protein","fat","carbs","quantity","source",
    "verification","sourceReference","basis","lastModified",
})

# The JS bundle may have its shipped ODbL attribution block comment before
# the global assignment, but no executable statements. Searching for the
# assignment anywhere in a damaged previous file would silently discard an
# unknown script prefix and re-publish the remaining rows as clean OFF data.
# Tempered comment matching rejects embedded */ followed by arbitrary code.
HISTORIC_JS_PRELUDE=re.compile(r'\s*(?:/\*(?:(?!\*/)[\s\S])*\*/\s*)*')

MARKET_PATTERN = (
    ("BİM", r"bim(?: market(?:ler(?:i)?)?)?"),
    ("A101", r"a101(?: market(?:ler(?:i)?)?)?"),
    ("ŞOK", r"sok(?: market(?:ler(?:i)?)?)?"),
    ("Migros", r"migros(?: jet)?(?: market(?:ler(?:i)?)?)?"),
    ("Anpa Gross", r"anpa gross(?: market(?:ler(?:i)?)?)?"),
)

# Community fields are shown to people as source-attributed package labels.
# Invisible bidirectional overrides/isolates or control bytes can visually
# reverse a retailer, quantity or nutrient disclaimer without changing the
# underlying string. Reject such source text; never rewrite or strip it into
# a seemingly faithful OFF label. Normal Turkish/Arabic letters remain valid.
# LRM/RLM (U+200E/U+200F), Arabic Letter Mark (U+061C), and the
# deprecated U+206A..U+206F marks also control bidi display without
# appearing in printed product/store labels. Reject them as source evidence.
SOURCE_LABEL_CONTROLS=re.compile(r'[\x00-\x1f\x7f-\x9f\u061c\u200e-\u200f\u202a-\u202e\u2066-\u206f]')

def safe_source_label(value):
    # Invisible Unicode format characters beyond the known bidi controls
    # can forge a visually identical product, brand, quantity or store label.
    # E.g. "Ülker\u200b" and "Ülker" look alike, yet are distinct source
    # claims. Preserve the untrusted raw source by rejecting it rather than
    # stripping a zero-width space/soft hyphen/word joiner and republishing a
    # manufactured clean label. Actual Turkish/Arabic letters remain valid.
    return (isinstance(value,str) and SOURCE_LABEL_CONTROLS.search(value) is None
            and not any(unicodedata.category(char)=='Cf' for char in value))

def safe_source_timestamp(value):
    """Never publish arbitrary sales text as an OFF source update date.

    The shipped OFF records use Unix-second strings; older exports may use
    calendar ISO dates or full ISO datetime strings. Missing is still unknown.
    """
    if not safe_source_label(value) or len(value)>30:return False
    if value=='':return True
    # Even a syntactically valid Unix-second or ISO timestamp cannot be an
    # already-observed source modification decades in the future.  A small
    # one-day allowance tolerates timezone/clock skew without ratifying fake
    # community provenance (e.g. 2099-01-01 or Unix 4102444800).
    latest=datetime.now(timezone.utc)+timedelta(days=1)
    if re.fullmatch(r'[0-9]{1,11}',value):return int(value)<=latest.timestamp()
    if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ][0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?(?:Z|[+-][0-9]{2}:[0-9]{2})?)?',value):return False
    try:
        stamp=datetime.fromisoformat(value.replace('Z','+00:00'))
        offset=stamp.utcoffset()
        # datetime accepts artificial offsets up to 23:59. These are not
        # possible real-world source modification zones, yet would be
        # republished as a credible OFF lastModified provenance timestamp.
        # The civil bounds are asymmetric: UTC-12 to UTC+14. A symmetric
        # +/-14 check wrongly ratifies impossible UTC-12:30 or UTC-13 dates.
        # Keep valid ISO dates, UTC and historical timezone-less exports.
        if offset is not None and not -timedelta(hours=12)<=offset<=timedelta(hours=14):return False
        utc=stamp.replace(tzinfo=timezone.utc) if offset is None else stamp.astimezone(timezone.utc)
        return utc<=latest
    except (ValueError,OverflowError):
        return False

def reported_market_tags(stores):
    """Classify *reported* shops, never infer current stock or stores from brands.

    OFF's `stores` is voluntary, historical and often inconsistently spelled.
    The original free-text is preserved separately for attribution. Matches must
    consume whole comma/semicolon/pipe-delimited segments to avoid false tags.
    """
    segments=[]
    for raw in re.split(r"[,;|]", stores or ""):
        plain="".join(letter for letter in unicodedata.normalize("NFKD",raw.casefold())
                      if not unicodedata.combining(letter))
        segments.append(re.sub(r"\s+"," ",plain).strip())
    return [canonical for canonical,pattern in MARKET_PATTERN
            if any(re.fullmatch(pattern,segment) for segment in segments)]

def bounded_reported_stores(stores,limit=200):
    """Keep only complete OFF store segments within the bounded source field.

    A blind character cut can turn an unrecognized longer shop such as
    'BİM kırtasiye' into the *different* exact 'BİM' shop name.  Such an
    invented historical market tag then looks sourced in the app.  Drop the
    incomplete final comma/semicolon/pipe segment instead of inventing it.
    """
    if len(stores)<=limit:return stores
    prefix=stores[:limit]
    if stores[limit] in ',;|' or prefix[-1] in ',;|':return prefix
    boundary=max(prefix.rfind(separator) for separator in ',;|')
    return prefix[:boundary] if boundary>=0 else ''

def safe_number(raw, max_value):
    # JSON booleans are not observed nutrition measurements, even though
    # Python silently coerces True/False to 1.0/0.0 via float().
    if isinstance(raw,bool):return None
    # float() also accepts underscores ("0_5" -> 5) and non-ASCII decimal
    # digits. Neither is an unambiguous OFF source measurement. Require the
    # source's textual number to be an ASCII decimal before interpreting it;
    # retain normal signs, precision and scientific notation.
    if isinstance(raw,str) and not re.fullmatch(
            r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',
            raw.strip()):
        return None
    try:
        value=float(raw)
        if value!=value or not 0<=value<=max_value:return None
        # Binary float underflows some positive OFF strings to 0.0.  That
        # would publish an actual nonzero source measurement as verified zero.
        # Reject instead of silently changing its nutritional meaning.
        if value==0 and isinstance(raw,str):
            try:
                if not Decimal(raw.strip()).is_zero():return None
            except InvalidOperation:
                return None
        # Keep OFF's reported numeric precision. In particular, rounding a
        # small nonzero macronutrient to 0 changes its reported meaning.
        return value
    except (TypeError,ValueError):return None

def valid_existing_product(entry):
    """Fail closed on a damaged previous OFF catalog, never 'repair' it.

    Older shipped barcodes may predate our GTIN checksum validation, so the
    historical record is validated for identity/provenance and measurements
    without silently removing it for an invalid check digit.
    """
    if not isinstance(entry,dict):return False
    if not entry.keys()<=HISTORIC_PRODUCT_FIELDS:return False
    barcode=entry.get('barcode')
    if not isinstance(barcode,str) or not re.fullmatch(r'(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})',barcode):return False
    if entry.get('id')!='off-'+barcode or entry.get('source')!='Open Food Facts':return False
    if entry.get('sourceReference')!='https://world.openfoodfacts.org/product/'+barcode:return False
    if entry.get('verification')!='community_reported' or entry.get('store')!='':return False
    if (not safe_source_label(entry.get('name')) or not entry['name'].strip()
            or len(entry['name'])>160):return False
    # OFF category is a fixed, neutral UI grouping, not evidence of current
    # retailer availability. A damaged historical entry must not smuggle in
    # labels such as "Anpa Gross: in stock" and have an additive reimport
    # publish that forged sales claim as if it were sourced. The remaining
    # source-text labels also retain the original importer's type/size bounds
    # rather than normalizing arbitrary JSON objects into misleading strings.
    # Some older offline/API exports predate the optional display fields;
    # absence must remain backward compatible, but a claimed value cannot
    # contradict the only neutral category emitted by our importer.
    if 'category' in entry and entry['category']!='Paketli market ürünleri':return False
    for field,maximum in (('brand',90),('quantity',80),('lastModified',30)):
        if field in entry:
            value=entry[field]
            if not safe_source_label(value) or len(value)>maximum:return False
    if 'lastModified' in entry and not safe_source_timestamp(entry['lastModified']):return False
    def measured(value,maximum):
        return type(value) in (int,float) and math.isfinite(value) and 0<=value<=maximum
    if not measured(entry.get('kcal'),900):return False
    if any(value is not None and not measured(value,100) for value in
           (entry.get('protein'),entry.get('fat'),entry.get('carbs'))):return False
    # Independent 0..100 checks still ratify a self-contradictory source such
    # as 75 g protein + 35 g fat + 20 g carbohydrates for a 100 g basis.
    # Leave a small allowance for rounded community values; an unresolved
    # 100 ml basis is not permission to invent a compatible product label.
    if math.fsum(entry.get(key) or 0 for key in ('protein','fat','carbs'))>100.5:return False
    if entry['kcal']==0 and any(entry.get(key) is not None and entry[key]>0
                                for key in ('protein','fat','carbs')):return False
    # A historical community export with an unresolved g/ml basis must not
    # acquire an invented verified serving unit during an additive reimport.
    if entry.get('basis')!='100 g or 100 ml (verify product type/label)':return False
    stores=entry.get('reportedStores')
    # A historic catalog must not re-ratify a market token that exists only
    # after clipping unbounded raw source text. Fresh TSV/API paths already
    # write at most 200 complete characters; invalid older data stays intact.
    if not safe_source_label(stores) or len(stores)>200:return False
    if not isinstance(entry.get('reportedMarketTags'),list) or not all(
            isinstance(tag,str) for tag in entry['reportedMarketTags']):return False
    # Market filter tags are derived only from the raw historic OFF stores
    # field. An ungrounded tag must never turn into a manufactured retailer
    # association during an otherwise additive catalog import.
    if entry['reportedMarketTags']!=reported_market_tags(stores):return False
    return True

def unambiguous_json_object(pairs):
    """Reject duplicate historical source fields instead of last-value-wins.

    A prior OFF catalog may still be syntactically valid JSON while recording
    contradictory kcal or market evidence twice under the same key. Python's
    default json.loads silently discards the earlier value; an additive import
    must preserve the original bytes for review rather than ratify one value.
    """
    result={}
    for key,value in pairs:
        if key in result:raise ValueError("duplicate historical OFF JSON field: "+key)
        result[key]=value
    return result

def lossless_off_json_float(raw):
    """Reject raw OFF JSON decimals whose source value would become 0/Inf.

    json.loads() normally turns 1e-400 and -1e-400 into float zero,
    destroying source measurement evidence *before* row_to_product or
    valid_existing_product can distinguish real zero from underflow.
    The parser hook sees the exact raw numeric token before that conversion.
    """
    try:
        source=Decimal(raw)
        value=float(source)
    except (InvalidOperation,ValueError,OverflowError) as exc:
        raise ValueError("unrepresentable OFF JSON numeric source") from exc
    if not math.isfinite(value) or (value==0 and not source.is_zero()):
        raise ValueError("lossy OFF JSON numeric source underflow/overflow")
    return value

def valid_gtin(barcode):
    """Validate the GS1 GTIN-8/12/13/14 structure (not product ownership).

    The last digit is the modulo-10 check digit, with alternating 3/1
    weights applied to preceding digits from right to left. This does not
    establish that the claimed product/barcode association is genuine.
    """
    if len(barcode) not in (8,12,13,14) or not re.fullmatch(r"[0-9]+",barcode):
        return False
    checksum=int(barcode[-1])
    for index,digit in enumerate(reversed(barcode[:-1])):
        checksum+=int(digit)*(3 if index%2==0 else 1)
    return checksum%10==0

def canonical_gtin_key(barcode):
    """Compare GS1 keys without changing the source's barcode spelling.

    EAN-13 ``8691234567890`` and zero-padded GTIN-14 ``08691234567890``
    identify the same item. We retain whichever original OFF barcode is
    present for provenance, but cannot publish contradictory aliases.
    Call only after checking the barcode's accepted digit/length format.
    """
    return barcode.zfill(14)

def reported_in_turkey(row):
    raw_countries=row.get("countries_tags") or ""
    # Country tags are provenance, too. Inspect the raw source *before*
    # splitting/strip(): C0 record separators can disappear and a bidi
    # control in another segment can be silently ignored while publishing a
    # misleadingly clean en:turkey claim with sourced nutrition/GTIN.
    if not safe_source_label(raw_countries):return False
    countries=[x.strip() for x in raw_countries.lower().split(",")]
    return "en:turkey" in countries or "tr:turkiye" in countries

def row_to_product(row):
    if not reported_in_turkey(row):return None
    raw_barcode=row.get("code") or ""
    # Check the *raw* OFF code before strip(): Python treats ASCII file and
    # record separators (\x1c-\x1f) as whitespace. Otherwise a hidden C0
    # prefix/suffix would be removed and a different source token silently
    # published as a trustworthy GTIN with its nutrition and OFF URL.
    if not safe_source_label(raw_barcode):return None
    barcode=raw_barcode.strip()
    # Validate complete raw source fields BEFORE strip()/split() hide controls
    # in leading whitespace or in secondary brand tokens. Otherwise the
    # published shorter prefix can look like trustworthy source evidence.
    name_tr=row.get("product_name_tr") or ""
    name_original=row.get("product_name") or ""
    raw_brand=row.get("brands") or ""
    raw_stores=row.get("stores") or ""
    quantity=row.get("quantity") or ""
    modified=row.get("last_modified_datetime") or ""
    if not all(safe_source_label(value) for value in
               (name_tr,name_original,raw_brand,raw_stores,quantity,modified)):
        return None
    # Nutrition source evidence deserves the same raw-control check as source
    # names and GTINs. float("490\v") is 490.0 and "\v".strip() is empty:
    # without this check, C0-contaminated energy becomes a clean-looking
    # measured kcal and a contaminated macro can become an invented unknown.
    # Do this before float()/strip(), retaining real numeric API values.
    for column in ("energy-kcal_100g", "proteins_100g", "fat_100g",
                   "carbohydrates_100g"):
        raw=row.get(column)
        if isinstance(raw,str) and not safe_source_label(raw):return None
    name=name_tr.strip() or name_original.strip()
    if not valid_gtin(barcode) or not name or not safe_source_label(name):return None
    # OFF community fields are source evidence. Character clipping would
    # manufacture a new product name, brand, quantity or update timestamp
    # while presenting the truncated prefix as if it had been reported.
    # Exclude the unbounded row, retaining existing shipped records unchanged.
    if len(name)>160:return None
    if name.casefold() in ("unknown", "unbekannt", "sans nom", "ürün", "product"):return None
    kcal=safe_number(row.get("energy-kcal_100g"),900)
    if kcal is None:return None
    nutrition={}
    for key,column in (("protein","proteins_100g"),("fat","fat_100g"),
                       ("carbs","carbohydrates_100g")):
        raw=row.get(column)
        if (raw is None or isinstance(raw,bool)
                or (isinstance(raw,str) and not raw.strip())):
            # A genuinely absent OFF value is unknown, never an invented 0.
            # A legacy API boolean is also unmeasured rather than numeric;
            # keep existing nullable-macro compatibility for those records.
            nutrition[key]=None
        else:
            value=safe_number(raw,100)
            if value is None:
                # Invalid supplied numbers (negative, NaN, >100, nonnumeric
                # strings) are corrupt source evidence, not missing evidence.
                # Do not silently relabel them as nullable macronutrients.
                return None
            nutrition[key]=value
    # OFF's per-100 nutrition fields cannot honestly be published as a single
    # coherent source measurement when their known macro masses exceed the
    # reported 100-unit basis. Do not adjust them or silently omit a field.
    if math.fsum(value for value in nutrition.values() if value is not None)>100.5:return None
    if kcal == 0 and any(word in name.casefold() for word in ("gofret","çikolata","bisküvi","cips","kraker","kek","wafer","chocolate","biscuit","chips")):return None
    # Explicitly filter missing / impossible high values, without inventing values.
    if kcal == 0 and any(value is not None and value>0 for value in nutrition.values()):return None
    # OFF uses energy-kcal_100g even for drinks; leave liquid quantity interpretation unresolved.
    # Preserve serving-basis flag so the UI can avoid claiming gram equivalence.
    # Nutrient basis must be inspected against the package before claiming exact matching.
    brand=raw_brand.split(",")[0].strip()
    if (len(brand)>90 or len(quantity)>80 or not safe_source_timestamp(modified)
            or not all(safe_source_label(value) for value in (brand,quantity))):return None
    # OFF sometimes mistakenly puts the package quantity in the brands field.
    # Never promote such quantities as a manufacturer/brand label.
    if re.fullmatch(r"\d+(?:[.,]\d+)?\s*(?:g|gr|kg|l|ml)\.?",brand,re.IGNORECASE):
        brand=""
    stores=bounded_reported_stores(raw_stores.strip())
    # 'stores' is crowdsourced historical metadata, NOT verified current availability.
    return {"id":"off-"+barcode,"barcode":barcode,"name":name,
            "brand":brand,"store":"","reportedStores":stores,
            "reportedMarketTags":reported_market_tags(stores),
            "category":"Paketli market ürünleri","kcal":kcal,**nutrition,
            "quantity":quantity,
            "source":"Open Food Facts","verification":"community_reported",
            "sourceReference":"https://world.openfoodfacts.org/product/"+barcode,
            "basis":"100 g or 100 ml (verify product type/label)",
            "lastModified":modified}

def run():
    p=argparse.ArgumentParser()
    p.add_argument("--input",required=True);p.add_argument("--output",required=True)
    p.add_argument("--limit",type=int,default=40000)
    p.add_argument("--max-bytes",type=int,default=5_000_000,
                   help="Maximum resulting JS bytes; stop with an error, never silently truncate")
    args=p.parse_args()
    if not 1<=args.limit<=300000:p.error("limit out of range")
    if not 1024<=args.max_bytes<=100_000_000:p.error("max-bytes out of range")
    products={};count=0;rejected=0
    # A second, incomplete community report for a *valid* Turkish GTIN
    # cannot quietly disappear during nutrition filtering and leave another
    # source snapshot looking uniquely authoritative. This set is scoped to
    # the bounded input window; no nutrition values are inferred or repaired.
    rejected_turkey_gtins=set()
    source_gtin_spellings={}
    opener=gzip.open if str(args.input).lower().endswith(".gz") else open
    with opener(args.input,mode="rt",encoding="utf-8",newline="") as fh:
        rows=csv.DictReader(fh,delimiter="\t")
        if not {"code","countries_tags","energy-kcal_100g"}.issubset(rows.fieldnames or []):
            p.error("Wrong format or missing required Open Food Facts TSV columns")
        # DictReader silently applies last-column-wins for exact duplicates,
        # and keeps visually equivalent headings such as "code" / " code " or
        # "code" / BOM+"code" as independent keys. The importer would then
        # ignore a conflicting barcode or kcal in the second source column.
        # Refuse ambiguous evidence before writing anything to the catalog.
        # Zero-width format chars and C0/C1 control bytes are equally
        # misleading: code\u200b, code\x00 and energy-kcal_100g\x81 can
        # be visually indistinguishable from trusted source column names.
        if any(not safe_source_label(name) or
               any(unicodedata.category(char)=='Cf' for char in name)
               for name in rows.fieldnames):
            p.error("OFF TSV header contains invisible control/format characters; catalog unchanged")
        normalized_headers=[name.strip().lstrip("\ufeff").strip() for name in rows.fieldnames]
        if len(normalized_headers)!=len(set(normalized_headers)):
            p.error("Ambiguous OFF TSV: duplicate or equivalent column names; catalog unchanged")
        for row in rows:
            count+=1
            # DictReader silently puts excess fields under a None key and
            # pads missing fields with None. Both can shift the association
            # between a community barcode and its reported nutrition values.
            # Reject the malformed source row before examining its GTIN,
            # including if the row would otherwise be excluded by country.
            if None in row or any(value is None for value in row.values()):
                p.error(f"Malformed OFF TSV column count at row {count}; catalog unchanged")
            barcode=(row.get("code") or "").strip()
            f=row_to_product(row)
            if f:
                identity=canonical_gtin_key(f["barcode"])
                prior_spelling=source_gtin_spellings.get(identity)
                if prior_spelling is not None and prior_spelling!=f["barcode"]:
                    p.error("Conflicting zero-padded GTIN aliases in Open Food Facts source")
                if identity in rejected_turkey_gtins:
                    p.error("Conflicting incomplete Open Food Facts records for barcode " + barcode)
                # Conflicting source rows cannot be settled by arbitrary TSV
                # order: a later row may contain stale or malformed nutrition.
                previous_row=products.get(f["barcode"])
                if previous_row is not None and previous_row!=f:
                    p.error("Conflicting Open Food Facts records for barcode " + f["barcode"])
                products[f["barcode"]]=f
                source_gtin_spellings[identity]=f["barcode"]
            else:
                rejected+=1
                if valid_gtin(barcode) and reported_in_turkey(row):
                    identity=canonical_gtin_key(barcode)
                    if identity in source_gtin_spellings:
                        p.error("Conflicting incomplete Open Food Facts records for barcode " + barcode)
                    rejected_turkey_gtins.add(identity)
            if len(products)>=args.limit:break
    # Importing a newer TSV must be additive by default.  A later snapshot
    # may omit previously shipped products, including historical community
    # barcode anomalies; never delete or rewrite those records implicitly.
    target=Path(args.output)
    previous_raw=None
    if target.exists():
        try:
            previous_raw=target.read_text(encoding="utf-8")
            prefix="globalThis.KaloriPackagedFoods="
            assignment_start=previous_raw.find(prefix)
            if (assignment_start<0 or
                    HISTORIC_JS_PRELUDE.fullmatch(previous_raw[:assignment_start]) is None or
                    not previous_raw.strip().endswith(";")):
                raise ValueError("unrecognized existing catalog")
            previous=json.loads(previous_raw[assignment_start+len(prefix):].strip()[:-1],
                                object_pairs_hook=unambiguous_json_object,
                                parse_float=lossless_off_json_float)
            if not isinstance(previous,list):raise ValueError("catalog must be an array")
            seen=set()
            historical_gtin_spellings={}
            for entry in previous:
                if not valid_existing_product(entry) or entry["barcode"] in seen:
                    raise ValueError("invalid or duplicate historical barcode")
                seen.add(entry["barcode"])
                identity=canonical_gtin_key(entry["barcode"])
                prior_spelling=historical_gtin_spellings.get(identity)
                if (prior_spelling is not None and prior_spelling!=entry["barcode"] or
                        identity in source_gtin_spellings and
                        source_gtin_spellings[identity]!=entry["barcode"]):
                    raise ValueError("conflicting zero-padded historical GTIN aliases")
                historical_gtin_spellings[identity]=entry["barcode"]
                products[entry["barcode"]]=entry
        except (OSError,UnicodeError,ValueError,TypeError) as exc:
            p.error(f"Existing catalog invalid; refusing to overwrite: {exc}")
    ordered=sorted(products.values(),key=lambda f:(f["name"].casefold(),f["barcode"]))
    out="/* Open Food Facts, ODbL, https://world.openfoodfacts.org/; community-contributed nutrition values. */\n"
    out+="globalThis.KaloriPackagedFoods="+json.dumps(ordered,ensure_ascii=False,separators=(",",":"))+";\n"
    actual_bytes=len(out.encode("utf-8"))
    if actual_bytes>args.max_bytes:
        p.error(f"Generated JS is {actual_bytes} bytes, above size budget {args.max_bytes}; reduce --limit or split catalog")
    # Write a fully validated, bounded catalog atomically.  A concurrent
    # editor changing the old file after our read is a fail-closed condition;
    # there is no claim of a cross-process atomic compare-and-swap.
    target.parent.mkdir(parents=True,exist_ok=True)
    staged=tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=target.parent,
                                      suffix=".tmp",delete=False)
    try:
        with staged as handle:handle.write(out)
        if previous_raw is None:
            if target.exists():p.error("Catalog appeared during import; refusing to overwrite")
        elif not target.exists() or target.read_text(encoding="utf-8")!=previous_raw:
            p.error("Catalog changed during import; refusing to overwrite")
        os.replace(staged.name,target)
    finally:
        if os.path.exists(staged.name):os.unlink(staged.name)
    print(json.dumps({"rows_read":count,"rows_rejected":rejected,"products_exported":len(ordered),
                      "output":args.output},ensure_ascii=False))
if __name__=="__main__":run()
