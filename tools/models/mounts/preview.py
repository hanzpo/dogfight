"""Hang a full load on each aircraft and render it, to check fit and spacing by eye.

blender -b --factory-startup -P tools/models/mounts/preview.py -- <out dir> [aircraft ...]
"""
import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import render
import stations
from common import AIRCRAFT, OUT, ROOT, args, blender_from_body, clear, import_glb

LUG = 0.02

LOADS = {
    "f16c": {
        "air": {"l1": "aim120c", "l2": "aim9m", "l3": "aim120c", "l4": "tank370", "c5": "tank300"},
        "strike": {"l1": "aim9m", "l2": "aim9m", "l3": ("mk82", 3), "l4": "mk84", "c5": ("mk82", 3)},
        "photo": {"l1": "aim9m", "l3": ("mk82", 2), "l4": "pylon"},
    },
    "fa18c": {
        "air": {"l1": "aim9m", "l2": "aim120c", "l3": "tank330", "l4": "aim7m", "c5": "tank330"},
        "strike": {"l1": "aim9m", "l2": ("mk82", 2), "l3": "mk84", "l4": "aim120c", "c5": "mk84"},
        "photo": {"l1": "aim9m", "l2": "aim120c", "l3": "aim120c", "l4": "aim7m"},
    },
    "f15c": {
        "air": {"l2a": "aim9m", "l2b": "aim9m", "l2": "tank610", "l3": "aim7m", "l4": "aim7m", "c5": "tank610"},
        "amraam": {"l2": "pylon", "l2a": "aim120c", "l2b": "aim120c", "l3": "aim120c", "l4": "aim120c"},
        "photo": {"l2": "pylon", "l2a": "aim9m", "l2b": "aim9m", "l3": "aim7m", "l4": "aim7m"},
    },
    "mig29a": {
        "air": {"l1": "r60m", "l2": "r73", "l3": "r27r", "c7": "ptb1150"},
        "strike": {"l1": "r73", "l2": "b8m1", "l3": "fab500"},
    },
    "su27s": {
        "air": {"l1": "r73", "l2": "r73", "l3": "r27er", "l4": "r27r", "c5": "r27er", "c6": "r27er"},
        "strike": {"l1": "r73", "l2": "r73", "l3": ("fab250", 4), "l4": "r27r", "c5": ("fab250", 4), "c6": "fab500"},
    },
    "m2000c": {
        "air": {"l1": "magic2", "l2": "super530d", "c5": "rpl522"},
        "strike": {"l1": "magic2", "l2": "rpl522", "l3": "mk82", "l4": "mk82", "c5": "mk82"},
    },
    "f5e": {
        "air": {"l1": "aim9p", "l2": "mk82", "l3": "tank275", "c4": "tank275"},
        "strike": {"l1": "aim9p", "l2": "lau68", "l3": "mk84", "c4": "mk82se"},
    },
    "jas39c": {
        "air": {"l1": "irist", "l2": "aim120c", "l3": "aim120c", "c4": "tank1100"},
        "strike": {"l1": "aim9m", "l2": "lau68", "l3": "mk84", "c4": "mk82"},
    },
    "j10a": {
        "air": {"l1": "pl8", "l2": "pl12", "l3": "tank1600", "c6": "tank800"},
        "missiles": {"l1": "pl8", "l2": "pl11", "l3": "pl12", "l4": "b250_3", "l5": "b250_3"},
        "strike": {"l1": "pl8", "l2": "b250_3", "l3": "b250_3", "l4": "b250_3", "l5": "b250_3", "c6": "b250_3"},
    },
}

COLOURS = {
    "aircraft": (0.8, 0.81, 0.83, 1),
    "pylon": (0.32, 0.45, 0.72, 1),
    "launcher": (0.22, 0.22, 0.24, 1),
    "rack": (0.85, 0.5, 0.18, 1),
    "missile": (0.95, 0.95, 0.92, 1),
    "bomb": (0.42, 0.48, 0.3, 1),
    "rockets": (0.55, 0.6, 0.5, 1),
    "tank": (0.6, 0.62, 0.66, 1),
}


def catalog():
    """Store sizes from catalog.ts."""
    text = (ROOT / "src/sim/weapons/catalog.ts").read_text()
    body = text.split("export const STORES = {")[1].split("} as const")[0]
    out = {}
    for match in re.finditer(r"^  (\w+): (missile\(\{|\{)(.*?)(?=^  \w+: |\Z)", body, re.M | re.S):
        name, opener, rest = match.groups()
        def num(field):
            m = re.search(field + r": ([\d_.]+)", rest)
            return float(m.group(1).replace("_", "")) if m else None
        kind = "missile" if opener.startswith("missile") else re.search(r'kind: "(\w+)"', rest).group(1)
        origin = re.search(r'origin: "(\w+)"', rest).group(1)
        out[name] = {"kind": kind, "origin": origin, "length": num("lengthM"), "diameter": num("diameterM"), "span": num("spanM")}
    return out


def geometry():
    """Positions and attach points from the generated TypeScript, so the preview checks what the game reads."""
    pos = (ROOT / "src/sim/weapons/hardpoint-positions.ts").read_text()
    points = {}
    for block in re.finditer(r"  (\w+): \{(.*?)\n  \}", pos, re.S):
        points[block.group(1)] = {k: [float(v) for v in p.split(",")] for k, p in re.findall(r"(\w+): \[([^\]]*)\]", block.group(2))}
    geo = (ROOT / "src/sim/weapons/mount-geometry.ts").read_text()
    def section(name):
        return geo.split(f"export const {name}")[1].split("\n};")[0]
    pylons = {k: [float(v) for v in p.split(",")] for k, p in re.findall(r'"?([\w-]+)"?: \{ bottom: \[([^\]]*)\]', section("PYLONS"))}
    slot = r"\{ at: \[([^\]]*)\], rollDeg: ([-\d.]+) \}"
    launchers = {k: ([float(v) for v in a.split(",")], float(r)) for k, a, r in re.findall(r'"?([\w-]+)"?: \{ slot: ' + slot, section("LAUNCHERS"))}
    racks = {}
    for chunk in re.split(r"\n  (?=\S)", section("RACKS"))[1:]:
        name = chunk.split(":")[0].strip('"')
        racks[name] = [([float(v) for v in a.split(",")], float(r)) for a, r in re.findall(slot, chunk)]
    return points, pylons, launchers, racks


def store_mesh(name, spec):
    """A stand-in store: body of revolution with fins, origin on its axis at mid-length."""
    length, radius, span = spec["length"], spec["diameter"] / 2, spec["span"] / 2
    kind = spec["kind"]
    profile = {
        "missile": [(0.5, 0.0), (0.44, 0.8), (0.4, 1), (-0.5, 1)],
        "bomb": [(0.5, 0.15), (0.38, 0.85), (0.2, 1), (-0.25, 1), (-0.5, 0.45)],
        "tank": [(0.5, 0.0), (0.32, 0.92), (0.18, 1), (-0.2, 1), (-0.5, 0.05)],
        "rockets": [(0.5, 0.8), (0.46, 1), (-0.5, 1)],
    }[kind]
    bm = bmesh.new()
    sides = 12
    rings = []
    for t, r in profile:
        ring = []
        for i in range(sides):
            a = 2 * math.pi * i / sides
            ring.append(bm.verts.new((math.cos(a) * max(r * radius, 0.003), -t * length, math.sin(a) * max(r * radius, 0.003))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    fins = []
    if kind in ("missile", "bomb"):
        fins.append((-0.5, -0.36, span))
        if kind == "missile" and spec["span"] > 0.6:
            fins.append((0.1, -0.12, span * 0.9))
    if kind == "tank":
        fins.append((-0.47, -0.35, radius * 1.5))
    for front, back, reach in fins:
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            d = Vector((math.cos(a), 0, math.sin(a)))
            n = Vector((-math.sin(a), 0, math.cos(a))) * 0.006
            root_f, root_b = Vector((0, -front * length, 0)), Vector((0, -back * length, 0))
            tip_f, tip_b = root_f + d * reach + Vector((0, 0.15 * (back - front) * length, 0)), root_b + d * reach
            quad = [root_f, root_b, tip_b, tip_f]
            vs = [bm.verts.new(p + n) for p in quad] + [bm.verts.new(p - n) for p in quad]
            bm.faces.new(vs[:4])
            bm.faces.new(list(reversed(vs[4:])))
            for i in range(4):
                j = (i + 1) % 4
                bm.faces.new((vs[j], vs[i], vs[4 + i], vs[4 + j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return [obj]


def store_objects(name, spec):
    real = ROOT / "public" / "stores" / f"{name}.glb"
    if real.exists():
        objects = import_glb(real)
        return [o for o in objects if o.parent is None], objects
    objects = store_mesh(name, spec)
    return objects, objects


def place(roots, point, roll=0.0):
    holder = bpy.data.objects.new("holder", None)
    bpy.context.scene.collection.objects.link(holder)
    holder.location = blender_from_body(point)
    holder.rotation_euler = (0, math.radians(roll), 0)
    for obj in roots:
        obj.parent = holder
    return holder


def tint(objects, colour):
    for obj in objects:
        obj.color = colour


def add(a, b):
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]


def carriage(aircraft, info, store, count, stores):
    entry = stores[store]
    fit = {"pylon": info["pylon"]}
    if entry["kind"] == "missile":
        fit["launcher"] = info["launchers"].get(store)
    elif entry["kind"] == "bomb" and count > 1:
        fit["rack"] = "mbd3" if entry["origin"] == "ru" else "ver" if aircraft == "fa18c" else "mer" if count > 3 else "ter"
    elif entry["kind"] == "bomb" and not info["pylon"]:
        fit["rack"] = "single"
    return fit


def tree_of(objects):
    verts, polys = [], []
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type != "MESH":
            continue
        mesh = obj.evaluated_get(depsgraph).to_mesh()
        base = len(verts)
        verts.extend(obj.matrix_world @ v.co for v in mesh.vertices)
        polys.extend([base + i for i in p.vertices] for p in mesh.polygons)
    return BVHTree.FromPolygons(verts, polys) if polys else None


def assemble(aircraft, load, stores, used, points, pylons, launchers, racks):
    clear()
    file, yaw = AIRCRAFT[aircraft]
    objects = import_glb(ROOT / "public" / file)
    turn = bpy.data.objects.new("yaw", None)
    bpy.context.scene.collection.objects.link(turn)
    turn.rotation_euler = (0, 0, math.radians(yaw))
    for obj in objects:
        if obj.parent is None:
            obj.parent = turn
    tint(objects, COLOURS["aircraft"])
    groups = {"aircraft": objects}
    mirrors = {}
    specs = stations.SPECS[aircraft]
    for key in specs:
        for i in key:
            mirrors[i] = key[0]
    for station in points[aircraft]:
        choice = load.get(mirrors[station])
        if choice is None:
            continue
        info = used[aircraft][station]
        top = points[aircraft][station]
        if choice == "pylon":
            roots = import_glb(OUT / f"{info['pylon']}.glb")
            place([o for o in roots if o.parent is None], top)
            tint(roots, COLOURS["pylon"])
            groups[f"{station} pylon"] = roots
            continue
        store, count = (choice, 1) if isinstance(choice, str) else choice
        fit = carriage(aircraft, info, store, count, stores)
        foot = top
        if fit.get("pylon"):
            roots = import_glb(OUT / f"{fit['pylon']}.glb")
            place([o for o in roots if o.parent is None], top)
            tint(roots, COLOURS["pylon"])
            groups[f"{station} pylon"] = roots
            foot = add(top, pylons[fit["pylon"]])
        if fit.get("launcher"):
            slots = [launchers[fit["launcher"]]]
            part = fit["launcher"]
        elif fit.get("rack"):
            slots = racks[fit["rack"]][:count]
            part = fit["rack"]
        else:
            slots, part = [([0, 0, 0], 0.0)], None
        turn = info["cant"] if top[0] > 0 else -info["cant"]
        if turn:
            c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            slots = [([at[0] * c - at[1] * s, at[0] * s + at[1] * c, at[2]], roll + turn) for at, roll in slots]
        if part:
            roots = import_glb(OUT / f"{part}.glb")
            place([o for o in roots if o.parent is None], foot, turn)
            tint(roots, COLOURS["rack" if fit.get("rack") else "launcher"])
            groups[f"{station} {part}"] = roots
        hang = stores[store]["diameter"] / 2 + LUG
        for k, (at, roll) in enumerate(slots):
            lug = add(foot, at)
            r = math.radians(roll)
            centre = [lug[0] + math.sin(r) * hang, lug[1] - math.cos(r) * hang, lug[2]]
            roots, objs = store_objects(store, stores[store])
            place(roots, centre, roll)
            tint(objs, COLOURS[stores[store]["kind"]])
            groups[f"{station} {store} {k}"] = objs
    bpy.context.view_layer.update()
    return groups


def clashes(groups):
    trees = {name: tree_of(objs) for name, objs in groups.items()}
    found = []
    names = list(trees)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if not trees[a] or not trees[b]:
                continue
            sa, sb = a.split(" ")[0], b.split(" ")[0]
            store_a, store_b = len(a.split(" ")) == 3, len(b.split(" ")) == 3
            if not (store_a or store_b):
                continue
            if sa == sb and (store_a != store_b):
                continue
            if trees[a].overlap(trees[b]):
                found.append((a, b))
    return found


def close_ups(out, aircraft, label, points, station, size=3.2):
    """Front and side views of one station, a few metres across."""
    focus = blender_from_body(add(points[aircraft][station], [0, -0.4, 0]))
    for view in ("front", "side", "below"):
        render.shoot(out / f"{aircraft}-{label}-{station}-{view}.png", view, focus, 0, focus=focus, scale=size)


def gallery(out):
    """Every mount part on its own, from the side and from three-quarter below."""
    for path in sorted(OUT.glob("*.glb")):
        clear()
        objects = import_glb(path)
        render.setup((700, 450))
        tint(objects, COLOURS["pylon"])
        lo, hi = render.bounds(objects)
        centre = (lo + hi) / 2
        for view in ("side", "low-three-quarter", "front"):
            render.shoot(out / f"part-{path.stem}-{view}.png", view, centre, 0, scale=render.fit(view, lo, hi, 1.25))


def main():
    rest = args()
    if "--parts" in rest:
        out = Path([r for r in rest if not r.startswith("--")][0])
        out.mkdir(parents=True, exist_ok=True)
        gallery(out)
        return
    close = [r.split("=")[1] for r in rest if r.startswith("--close=")]
    rest = [r for r in rest if not r.startswith("--")]
    out = Path(rest[0]) if rest else Path("mount-previews")
    wanted = rest[1:] or list(AIRCRAFT)
    out.mkdir(parents=True, exist_ok=True)
    stores = catalog()
    used = stations.station_parts()
    points, pylons, launchers, racks = geometry()
    report = {}
    for aircraft in wanted:
        for label, load in LOADS[aircraft].items():
            groups = assemble(aircraft, load, stores, used, points, pylons, launchers, racks)
            render.setup((1400, 900))
            report[f"{aircraft} {label}"] = clashes(groups)
            everything = [o for objs in groups.values() for o in objs]
            lo, hi = render.bounds(everything)
            centre = (lo + hi) / 2
            for view in ("front", "side", "below", "low-three-quarter"):
                render.shoot(out / f"{aircraft}-{label}-{view}.png", view, centre, 0, scale=render.fit(view, lo, hi))
            for station in close:
                close_ups(out, aircraft, label, points, station)
    for name, found in report.items():
        print(f"CLASH {name}: " + ("none" if not found else "; ".join(f"{a} x {b}" for a, b in found)))
    (out / "clashes.json").write_text(json.dumps(report, indent=1))


main()
