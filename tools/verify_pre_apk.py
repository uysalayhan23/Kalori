#!/usr/bin/env python3
"""Run the Kalori pre-APK checks locally. Never invokes GitHub Actions or builds an APK."""
from pathlib import Path
import subprocess,sys,json,shutil,argparse

ROOT=Path(__file__).resolve().parents[1]
def node_checks(root):
    """Discover all root JS syntax checks and all Node regression tests."""
    syntax = sorted(p.relative_to(root).as_posix() for p in root.glob("*.js") if p.is_file())
    tests = sorted(p.relative_to(root).as_posix() for p in (root / "tests").rglob("*.test.cjs") if p.is_file())
    if not syntax or not tests:
        raise RuntimeError("Missing Node syntax or regression test family")
    return syntax + tests

def recipe_distribution_blockers(root):
    """Published recipe facts remain local-only pending documented redistribution review.

    No environment flag grants permission. This is a conservative release gate,
    not a determination of copyright status of an individual nutrition fact.
    """
    try:
        result = subprocess.run(["node", "-e", "require('./food-catalog.js'); console.log(JSON.stringify(globalThis.KaloriFoodCatalog.foods));"],
                                cwd=root, capture_output=True, text=True, timeout=20, check=True)
        rows = json.loads(result.stdout)
        if not isinstance(rows, list) or not rows:
            raise ValueError("empty or invalid active catalog")
        blockers = []
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"]:
                raise ValueError("invalid active catalog record")
            if (row.get("verification") == "published_recipe" or row["id"].startswith("recipe-prnt-")
                    or "theipna.org" in str(row.get("sourceReference", "")).lower()
                    or "theipna.org" in str(row.get("proteinReference", "")).lower()):
                blockers.append(row["id"])
        return blockers
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        return ["Catalog inspection failed: " + str(exc)]

parser=argparse.ArgumentParser(description="Local pre-APK checks; never builds APK")
parser.add_argument("--release",action="store_true",help="Enforce release tools, source distribution and packaged catalog gates")
args=parser.parse_args()
required=["index.html","foods.html","meal-builder.html","profile.html","barcode.html","history.html","tracking.html","blood-pressure.html","period-tracker.html",
          "food-catalog.js","packaged-foods.js","usda-foods.js","usda-nutrients.json","food-nutrition-ui.js","food-quality.js","food-search.js","food-discovery.js","journal-data.js","full-backup.js","health-records.js","health-ui.js","kalori-ui.css","kalori-nav.js","apple-touch-icon.png","icon-192.png","icon-512.png","manifest.webmanifest","service-worker.js",
          "tools/import_openfoodfacts.py","tools/import_usda.py","tools/build_usda_bulk.py","tools/audit_packaged.py"]
failures=[]
if args.release:
    # A release validation is not green if its entire JS/JVM test family was
    # skipped just because the runner lacks the required executable.
    missing=[name for name in ("node","javac","java") if not shutil.which(name)]
    if missing:
        print("PRE-APK BLOCKED: Missing required release tool(s): "+", ".join(missing),file=sys.stderr)
        sys.exit(1)
    recipe_blockers = recipe_distribution_blockers(ROOT)
    if recipe_blockers:
        print("PRE-APK BLOCKED: Published recipe redistribution review required (or catalog inspection failed): " + json.dumps(recipe_blockers, ensure_ascii=False), file=sys.stderr)
        sys.exit(1)
android_files=[
 "android/settings.gradle.kts", "android/build.gradle.kts", "android/gradle.properties",
 "android/app/build.gradle.kts", "android/app/src/main/AndroidManifest.xml",
 "android/app/src/main/java/com/kalori/journal/MainActivity.java",
 "android/app/src/main/res/drawable/kalori_icon.png"
]
for name in android_files:
    if not (ROOT/name).is_file():failures.append("Missing Android source "+name)
try:
    gradle=(ROOT/"android/app/build.gradle.kts").read_text(encoding="utf-8")
    if "syncKaloriWebAssets" not in gradle or 'assets.srcDir(generatedKaloriWebAssets)' not in gradle or 'dependsOn(syncKaloriWebAssets)' not in gradle:
        failures.append("Android HTML assets not wired to Gradle")
except OSError:pass

for path in required:
    if not (ROOT/path).is_file():failures.append("Missing "+path)
try:
    manifest=json.loads((ROOT/"manifest.webmanifest").read_text(encoding="utf-8"))
    if manifest.get("start_url")!="./index.html":failures.append("Unexpected start_url")
except (ValueError,OSError) as exc:failures.append("Manifest invalid: "+str(exc))
pages=["index.html","foods.html","meal-builder.html","profile.html","barcode.html","history.html","tracking.html","blood-pressure.html","period-tracker.html"]
for name in pages:
    try:
        html=(ROOT/name).read_text(encoding="utf-8")
        if 'href="manifest.webmanifest"' not in html:failures.append(name+" missing PWA manifest")
        if "serviceWorker.register" not in html:failures.append(name+" missing SW registration")
    except OSError:pass
command=[sys.executable,"-m","unittest","discover","-s","tests","-p","test_*.py","-v"]
proc=subprocess.run(command,cwd=ROOT)
if proc.returncode:failures.append("Python unittest failed")
if shutil.which("node"):
    for file in node_checks(ROOT):
        if file.endswith(".test.cjs"):
            cmd=["node",file]
        else:
            cmd=["node","--check",file]
        result=subprocess.run(cmd,cwd=ROOT)
        if result.returncode:failures.append("Node check failed: "+file)
else:
    print("NOT RUN: Node.js JS syntax/catalog tests (Node.js unavailable)")
if shutil.which("javac"):
    result=subprocess.run([sys.executable,"tools/check_android_java_stubs.py"],cwd=ROOT)
    if result.returncode:failures.append("Android stub javac compilation failed")
else:
    print("NOT RUN: Android stub javac compilation (javac unavailable)")
if shutil.which("java") and shutil.which("javac"):
    result=subprocess.run([sys.executable,"tools/test_android_activity_behavior.py"],cwd=ROOT)
    if result.returncode:failures.append("Android Activity behavioral Java tests failed")
else:
    print("NOT RUN: Android Activity behavioral Java tests (toolchain unavailable)")
result=subprocess.run([sys.executable,"tools/audit_packaged.py","--input","packaged-foods.js"]+(["--min-products","1"] if args.release else []),cwd=ROOT)
if result.returncode:failures.append("Packaged-food data audit failed")
if failures:
    print("PRE-APK BLOCKED:",json.dumps(failures,ensure_ascii=False,indent=2))
    sys.exit(1)
print("AVAILABLE PRE-APK CHECKS PASSED; this does not certify data accuracy, browser QA or APK readiness.")
