"""Measure every station on the aircraft models, build the mount GLBs and write the two TypeScript data files.

blender -b --factory-startup --python-exit-code 1 -P tools/models/mounts/build.py
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Vector

import parts
import stations
from common import AIRCRAFT, HERE, OUT, ROOT, aircraft_tree, clear, import_glb

LUG = 0.02


def mirror(point):
    return [-point[0], point[1], point[2]]


def round3(values):
    return [0.0 if abs(v) < 5e-4 else round(v, 3) for v in values]


def measure():
    """Station points per aircraft, and how far each pylon must reach up into the skin."""
    ids = stations.layout_ids()
    used = stations.station_parts()
    points, rises, report = {}, {}, {}
    for aircraft in AIRCRAFT:
        clear()
        tree, _ = aircraft_tree(aircraft)
        specs = stations.SPECS[aircraft]
        named = {i for key in specs for i in key}
        if named != set(ids[aircraft]):
            raise SystemExit(f"{aircraft}: stations {sorted(set(ids[aircraft]) ^ named)} differ from hardpoints.ts")
        found = {}
        for key, spec in specs.items():
            if spec[0] in ("tip", "ear"):
                continue
            pylon = used[aircraft][key[-1]]["pylon"]
            p = parts.PYLONS[pylon] if pylon else None
            entry = {}
            for side, station in zip((-1, 1) if len(key) == 2 else (1,), key):
                if spec[0] == "wing":
                    point, chord = stations.wing_point(tree, side * spec[1], spec[2], p.width / 2, p.top_chord / 2 + p.top_shift)
                    entry["chord"] = [round(c, 3) for c in chord]
                elif spec[0] == "corner":
                    store = spec[3]
                    diameter, span = stations.store_size(store)
                    launcher = parts.EJECTORS[used[aircraft][station]["launchers"][store]]
                    standoff = launcher.height + 0.02 + diameter / 2 + 0.02
                    point, out = stations.corner_point(tree, side * spec[1], spec[2], standoff, span / 2, 1.8)
                    entry["out"] = round(out, 3)
                elif spec[0] == "wingz":
                    point = stations.foot(tree, side * spec[1], spec[2])
                    entry["chord"] = [round(c, 3) for c in stations.wing_chord(tree, side * spec[1])]
                else:
                    point = stations.body_point(tree, side * spec[1], spec[2], 0.0 if p else 1.2)
                found[station] = point
            right = found[key[-1]]
            if p:
                front, back = right[2] + p.top_shift + p.top_chord / 2, right[2] + p.top_shift - p.top_chord / 2
                for station in key:
                    rise, overhang = stations.rise_under(tree, found[station], p.width / 2, front, back)
                    rises[pylon] = max(rises.get(pylon, 0.0), rise)
                    if overhang:
                        print(f"WARNING {aircraft} {station}: {pylon} top overhangs the skin")
            entry["point"] = round3(right)
            report[f"{aircraft} {'/'.join(key)}"] = entry
        for key, spec in specs.items():
            if spec[0] == "tip":
                rail = stations.tip_rail(tree)
                launcher = next(iter(used[aircraft][key[-1]]["launchers"].values()))
                r = parts.RAILS[launcher]
                mid = (rail["front"] + rail["back"]) / 2
                right = [rail["outer"] - r.width / 2, rail["bottom"], mid - r.shift]
                found[key[-1]], found[key[0]] = right, mirror(right)
                report[f"{aircraft} {'/'.join(key)}"] = {"point": round3(right), "rail": {k: round(v, 3) for k, v in rail.items()}}
            elif spec[0] == "ear":
                base_left, base_right = spec[1]
                p = parts.PYLONS[used[aircraft][base_right]["pylon"]]
                side = spec[2]
                bl, br = found[base_left], found[base_right]
                drop, ahead = p.ear_drop + 0.03, p.ear_z
                found[key[-1]] = [br[0] + side * p.ears, br[1] - drop, br[2] + ahead]
                found[key[0]] = [bl[0] - side * p.ears, bl[1] - drop, bl[2] + ahead]
                report[f"{aircraft} {'/'.join(key)}"] = {"point": round3(found[key[-1]])}
        points[aircraft] = {i: round3(found[i]) for i in ids[aircraft]}
    return points, rises, report


def export(objects, path):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
        export_normals=True, export_materials="EXPORT", export_cameras=False, export_lights=False,
        export_animations=False, export_extras=False,
    )


def build_parts(rises):
    OUT.mkdir(parents=True, exist_ok=True)
    made = {}
    for name, spec in parts.PYLONS.items():
        spec.embed = round(max(rises.get(name, 0.0) + 0.03, 0.05), 3)
        made[name] = (parts.pylon, name, spec)
    for name, spec in parts.RAILS.items():
        made[name] = (parts.rail_launcher, name, spec)
    for name, spec in parts.EJECTORS.items():
        made[name] = (parts.ejector, name, spec)
    for name in parts.RACKS:
        made[name] = (parts.rack, name, None)
    sizes = {}
    for name, (factory, label, spec) in made.items():
        clear()
        objects = parts.build(*factory(label, spec))
        path = OUT / f"{name}.glb"
        export(objects, path)
        tris = sum(len(p.vertices) - 2 for p in objects[0].data.polygons)
        sizes[name] = (tris, path.stat().st_size)
    return sizes


def read_empties():
    """Attach points read back off the exported files, in body axes."""
    out = {}
    for path in sorted(OUT.glob("*.glb")):
        clear()
        objects = import_glb(path)
        empties = {}
        for obj in objects:
            if obj.type != "EMPTY":
                continue
            m = obj.matrix_world
            p = m.translation
            down = m.to_3x3() @ Vector((0, 0, -1))
            roll = math.degrees(math.atan2(-down.x, -down.z))
            empties[obj.name] = (round3([-p.x, p.z, -p.y]), round(roll, 1) + 0.0)
        out[path.stem] = empties
    return out


def ts_point(p):
    return "[" + ", ".join(f"{v:g}" for v in p) + "]"


def key(name):
    return name if name.replace("_", "").isalnum() and not name[0].isdigit() else json.dumps(name)


def write_positions(points):
    lines = [
        'import type { AirframeId, BodyPoint } from "../airframes";',
        "",
        "/** Where each station meets the airframe, measured off the model by tools/models/mounts/build.py: right, up, nose, metres, origin mid-length. */",
        "export const HARDPOINT_POSITIONS: Record<AirframeId, Record<string, BodyPoint>> = {",
    ]
    for aircraft, entries in points.items():
        lines.append(f"  {aircraft}: {{")
        ids = list(entries)
        row = []
        for i in ids:
            row.append(f"{i}: {ts_point(entries[i])}")
            if len(row) == 2 or i.startswith("c"):
                lines.append("    " + ", ".join(row) + ",")
                row = []
        if row:
            lines.append("    " + ", ".join(row) + ",")
        lines.append("  },")
    lines.append("};")
    (ROOT / "src/sim/weapons/hardpoint-positions.ts").write_text("\n".join(lines) + "\n")


def slot(entry):
    point, roll = entry
    return f"{{ at: {ts_point(point)}, rollDeg: {roll:g} }}"


def write_geometry(empties):
    pylons = [n for n in parts.PYLONS]
    launchers = list(parts.RAILS) + list(parts.EJECTORS)
    racks = parts.RACKS
    lines = [
        'import type { BodyPoint } from "../airframes";',
        'import type { LauncherId, PylonId, RackId } from "./hardpoints";',
        "",
        "/**",
        " * Measured off the exported mount models by tools/models/mounts/build.py.",
        " * Each part hangs from its origin. `bottom` is where the next part hangs",
        " * from; a slot is where a store's lug line sits, with the store rolled about",
        " * its own axis by `rollDeg`: positive turns its underside toward the right.",
        " */",
        "export interface Slot {",
        "  at: BodyPoint;",
        "  rollDeg: number;",
        "}",
        "",
        "export const PYLONS: Record<PylonId, { bottom: BodyPoint }> = {",
    ]
    for name in pylons:
        lines.append(f"  {key(name)}: {{ bottom: {ts_point(empties[name]['bottom'][0])} }},")
    lines += ["};", "", "export const LAUNCHERS: Record<LauncherId, { slot: Slot }> = {"]
    for name in launchers:
        lines.append(f"  {key(name)}: {{ slot: {slot(empties[name]['slot-0'])} }},")
    lines += ["};", "", "export const RACKS: Record<RackId, { slots: readonly Slot[] }> = {"]
    for name in racks:
        names = sorted((n for n in empties[name] if n.startswith("slot-")), key=lambda n: int(n.split("-")[1]))
        if len(names) == 1:
            lines.append(f"  {key(name)}: {{ slots: [{slot(empties[name][names[0]])}] }},")
            continue
        lines.append(f"  {key(name)}: {{")
        lines.append("    slots: [")
        for n in names:
            lines.append(f"      {slot(empties[name][n])},")
        lines.append("    ],")
        lines.append("  },")
    lines.append("};")
    (ROOT / "src/sim/weapons/mount-geometry.ts").write_text("\n".join(lines) + "\n")


def main():
    points, rises, report = measure()
    sizes = build_parts(rises)
    empties = read_empties()
    write_positions(points)
    write_geometry(empties)
    (HERE / "measured.json").write_text(json.dumps({"stations": report, "embed": rises, "parts": sizes}, indent=1, default=str) + "\n")
    for name, (tris, size) in sizes.items():
        print(f"{name:14} {tris:5d} tris {size / 1024:6.1f} KiB")


main()
