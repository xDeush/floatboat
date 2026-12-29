"""Reads .litematic, .schem and .nbt files with a reader that shares no code with js/schematic.js
and compares every block with the plan. Usage: python tests/read_samples.py <folder>"""
import gzip, json, struct, sys, pathlib

def nbt(raw):
    p = [0]
    def take(f):
        n = struct.calcsize(f); v = struct.unpack_from(f, raw, p[0]); p[0] += n; return v
    def text():
        n = take('>H')[0]; s = raw[p[0]:p[0] + n].decode('utf-8'); p[0] += n; return s
    def val(t):
        if t in (1, 2, 3, 4, 5, 6): return take({1: '>b', 2: '>h', 3: '>i', 4: '>q', 5: '>f', 6: '>d'}[t])[0]
        if t in (7, 11, 12):
            n = take('>i')[0]; return list(take(f">{n}{ {7: 'b', 11: 'i', 12: 'q'}[t] }"))
        if t == 8: return text()
        if t == 9:
            k = take('>b')[0]; n = take('>i')[0]; return [val(k) for _ in range(n)]
        d = {}
        while True:
            k = take('>b')[0]
            if k == 0: return d
            name = text(); d[name] = val(k)
    k = take('>b')[0]; name = text(); v = val(k)
    assert p[0] == len(raw), 'trailing bytes'
    return name, v

def state(t):
    q = t.get('Properties')
    return t['Name'] + ('[' + ','.join(f'{k}={q[k]}' for k in sorted(q)) + ']' if q else '')
def norm(s):
    if '[' not in s: return s
    a, b = s[:-1].split('['); return a + '[' + ','.join(sorted(b.split(','))) + ']'

def structure(d):
    pal = [state(t) for t in d['palette']]
    return {tuple(b['pos']): pal[b['state']] for b in d['blocks']}, d['size']
def sponge(d):
    w, h, l = d['Width'], d['Height'], d['Length']; pal = {v: norm(k) for k, v in d['Palette'].items()}; data = d['BlockData']; out = {}; i = n = 0
    while i < len(data):
        v = s = 0
        while True:
            c = data[i] & 255; i += 1; v |= (c & 127) << s; s += 7
            if not c & 128: break
        out[(n % w, n // (w * l), n // w % l)] = pal[v]; n += 1
    assert n == w * h * l; return out, [w, h, l]
def litematic(d):
    r, = d['Regions'].values(); s = r['Size']; w, h, l = s['x'], s['y'], s['z']; pal = [state(t) for t in r['BlockStatePalette']]
    bits = max(2, (len(pal) - 1).bit_length()); big = 0
    for i, q in enumerate(r['BlockStates']): big |= (q & (1 << 64) - 1) << 64 * i
    assert len(r['BlockStates']) == (w * h * l * bits + 63) // 64
    out = {}
    for n in range(w * h * l): out[(n % w, n // (w * l), n // w % l)] = pal[big >> n * bits & (1 << bits) - 1]
    m = d['Metadata']; assert m['TotalVolume'] == w * h * l and m['EnclosingSize'] == {'x': w, 'y': h, 'z': l}
    assert m['TotalBlocks'] == sum(v != 'minecraft:air' for v in out.values())
    return out, [w, h, l]

bad = 0; seen = 0
for j in sorted(pathlib.Path(sys.argv[1]).glob('*.json')):
    want = json.loads(j.read_text()); lo = want['lo']; plan = {tuple(a - b for a, b in zip(p, lo)): norm(s) for p, s in want['blocks']}
    for ext, read in (('litematic', litematic), ('schem', sponge), ('nbt', structure)):
        name, d = nbt(gzip.decompress(j.with_suffix('.' + ext).read_bytes())); got, size = read(d); seen += 1
        solid = lambda m: {k: v for k, v in m.items() if v not in ('minecraft:air', 'minecraft:structure_void')}
        ok = solid(got) == solid(plan) and list(size) == want['size'] and (ext != 'schem' or (name == 'Schematic' and d['Offset'] == lo))
        if not ok: bad += 1; print('BAD', j.stem, ext, set(solid(got).items()) ^ set(solid(plan).items()))
print(f'{seen - bad} of {seen} files match their plan'); sys.exit(bad > 0)
