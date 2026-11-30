#!/usr/bin/env python3
"""Run the Kalori pre-APK checks locally. Never invokes GitHub Actions or builds an APK."""
from pathlib import Path
import subprocess,sys,json,shutil,argparse

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description="Local pre-APK checks; never builds APK")
parser.add_argument("--release",action="store_true",help="Block if real packaged catalog is empty")
args=parser.parse_args()
required=["index.html","foods.html","meal-builder.html","profile.html","barcode.html","history.html","tracking.html","blood-pressure.html","period-tracker.html",
          "food-catalog.js","packaged-foods.js","usda-foods.js","usda-nutrients.json","food-nutrition-ui.js","food-quality.js","food-search.js","food-discovery.js","journal-data.js","full-backup.js","health-records.js","health-ui.js","kalori-ui.css","kalori-nav.js","apple-touch-icon.png","icon-192.png","icon-512.png","manifest.webmanifest","service-worker.js",
          "tools/import_openfoodfacts.py","tools/import_usda.py","tools/build_usda_bulk.py","tools/audit_packaged.py"]
failures=[]
if args.release:
    # A release validation is not green if its entire JS/JVM test family was
    # skipped just because the runner lacks the required executable.
    missing=[name for name in ("node","javac","java") if not shutil.which(name)]
    if missing:failures.append("Missing required release tool(s): "+", ".join(missing))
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
    for file in ["food-catalog.js","packaged-foods.js","usda-foods.js","food-nutrition-ui.js","food-quality.js","food-search.js","food-discovery.js","journal-data.js","full-backup.js","health-records.js","health-ui.js","kalori-nav.js","service-worker.js","tests/catalog.test.cjs","tests/usda-database.test.cjs","tests/food-nutrition-ui-flow.test.cjs","tests/food-quality.test.cjs","tests/food-search.test.cjs","tests/food-discovery.test.cjs","tests/food-ui-flow.test.cjs","tests/turkey-market-integrity.test.cjs","tests/mobile-ui-interactions.test.cjs","tests/backup-combined.test.cjs","tests/backup-v3.test.cjs","tests/backup-ui-flow.test.cjs","tests/service-worker.test.cjs","tests/journal-data.test.cjs","tests/health-records.test.cjs","tests/health-ui-contract.test.cjs","tests/health-ui-flow.test.cjs","tests/page-integration.test.cjs","tests/interaction-contract.test.cjs","tests/android-backup.test.cjs","tests/android-webview-security.test.cjs","tests/android-storage-migration.test.cjs","tests/android-migration-write-throw.test.cjs","tests/android-lifecycle.test.cjs","tests/android-prebuild.test.cjs","tests/android-recreation.test.cjs","tests/android-stub-tool.test.cjs","tests/backup-invalid-json.test.cjs","tests/journal-restart-storage.test.cjs","tests/home-interactions.test.cjs","tests/cross-screen-history.test.cjs","tests/journal-pagination.test.cjs","tests/meal-builder-cross-screen.test.cjs","tests/journal-locks.test.cjs","tests/navigation.test.cjs","tests/ui-simplicity.test.cjs","tests/turkish-search.test.cjs","tests/profile-and-barcode.test.cjs","tests/barcode-concurrent-search.test.cjs"]:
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
