import base64, io, json, math, os, subprocess, sys, zipfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) != 2:
    sys.exit("python tools/textures.py <path to the 26.2 client jar>")
jar = zipfile.ZipFile(sys.argv[1])
BASE = "assets/minecraft/"
short = lambda s: s.split(":")[-1]
load = lambda p: json.loads(jar.read(BASE + p))

DIRS = ["east", "west", "up", "down", "south", "north"]
NORMAL = {"east": (1, 0, 0), "west": (-1, 0, 0), "up": (0, 1, 0), "down": (0, -1, 0), "south": (0, 0, 1), "north": (0, 0, -1)}
X, Y, Z = 0, 1, 2
CORNER = {
    "down": [(0, 0, 1), (0, 0, 0), (1, 0, 0), (1, 0, 1)], "up": [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)],
    "north": [(1, 1, 0), (1, 0, 0), (0, 0, 0), (0, 1, 0)], "south": [(0, 1, 1), (0, 0, 1), (1, 0, 1), (1, 1, 1)],
    "west": [(0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)], "east": [(1, 1, 1), (1, 0, 1), (1, 0, 0), (1, 1, 0)],
}
AXES = {"east": (Z, Y), "west": (Z, Y), "up": (X, Z), "down": (X, Z), "south": (X, Y), "north": (X, Y)}


def natural(d, a, b):
    return {
        "down": [a[0], 16 - b[2], b[0], 16 - a[2]], "up": [a[0], a[2], b[0], b[2]],
        "north": [16 - b[0], 16 - b[1], 16 - a[0], 16 - a[1]], "south": [a[0], 16 - b[1], b[0], 16 - a[1]],
        "west": [a[2], 16 - b[1], b[2], 16 - a[1]], "east": [16 - b[2], 16 - b[1], 16 - a[2], 16 - a[1]],
    }[d]


def at(d, p):
    return {"down": (p[0], 16 - p[2]), "up": (p[0], p[2]), "north": (16 - p[0], 16 - p[1]), "south": (p[0], 16 - p[1]), "west": (p[2], 16 - p[1]), "east": (16 - p[2], 16 - p[1])}[d]


def turn(axis, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return np.array({X: [[1, 0, 0], [0, c, -s], [0, s, c]], Y: [[c, 0, s], [0, 1, 0], [-s, 0, c]], Z: [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])


def quat(m):
    w = math.sqrt(max(0, 1 + m[0][0] + m[1][1] + m[2][2])) / 2
    if w > 1e-3:
        return [(m[2][1] - m[1][2]) / 4 / w, (m[0][2] - m[2][0]) / 4 / w, (m[1][0] - m[0][1]) / 4 / w, w]
    x = math.sqrt(max(0, 1 + m[0][0] - m[1][1] - m[2][2])) / 2
    if x > 1e-3:
        return [x, (m[0][1] + m[1][0]) / 4 / x, (m[0][2] + m[2][0]) / 4 / x, (m[2][1] - m[1][2]) / 4 / x]
    y = math.sqrt(max(0, 1 - m[0][0] + m[1][1] - m[2][2])) / 2
    if y > 1e-3:
        return [(m[0][1] + m[1][0]) / 4 / y, y, (m[1][2] + m[2][1]) / 4 / y, (m[0][2] - m[2][0]) / 4 / y]
    return [0, 0, 1, 0]


square = lambda m: all(abs(abs(v) - round(abs(v))) < 1e-6 for v in np.array(m).flat)
images, order = {}, []


def image(name):
    if name not in images:
        im = Image.open(io.BytesIO(jar.read(BASE + "textures/" + name + ".png"))).convert("RGBA")
        if name.split("/")[0] != "entity" and im.height > im.width:
            im = im.crop((0, 0, im.width, im.width))
        images[name] = im
        order.append(name)
    return images[name]


def model(name):
    d = load("models/" + short(name) + ".json")
    if "parent" in d:
        up = model(d["parent"])
        return {"textures": {**up["textures"], **d.get("textures", {})}, "elements": d.get("elements", up["elements"])}
    return {"textures": d.get("textures", {}), "elements": d.get("elements", [])}


def texture(table, ref):
    while isinstance(ref, dict) or ref.startswith("#"):
        ref = ref["sprite"] if isinstance(ref, dict) else table[ref[1:]]
    return short(ref)


def prim(corners_uv, lo, hi, rot, tex):
    faces = [0] * 6
    for d, pts in corners_uv.items():
        a, b = AXES[d]
        uv = {(round(p[a]), round(p[b])): np.array(q, float) for p, q in pts}
        o, u, v = uv[(0, 0)], uv[(1, 0)] - uv[(0, 0)], uv[(0, 1)] - uv[(0, 0)]
        faces[DIRS.index(d)] = [tex[d], *o, *u, *v]
    return {"lo": [float(v) for v in lo], "hi": [float(v) for v in hi], "faces": faces, "rot": rot}


def element(e, table, x, y, lock):
    a, b = np.array(e["from"], float), np.array(e["to"], float)
    block = turn(Y, -y) @ turn(X, -x)
    mid = np.array([8.0, 8, 8])
    r = e.get("rotation")
    own, org = np.eye(3), mid
    if r:
        org = np.array(r["origin"], float)
        if "axis" in r:
            k = "xyz".index(r["axis"])
            own = turn(k, r["angle"])
            if r.get("rescale"):
                s = np.full(3, 1 / math.cos(math.radians(abs(r["angle"]))))
                s[k] = 1
                a, b = (a - org) * s + org, (b - org) * s + org
        else:
            own = turn(Z, r.get("z", 0)) @ turn(Y, r.get("y", 0)) @ turn(X, r.get("x", 0))
    full = block @ own
    flat = square(full)
    place = lambda p: full @ (p - org) + block @ (org - mid) + mid
    if flat:
        ends = [place(a), place(b)]
        lo, hi = np.minimum(*ends), np.maximum(*ends)
    else:
        shift = block @ (org - mid) + mid
        lo, hi = a - org + shift, b - org + shift
    out, tex = {}, {}
    for d, f in e["faces"].items():
        uv = f.get("uv") or natural(d, np.array(e["from"], float), np.array(e["to"], float))
        n = int(f.get("rotation", 0)) // 90
        goal = DIRS[[tuple(np.round(full @ np.array(NORMAL[d])).astype(int)) == NORMAL[q] for q in DIRS].index(True)] if flat else d
        pts = []
        for i, c in enumerate(CORNER[d]):
            k = (i + n) % 4
            q = (uv[0] if k in (0, 1) else uv[2], uv[1] if k in (0, 3) else uv[3])
            spot = np.array(c, float)
            if flat:
                w = place(np.where(spot > 0, b, a))
                if lock:
                    q = at(goal, w)
                spot = np.where(np.abs(w - hi) < 1e-6, 1, 0)
                for m in range(3):
                    if abs(hi[m] - lo[m]) < 1e-6:
                        spot[m] = 0
            pts.append((spot, q))
        out[goal] = pts
        tex[goal] = "=" + texture(table, f["texture"])
        image(tex[goal][1:])
    rot = None if flat else [*quat(full), *(org - a)]
    return prim(out, lo, hi, rot, tex), any("tintindex" in f for f in e["faces"].values())


def when(rule, props):
    if "OR" in rule:
        return any(when(q, props) for q in rule["OR"])
    if "AND" in rule:
        return all(when(q, props) for q in rule["AND"])
    return all(props.get(k, "") in str(v).lower().split("|") for k, v in rule.items())


def state(name):
    ident, _, text = name.partition("|")
    props = dict(p.split("=") for p in text.split(",") if p)
    d = load("blockstates/" + ident + ".json")
    if "variants" in d:
        use = [v for k, v in d["variants"].items() if all(props.get(p.split("=")[0]) == p.split("=")[1] for p in k.split(",") if p)][:1]
    else:
        use = [q["apply"] for q in d["multipart"] if "when" not in q or when(q["when"], props)]
    assert use, name
    out = []
    for v in use:
        v = v[0] if isinstance(v, list) else v
        m = model(v["model"])
        if ident == "powder_snow":
            m["elements"] = [{"from": [0, 0, 0], "to": [16, 16, 16], "faces": {d: {"texture": "#" + next(iter(m["textures"]))} for d in DIRS}}]
        for e in m["elements"]:
            out.append(element(e, m["textures"], v.get("x", 0), v.get("y", 0), v.get("uvlock", False)))
    if ident == "redstone_wire":
        for i, (p, _) in enumerate(out):
            for k in ("lo", "hi"):
                p[k][1] += 0.016 * i
    return out


def cube(tex, off, a, size, move, spin, world, up):
    a = np.array(a, float)
    b = a + np.array(size, float)
    w, h, d = size
    u, v = off
    full = world @ spin
    base = world @ (np.array(move, float)) + np.array([0, up, 0.0])
    flat = square(full)
    if flat:
        ends = [full @ a + base, full @ b + base]
        lo, hi = np.minimum(*ends), np.maximum(*ends)
    else:
        lo, hi = a + base, b + base
    U = [u, u + d, u + d + w, u + d + w + w, u + d + w + d, u + d + w + d + w]
    V = [v, v + d, v + d + h]
    t0, t1, t2, t3, l0, l1, l2, l3 = (0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0), (0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)
    poly = {
        "down": ([l1, l0, t0, t1], U[1], V[0], U[2], V[1]), "up": ([t2, t3, l3, l2], U[2], V[1], U[3], V[0]),
        "west": ([t0, l0, l3, t3], U[0], V[1], U[1], V[2]), "north": ([t1, t0, t3, t2], U[1], V[1], U[2], V[2]),
        "east": ([l1, t1, t2, l2], U[2], V[1], U[4], V[2]), "south": ([l0, l1, l2, l3], U[4], V[1], U[5], V[2]),
    }
    image(tex)
    out, names = {}, {}
    for n, (pts, u0, v0, u1, v1) in poly.items():
        goal = DIRS[[tuple(np.round(full @ np.array(NORMAL[n])).astype(int)) == NORMAL[q] for q in DIRS].index(True)] if flat else n
        row = []
        for p, q in zip(pts, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]):
            spot = np.array(p, float)
            if flat:
                spot = np.where(np.abs(full @ np.where(spot > 0, b, a) + base - hi) < 1e-6, 1, 0)
            row.append((spot, q))
        out[goal] = row
        names[goal] = "=" + tex
    return prim(out, lo, hi, None if flat else [*quat(full), *(-a)], names), False


rot = lambda x=0, y=0, z=0: turn(Z, math.degrees(z)) @ turn(Y, math.degrees(y)) @ turn(X, math.degrees(x))


def boat(yaw):
    world = turn(Y, 180 - yaw) @ np.diag([-1.0, -1, 1]) @ turn(Y, 90)
    tex, half, out = "entity/boat/oak", math.pi / 2, []
    lerp = lambda t, a, b: a + (b - a) * t
    px, py = lerp(0.5, -math.pi / 3, -math.pi / 12), lerp((math.sin(1) + 1) / 2, -math.pi / 4, math.pi / 4)
    parts = [
        ((0, 0), (-14, -9, -3), (28, 16, 3), (0, 3, 1), rot(x=half)), ((0, 19), (-13, -7, -1), (18, 6, 2), (-15, 4, 4), rot(y=3 * half)),
        ((0, 27), (-8, -7, -1), (16, 6, 2), (15, 4, 0), rot(y=half)), ((0, 35), (-14, -7, -1), (28, 6, 2), (0, 4, -9), rot(y=math.pi)), ((0, 43), (-14, -7, -1), (28, 6, 2), (0, 4, 9), rot()),
        ((62, 0), (-1, 0, -5), (2, 2, 18), (3, -5, 9), rot(px, py, math.pi / 16)), ((62, 0), (-1.001, -3, 8), (1, 6, 7), (3, -5, 9), rot(px, py, math.pi / 16)),
        ((62, 20), (-1, 0, -5), (2, 2, 18), (3, -5, -9), rot(px, math.pi - py, math.pi / 16)), ((62, 20), (0.001, -3, 8), (1, 6, 7), (3, -5, -9), rot(px, math.pi - py, math.pi / 16)),
    ]
    return [cube(tex, o, a, s, m, r, world, 6) for o, a, s, m, r in parts]


def cart(yaw):
    world = turn(Y, 180 - yaw) @ np.diag([-1.0, -1, 1])
    tex, half = "entity/minecart/minecart", math.pi / 2
    side = ((0, 0), (-8, -9, -1), (16, 8, 2))
    parts = [((0, 10), (-10, -8, -1), (20, 16, 2), (0, 4, 0), rot(x=half)), (*side, (-9, 4, 0), rot(y=3 * half)), (*side, (9, 4, 0), rot(y=half)), (*side, (0, 4, -7), rot(y=math.pi)), (*side, (0, 4, 7), rot())]
    return [cube(tex, o, a, s, m, r, world, 6) for o, a, s, m, r in parts]


ICONS = {
    "light_gray_concrete": "block/light_gray_concrete", "packed_ice": "block/packed_ice", "blue_ice": "block/blue_ice", "slime_block": "block/slime_block", "honey_block": "block/honey_block_top", "sticky_piston": "block/piston_top_sticky", "piston_head": "block/piston_top_sticky",
    "stone_button": "block/stone", "oak_button": "block/oak_planks", "rail": "block/rail", "dried_ghast": "block/dried_ghast_hydration_0_north", "oak_trapdoor": "block/oak_trapdoor", "glass_pane": "block/glass", "iron_chain": "item/iron_chain", "oak_fence": "block/oak_planks", "cobblestone_wall": "block/cobblestone",
    "redstone_block": "block/redstone_block", "repeater": "item/repeater", "observer": "block/observer_front", "lever": "block/lever", "redstone_wire": "item/redstone", "redstone_wall_torch": "block/redstone_torch", "smooth_quartz_stairs": "block/quartz_block_bottom", "mud": "block/mud", "furnace": "block/furnace_front",
    "cobweb": "block/cobweb", "powder_snow": "block/powder_snow", "cyan_concrete": "block/cyan_concrete",
}

names = subprocess.run(["node", os.path.join(HERE, "states.js")], capture_output=True, text=True, check=True).stdout.split("\n")
states = {n: state(n) for n in names if n}
for d, yaw in (("south", 0), ("west", 90), ("north", 180), ("east", 270)):
    states["=boat|" + d] = boat(yaw)
states["=cart|x"], states["=cart|z"] = cart(0), cart(90)
for t in ICONS.values():
    image(t)

PAD, WIDE = 8, 256
spots, x, y, tall = {}, 0, 0, 0
for n in sorted(order, key=lambda n: (-images[n].height, -images[n].width, n)):
    w, h = images[n].width + 2 * PAD, images[n].height + 2 * PAD
    if x + w > WIDE:
        x, y, tall = 0, y + tall, 0
    spots[n] = (x + PAD, y + PAD)
    x, tall = x + w, max(tall, h)
sheet = np.zeros((y + tall, WIDE, 4), np.uint8)
clear = {}
for n, (px, py) in spots.items():
    im = np.array(images[n])
    alpha = im[..., 3]
    clear[n] = bool(((alpha > 8) & (alpha < 247)).any()) and n.split("/")[0] == "block"
    rgb, known = im[..., :3].astype(float), alpha > 0
    while not known.all() and known.any():
        total, count = np.zeros_like(rgb), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
            count += k
        fresh = ~known & (count > 0)
        rgb[fresh] = total[fresh] / count[fresh][:, None]
        known = known | fresh
    im[..., :3] = rgb.round()
    sheet[py - PAD:py + im.shape[0] + PAD, px - PAD:px + im.shape[1] + PAD] = np.pad(im, ((PAD, PAD), (PAD, PAD), (0, 0)), "edge")
buf = io.BytesIO()
Image.fromarray(sheet).save(buf, "PNG", optimize=True)

def tone(n):
    im = np.array(images[n]).reshape(-1, 4)
    return "#%02x%02x%02x" % tuple(im[im[:, 3] > 127][:, :3].mean(0).round().astype(int))


num = lambda v: int(round(v)) if abs(v - round(v)) < 1e-6 else round(float(v), 4)
faces, seen, table = [], {}, {}
for n, list_ in states.items():
    row = []
    for p, tint in list_:
        ids, soft = [], False
        for f in p["faces"]:
            if not f:
                ids.append(0)
                continue
            t, *uv = f
            sx, sy = spots[t[1:]]
            uv = tuple(num(v) for v in (uv[0] + sx, uv[1] + sy, *uv[2:]))
            soft = soft or clear[t[1:]]
            if uv not in seen:
                faces.append(uv)
                seen[uv] = len(faces)
            ids.append(seen[uv])
        row.append([[num(v) for v in (*p["lo"], *p["hi"])], ids, (1 if soft else 0) + (2 if tint else 0), *([[num(v) for v in p["rot"]]] if p["rot"] else [])])
    table[n] = row
dump = lambda v: json.dumps(v, separators=(",", ":"))
with open(os.path.join(HERE, "..", "js", "models.js"), "w", newline="\n") as f:
    f.write('(function (root) {\n  "use strict";\n  root.Models = {\n    size: ' + dump([WIDE, y + tall]) + ",\n    icons: " + dump({k: list(spots[v]) for k, v in ICONS.items()}) + ",\n    tones: " + dump({k: tone(v) for k, v in ICONS.items()}) + ",\n    faces: " + dump(faces) + ",\n    states: {\n      " + ",\n      ".join(dump(k) + ": " + dump(v) for k, v in table.items()) + "\n    },\n    sheet: \"data:image/png;base64," + base64.b64encode(buf.getvalue()).decode() + '"\n  };\n  if (typeof module === "object" && module.exports) module.exports = root.Models;\n})(typeof self !== "undefined" ? self : this);\n')
print(len(states), "states,", len(faces), "faces,", len(order), "textures, sheet", (WIDE, y + tall), len(buf.getvalue()), "bytes, clear:", [n for n in clear if clear[n]])
if os.environ.get("SHEET"):
    Image.fromarray(sheet).save(os.environ["SHEET"])
