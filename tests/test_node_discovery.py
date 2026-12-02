import ast
import unittest
import tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]

class NodeDiscoveryTests(unittest.TestCase):
    def setUp(self):
        tree = ast.parse((ROOT / 'tools/verify_pre_apk.py').read_text())
        funcs = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'node_checks']
        self.assertEqual(len(funcs), 1, 'runner needs deterministic discovery')
        ns = {'Path': Path}
        exec(compile(ast.Module(body=funcs, type_ignores=[]), '<node_checks>', 'exec'), ns)
        self.discover = ns['node_checks']
        self.tree = tree

    def test_all_node_tests_are_discovered_and_syntax_checks_preserved(self):
        checks = self.discover(ROOT)
        expected = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT/'tests').rglob('*.test.cjs'))
        self.assertEqual([p for p in checks if p.endswith('.test.cjs')], expected)
        self.assertIn('tests/food-quarantine.test.cjs', checks)
        self.assertIn('tests/profile-favorite-backup.test.cjs', checks)
        self.assertEqual(sorted(p for p in checks if not p.endswith('.test.cjs')), sorted(p.name for p in ROOT.glob('*.js')))
        self.assertEqual(len(checks), len(set(checks)))

    def test_runner_uses_discovery(self):
        loops = [n for n in ast.walk(self.tree) if isinstance(n, ast.For)
                 and ast.unparse(n.iter) == 'node_checks(ROOT)']
        self.assertEqual(len(loops), 1)
        self.assertIn("subprocess.run(cmd, cwd=ROOT)", ast.unparse(loops[0]))
        self.assertIn("['node', '--check', file]", ast.unparse(loops[0]))
        self.assertIn("['node', file]", ast.unparse(loops[0]))

    def test_future_nested_tests_and_empty_family_fail_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root/'tests'/'nested').mkdir(parents=True)
            (root/'z.js').write_text('')
            (root/'a.js').write_text('')
            with self.assertRaisesRegex(RuntimeError, 'Missing Node'):
                self.discover(root)
            (root/'tests'/'nested'/'b.test.cjs').write_text('')
            (root/'tests'/'a.test.cjs').write_text('')
            (root/'tests'/'helper.cjs').write_text('')
            self.assertEqual(self.discover(root), ['a.js','z.js','tests/a.test.cjs','tests/nested/b.test.cjs'])
            (root/'a.js').unlink(); (root/'z.js').unlink()
            with self.assertRaisesRegex(RuntimeError, 'Missing Node'):
                self.discover(root)
