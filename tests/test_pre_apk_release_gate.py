"""The release gate must not silently skip Java/Node tests when runtimes vanish."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ReleaseToolGateTests(unittest.TestCase):
    def test_missing_node_and_java_block_release(self):
        # The child intentionally runs unittest discovery again; omit only
        # this nested subprocess test, never the actual release checks.
        if os.environ.get("KALORI_GATE_NEGATIVE_CHILD") == "1":
            self.skipTest("nested release gate probe")
        with tempfile.TemporaryDirectory(prefix="kalori-no-toolchain-") as empty_path:
            env = dict(os.environ, PATH=empty_path, KALORI_GATE_NEGATIVE_CHILD="1")
            result = subprocess.run(
                [sys.executable, str(ROOT / "tools/verify_pre_apk.py"), "--release"],
                cwd=ROOT, env=env, capture_output=True, text=True, timeout=60,
            )
        self.assertNotEqual(result.returncode, 0,
            "--release must fail when Node.js and Java cannot run; stdout:\n"+result.stdout[-1000:])
        self.assertIn("Missing required release tool", result.stdout+result.stderr)
        self.assertNotIn("test_import_integration", result.stdout+result.stderr,
            "missing runtime must fail before the full recursive test run")

class RecipeDistributionGateTests(unittest.TestCase):
    def setUp(self):
        import ast, json, shutil
        if not shutil.which('node'):
            self.skipTest('Node required for real catalog probe')
        tree = ast.parse((ROOT / 'tools/verify_pre_apk.py').read_text())
        funcs = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'recipe_distribution_blockers']
        self.assertEqual(len(funcs), 1, 'release needs a fail-closed recipe distribution gate')
        ns = {'Path': Path, 'subprocess': subprocess, 'json': json}
        exec(compile(ast.Module(body=funcs, type_ignores=[]), '<distribution gate>', 'exec'), ns)
        self.check = ns['recipe_distribution_blockers']

    def test_release_catalog_contains_no_recipe_blockers(self):
        self.assertEqual(self.check(ROOT), [])

    def test_incomplete_or_unreadable_catalog_fails_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            self.assertTrue(self.check(root))
            (root/'food-catalog.js').write_text('globalThis.KaloriFoodCatalog={foods:[]};')
            self.assertTrue(self.check(root))
            (root/'food-catalog.js').write_text('globalThis.KaloriFoodCatalog={foods:[null]};')
            self.assertTrue(self.check(root))

    def test_recipe_markers_cannot_be_ignored(self):
        import json
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            base = {'id':'label-test','verification':'manufacturer_declared','sourceReference':'https://example.com'}
            for row in [dict(base, id='recipe-prnt-test'), dict(base, verification='published_recipe'), dict(base, sourceReference='https://theipna.org/guide.pdf')]:
                (root/'food-catalog.js').write_text('globalThis.KaloriFoodCatalog='+json.dumps({'foods':[row]})+';')
                self.assertTrue(self.check(root), row)
            (root/'food-catalog.js').write_text('globalThis.KaloriFoodCatalog='+json.dumps({'foods':[base]})+';')
            self.assertEqual(self.check(root), [])

    def test_release_command_blocks_before_regression(self):
        import shutil
        if not all(shutil.which(t) for t in ('node','java','javac')):
            self.skipTest('release toolchain required for integration probe')
        # Isolate a deliberately forbidden catalogue. Do not recursively run the
        # full release suite against the now-clean production catalogue.
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root/'tools').mkdir()
            shutil.copy2(ROOT/'tools/verify_pre_apk.py', root/'tools/verify_pre_apk.py')
            (root/'food-catalog.js').write_text('globalThis.KaloriFoodCatalog={foods:[{id:"recipe-prnt-test",verification:"published_recipe"}]};')
            result = subprocess.run([sys.executable, str(root/'tools/verify_pre_apk.py'), '--release'],
                                    cwd=root, capture_output=True, text=True, timeout=30)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Published recipe redistribution review required', result.stderr)
        self.assertIn('recipe-prnt-test', result.stderr)
        self.assertNotIn('test_import_integration', result.stdout+result.stderr)

if __name__ == "__main__":
    unittest.main()
