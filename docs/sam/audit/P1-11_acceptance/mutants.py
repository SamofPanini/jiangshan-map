"""Mutation adequacy of check_provenance.test.js. Usage: python3 -I mutants.py <repo-copy-root>"""
import pathlib, subprocess, sys
root = pathlib.Path(sys.argv[1])
target = root / 'scripts/sam/check_provenance.js'
orig = target.read_bytes()
MUTANTS = [
    ('dataset sha check off', b"if (ds.sha256 !== context.dataSha)", b"if (false)"),
    ('present sha check off', b"if (sha256(buffer) !== value.sha256) {", b"if (false) {"),
    ('file-missing off', b"if (buffer === null) { err('E_FILE_MISSING', `${pointer}/path`", b"if (false) { err('E_FILE_MISSING', `${pointer}/path`"),
    ('evidence anchor off', b"else if (!(nonEmpty(item.anchor) && buffer.toString('utf8').includes(item.anchor)))", b"else if (false)"),
    ('reason-missing (fact) off', b"} else if (!nonEmpty(value.reason)) err('E_REASON_MISSING', `${pointer}/reason`, `status ${value.status} needs a non-empty reason`);", b"}"),
    ('conflict candidates off', b"if (!Array.isArray(value.candidates) || value.candidates.length < 2)", b"if (false)"),
    ('conflict value check off', b"if (value.value !== null) err('E_CONFLICT'", b"if (false) err('E_CONFLICT'"),
    ('ring-empty off', b"if (!linked && !gapRings.has(ring)) err", b"if (false) err"),
    ('logged sha (pages) off', b"if (isObject(page.image) && log !== null && !logHas(", b"if (false && !logHas("),
    ('gcp coord compare off', b"if (gp && (gp.lat !== record.lat || gp.lon !== record.lon))", b"if (false)"),
    ('non-wikidata off', b"if (nonWikidata.length) err(", b"if (false) err("),
    ('require-complete off', b"if (context.requireComplete) for", b"if (false) for"),
    ('feature missing off', b"if (!seen.has(id)) err('E_FEATURE_MISSING'", b"if (false) err('E_FEATURE_MISSING'"),
    ('claim missing off', b"if (feature) claimIds.forEach((id) => { if (!entry.claim_ids.includes(id))", b"if (false) claimIds.forEach((id) => { if (!entry.claim_ids.includes(id))"),
    ('unknown key off', b"if (!required.includes(key) && !optional.includes(key)) err('E_KEY_UNKNOWN'", b"if (false) err('E_KEY_UNKNOWN'"),
    ('licence layer missing off', b"if (!licenceLayers.has(layer)) err(", b"if (false) err("),
    ('locator page ref off', b"if (!pageIds.includes(locator.page_id)) err(", b"if (false) err("),
    ('arbitration anchor off', b"if (doc !== null && !(nonEmpty(arbitration.anchor)", b"if (false && !(nonEmpty(arbitration.anchor)"),
    ('not_in_repo location off', b"if (value.status === 'not_in_repo' && !nonEmpty(value.location)) err('E_LOCATION_MISSING', `${pointer}/location`, 'not_in_repo needs a location');\n      if (value.path", b"if (false) err('E_LOCATION_MISSING', `${pointer}/location`, 'not_in_repo needs a location');\n      if (value.path"),
    ('path traversal off', b"const safeRelative = (value) => typeof value === 'string'", b"const safeRelative = (value) => true || typeof value === 'string'"),
]
killed = 0
for name, old, new in MUTANTS:
    n = orig.count(old)
    if n != 1:
        print(f'SKIP  {name}: pattern count {n}'); continue
    target.write_bytes(orig.replace(old, new))
    try:
        r = subprocess.run(['node', str(root / 'scripts/sam/check_provenance.test.js')], capture_output=True, text=True, cwd=root)
        status = 'KILLED' if r.returncode != 0 else 'SURVIVED'
        killed += r.returncode != 0
        print(f'{status:8} {name}')
    finally:
        target.write_bytes(orig)
print(f'killed {killed}/{len(MUTANTS)}')
