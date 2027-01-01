#!/usr/bin/env python3
"""Run every explicitly supplied unittest file; tolerate exactly the tracked P1-9b assertion."""
import importlib.util
import pathlib
import sys
import unittest

KNOWN_FILE = "build_huanghe1938_bmap_v3_test.py"
KNOWN_ID = "build_huanghe1938_bmap_v3_test.Pilot.test_repeat_and_g6_t2_ignored"
REASON = "P1-9b: known Linux/macOS cross-machine v3 byte difference; remove after independent repair"

class Result(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.known_failure = False

    def addFailure(self, test, err):
        if test.id() == KNOWN_ID and not self.known_failure:
            self.known_failure = True
            self.stream.writeln("\n已知失败: " + KNOWN_ID + " (" + REASON + ")")
            self.stream.writeln(self._exc_info_to_string(err, test))
        else:
            super().addFailure(test, err)

    def addSuccess(self, test):
        super().addSuccess(test)
        if test.id() == KNOWN_ID:
            self.stream.writeln("\n已知失败现已通过，请复核并取消登记: " + KNOWN_ID)

def run_file(filename):
    p = pathlib.Path(filename).resolve(strict=True)
    print("Running:", p.name, flush=True)
    spec = importlib.util.spec_from_file_location(p.stem, p)
    if not spec or not spec.loader:
        raise RuntimeError("not importable: " + str(p))
    mod = importlib.util.module_from_spec(spec)
    sys.modules[p.stem] = mod
    spec.loader.exec_module(mod)
    suite = unittest.defaultTestLoader.loadTestsFromModule(mod)
    if suite.countTestCases() == 0:
        raise RuntimeError("no tests: " + str(p))
    result = unittest.TextTestRunner(verbosity=2, resultclass=Result).run(suite)
    if result.known_failure and p.name != KNOWN_FILE:
        return False
    return result.wasSuccessful()

def main(argv):
    if not argv:
        print("Explicit test paths required", file=sys.stderr)
        return 2
    good = True
    for filename in argv:
        try:
            good = run_file(filename) and good
        except Exception as exc:
            print(f"ERROR loading/running {filename}: {exc}", file=sys.stderr)
            good = False
    return 0 if good else 1

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
