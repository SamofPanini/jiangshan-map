"""Mutation check for e53bec1 (per-axis criterion, margin, identity level). Usage: python3 -I mutants3.py <repo-copy-root>"""
import pathlib, subprocess, sys
root = pathlib.Path(sys.argv[1]); target = root / 'scripts/sam/check_provenance.js'; orig = target.read_bytes()
M = [
 ('criterion loosened to 5"', b"const RECHECK_MATCH_ARCSEC = 0.5 + 0.01;", b"const RECHECK_MATCH_ARCSEC = 5;"),
 ('margin removed (0.5" exact)', b"const RECHECK_MATCH_ARCSEC = 0.5 + 0.01;", b"const RECHECK_MATCH_ARCSEC = 0.5;"),
 ('only latitude judged', b"dlat <= RECHECK_MATCH_ARCSEC && dlon <= RECHECK_MATCH_ARCSEC", b"dlat <= RECHECK_MATCH_ARCSEC"),
 ('stored dlat not recomputed', b"if (!Number.isFinite(v.dlat_arcsec) || Math.abs(dlat - v.dlat_arcsec) > RECHECK_ARCSEC_TOLERANCE) err(", b"if (false) err("),
 ('stored dlon not recomputed', b"if (!Number.isFinite(v.dlon_arcsec) || Math.abs(dlon - v.dlon_arcsec) > RECHECK_ARCSEC_TOLERANCE) err(", b"if (false) err("),
 ('identity level not derived from P31', b"if (v.level !== expected) err(", b"if (false) err("),
 ('identity containing class ignored', b"const CONTAINING_CLASSES = ['Q748149'];", b"const CONTAINING_CLASSES = [];"),
 ('identity unresolved/status pairing off', b"if ((v.level === 'unresolved') !== (identity.status === 'not_investigated')) err(", b"if (false) err("),
 ('identity null error needs reason off', b"if (v.spatial_error_m === null) { if (!nonEmpty(v.spatial_error_reason)) err(", b"if (v.spatial_error_m === null) { if (false) err("),
 ('identity evidence url off', b"if (!(Array.isArray(identity.evidence) && identity.evidence.some((item) => isObject(item) && item.url === point.source_url))) err(", b"if (false) err("),
 ('identity check skipped', b"    checkIdentity(point, q);\n", b"\n"),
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
