"""Compare two GeoJSON files: structure + non-float values exact, floats within tolerance. Usage: tolcmp.py A B"""
import json, sys

def walk(a, b, path, out):
    if type(a) is not type(b) and not (isinstance(a, (int, float)) and isinstance(b, (int, float))):
        out['struct'].append(path); return
    if isinstance(a, dict):
        if set(a) != set(b): out['struct'].append(path + ' keys'); return
        for k in a: walk(a[k], b[k], f'{path}/{k}', out)
    elif isinstance(a, list):
        if len(a) != len(b): out['struct'].append(path + ' len'); return
        for i, (x, y) in enumerate(zip(a, b)): walk(x, y, f'{path}/{i}', out)
    elif isinstance(a, float) or isinstance(b, float):
        out['floats'] += 1
        d = abs(a - b)
        if d > 0:
            out['diff'] += 1; out['max'] = max(out['max'], d)
    elif a != b:
        out['value'].append(path)

a, b = (json.load(open(p, encoding='utf-8')) for p in sys.argv[1:3])
out = {'struct': [], 'value': [], 'floats': 0, 'diff': 0, 'max': 0.0}
walk(a, b, '', out)
print(f"struct_diffs={len(out['struct'])} nonfloat_diffs={len(out['value'])} floats={out['floats']} differing_floats={out['diff']} max_abs_diff={out['max']:.3e}")
for p in (out['struct'] + out['value'])[:10]: print('  ', p)
