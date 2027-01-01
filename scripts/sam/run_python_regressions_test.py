import pathlib
import subprocess
import sys
import tempfile
import unittest

RUNNER = pathlib.Path(__file__).with_name("run_python_regressions.py")
NAME = "build_huanghe1938_bmap_v3_test.py"
BASE = """import unittest
class Pilot(unittest.TestCase):
    def test_repeat_and_g6_t2_ignored(self):
        self.assertEqual(1, 2)
"""

class RunnerTest(unittest.TestCase):
    def run_fixture(self, source, name=NAME):
        with tempfile.TemporaryDirectory() as tmp:
            p = pathlib.Path(tmp) / name
            p.write_text(source)
            return subprocess.run([sys.executable, str(RUNNER), str(p)], capture_output=True, text=True)
    def test_only_known_failure(self):
        r = self.run_fixture(BASE)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("已知失败:", r.stderr)
    def test_other_failure(self):
        r = self.run_fixture(BASE + "    def test_other(self):\n        self.fail('must be red')\n")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("must be red", r.stderr)
    def test_syntax_error(self):
        self.assertNotEqual(self.run_fixture("invalid [").returncode, 0)
    def test_known_now_passes(self):
        r = self.run_fixture(BASE.replace("1, 2", "1, 1"))
        self.assertEqual(r.returncode, 0)
        self.assertIn("请复核并取消登记", r.stderr)
    def test_known_error_is_not_failure(self):
        self.assertNotEqual(self.run_fixture(BASE.replace("self.assertEqual(1, 2)", "raise RuntimeError('error')")).returncode, 0)
    def test_other_file_same_method(self):
        self.assertNotEqual(self.run_fixture(BASE, "unrelated_test.py").returncode, 0)

if __name__ == "__main__":
    unittest.main(verbosity=2)
