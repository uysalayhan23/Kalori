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


if __name__ == "__main__":
    unittest.main()
