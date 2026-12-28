"""Mutation check for the R-1/R-2 checks added in 6e34c87. Usage: python3 -I mutants2.py <repo-copy-root>"""
import pathlib, subprocess, sys
root = pathlib.Path(sys.argv[1]); target = root / 'scripts/sam/check_provenance.js'; orig = target.read_bytes()
M = [
 ('recheck qid off', b"|| point.source_url !== `https://www.wikidata.org/wiki/${v.qid}`) err(", b"&& false) err("),
 ('recheck evidence url off', b"if (!(Array.isArray(recheck.evidence) && recheck.evidence.some(", b"if (false && (Array.isArray(recheck.evidence) && recheck.evidence.some("),
 ('recheck repo coords off', b"if (v.repo_lat !== record.lat || v.repo_lon !== record.lon) err(", b"if (false) err("),
 ('recheck diff recompute off', b"if (Math.abs(distance - v.diff_m) > RECHECK_DIFF_TOLERANCE_M) err(", b"if (false) err("),
 ('recheck verdict off', b"if (v.verdict !== verdict) err(", b"if (false) err("),
 ('recheck criterion loosened 31->3100 m', b"const RECHECK_MATCH_M = 31;", b"const RECHECK_MATCH_M = 3100;"),
 ('locator text off', b"if (claim && !locatorPositions(", b"if (false && !locatorPositions("),
 ('locator text ignores y', b"pos.x === locator.x && pos.y === locator.y", b"pos.x === locator.x"),
]
k = 0
for name, old, new in M:
    if orig.count(old) != 1: print('SKIP', name, orig.count(old)); continue
    target.write_bytes(orig.replace(old, new))
    try:
        r = subprocess.run(['node', str(root / 'scripts/sam/check_provenance.test.js')], capture_output=True, text=True, cwd=root)
        print('KILLED  ' if r.returncode else 'SURVIVED', name); k += r.returncode != 0
    finally: target.write_bytes(orig)
print(f'killed {k}/{len(M)}')
