"""Where each station's pylon or launcher meets the airframe, measured on the exported game models.

Spans and chord fractions follow the real aircraft's station drawings and photos.
Values are given for the right-hand station; the left one is its mirror.
"""
import re

from common import ROOT, cast

# ("wing", span, gap from the leading edge back to the pylon's top front edge)
# ("wingz", span, nose) a wing pylon placed by its foot
# ("body", span, nose)
# ("corner", span, nose, store) a launcher canted 45° outboard on the lower corner of the fuselage, clear of that store's fins
# ("tip",) the launcher replaces the model's tip rail
# ("ear", station, side) a launcher on the side of another station's pylon: +1 outboard, -1 inboard
SPECS = {
    "f16c": {
        ("l1", "r9"): ("tip",),
        ("l2", "r8"): ("wing", 4.0, 0.0),
        ("l3", "r7"): ("wing", 3.0, 0.0),
        ("l4", "r6"): ("wing", 2.05, 0.0),
        ("c5",): ("body", 0.0, -0.3),
    },
    "fa18c": {
        ("l1", "r9"): ("tip",),
        ("l2", "r8"): ("wing", 3.5, 0.1),
        ("l3", "r7"): ("wing", 2.35, 0.1),
        ("l4", "r6"): ("corner", 0.85, -1.6, "aim7m"),
        ("c5",): ("body", 0.0, -1.6),
    },
    "f15c": {
        ("l2", "r8"): ("wingz", 3.1, -2.2),
        ("l2a", "r8b"): ("ear", ("l2", "r8"), -1),
        ("l2b", "r8a"): ("ear", ("l2", "r8"), 1),
        ("l3", "r7"): ("corner", 1.2, 1.07, "aim7m"),
        ("l4", "r6"): ("corner", 1.2, -2.81, "aim7m"),
        ("c5",): ("body", 0.0, -0.9),
    },
    "mig29a": {
        ("l1", "r6"): ("wing", 4.2, 0.0),
        ("l2", "r5"): ("wing", 3.45, 0.0),
        ("l3", "r4"): ("wing", 2.65, 0.0),
        ("c7",): ("body", 0.0, -1.5),
    },
    "su27s": {
        ("l1", "r10"): ("tip",),
        ("l2", "r9"): ("wing", 5.35, 0.0),
        ("l3", "r8"): ("wing", 3.75, 0.0),
        ("l4", "r7"): ("body", 1.2, -1.6),
        ("c5",): ("body", 0.0, -1.4),
        ("c6",): ("body", 0.0, -6.4),
    },
    "m2000c": {
        ("l1", "r9"): ("wing", 3.3, 0.25),
        ("l2", "r8"): ("wing", 2.15, 0.25),
        ("l3", "r7"): ("body", 0.45, 0.3),
        ("l4", "r6"): ("body", 0.45, -2.1),
        ("c5",): ("body", 0.0, -0.9),
    },
    "f5e": {
        ("l1", "r7"): ("tip",),
        ("l2", "r6"): ("wing", 2.8, 0.05),
        ("l3", "r5"): ("wing", 1.8, 0.05),
        ("c4",): ("body", 0.0, -0.4),
    },
    "jas39c": {
        ("l1", "r8"): ("tip",),
        ("l2", "r7"): ("wing", 3.1, 0.15),
        ("l3", "r6"): ("wing", 2.05, 0.15),
        ("c4",): ("body", 0.0, -0.8),
    },
    "j10a": {
        ("l1", "r11"): ("wing", 4.05, 0.1),
        ("l2", "r10"): ("wing", 3.05, 0.1),
        ("l3", "r9"): ("wing", 2.05, 0.1),
        ("l4", "r8"): ("body", 0.48, 1.0),
        ("l5", "r7"): ("body", 0.48, -3.2),
        ("c6",): ("body", 0.0, -1.0),
    },
}


def layout_ids():
    """Station ids per aircraft, read from hardpoints.ts so the two never drift apart."""
    text = (ROOT / "src/sim/weapons/hardpoints.ts").read_text()
    consts = dict(re.findall(r"^\s+(\w+): (\w+),$", text.split("export const HARDPOINTS")[1].split("};")[0], re.M))
    out = {}
    for aircraft, const in consts.items():
        block = text.split(f"const {const}: Layout = [")[1].split("\n];")[0]
        ids = re.findall(r'both\(\["(\w+)", "(\w+)"\]', block)
        out[aircraft] = [i for pair in ids for i in pair] + re.findall(r'\{ id: "(\w+)"', block)
    return out


def station_parts():
    """Pylon and launchers named for each station in hardpoints.ts."""
    text = (ROOT / "src/sim/weapons/hardpoints.ts").read_text()
    consts = dict(re.findall(r"^\s+(\w+): (\w+),$", text.split("export const HARDPOINTS")[1].split("};")[0], re.M))
    out = {}
    for aircraft, const in consts.items():
        block = text.split(f"const {const}: Layout = [")[1].split("\n];")[0]
        entries = re.split(r"\n  (?=\.\.\.both|\{ id)", "\n" + block)
        for entry in entries:
            ids = re.findall(r'both\(\["(\w+)", "(\w+)"\]', entry)
            ids = list(ids[0]) if ids else re.findall(r'\{ id: "(\w+)"', entry)
            if not ids:
                continue
            pylon = re.search(r'pylon: "([\w-]+)"', entry)
            launchers = re.search(r"launchers: \{([^}]*)\}", entry)
            accepts = re.search(r"accepts: \{([^}]*)\}", entry)
            cant = re.search(r"cantDeg: ([\d.]+)", entry)
            info = {
                "pylon": pylon.group(1) if pylon else None,
                "cant": float(cant.group(1)) if cant else 0.0,
                "launchers": dict(re.findall(r'(\w+): "([\w-]+)"', launchers.group(1))) if launchers else {},
                "accepts": {k: int(v) for k, v in re.findall(r"(\w+): (\d+)", accepts.group(1))} if accepts else {},
                "kind": re.search(r'kind: "(\w+)"', entry).group(1),
            }
            for i in ids:
                out.setdefault(aircraft, {})[i] = info
    return out


def chord_at(tree, x):
    """Runs of wing underside along the nose axis at span x: (leading edge, trailing edge)."""
    runs, current = [], None
    for step in range(-1300, 1300, 2):
        z = step / 100
        hit = cast(tree, (x, -10, z), (0, 1, 0))
        if hit is not None:
            current = [z, z] if current is None else [current[0], z]
        elif current is not None:
            runs.append(current)
            current = None
    if current:
        runs.append(current)
    return [(b, a) for a, b in runs]


def wing_chord(tree, x):
    """Leading and trailing edge of the wing at span x: the run furthest forward, not the tailplane."""
    runs = [r for r in chord_at(tree, x) if r[0] - r[1] > 0.6]
    return max(runs, key=lambda r: r[0])


def wing_point(tree, x, lead, half_width, top_front):
    """The pylon foot on the wing, with the pylon's top front edge `lead` behind the leading edge across its width."""
    le = min(wing_chord(tree, x + d)[0] for d in (-half_width, half_width))
    chord = wing_chord(tree, x)
    z = le - lead - top_front
    return foot(tree, x, z), chord


def foot(tree, x, z):
    hit = cast(tree, (x, -10, z), (0, 1, 0))
    return [x, hit.y, z]


def body_point(tree, x, z, reach=0.0):
    """A point on the skin; with `reach`, the lowest skin within that distance fore and aft, so a long store clears a sloping belly."""
    point = foot(tree, x, z)
    steps = int(reach / 0.1)
    for i in range(-steps, steps + 1):
        hit = cast(tree, (x, -10, z + i * 0.1), (0, 1, 0))
        if hit is not None and hit.y < point[1]:
            point[1] = hit.y
    return point


def store_size(store):
    """Diameter and span of a store, from catalog.ts."""
    text = (ROOT / "src/sim/weapons/catalog.ts").read_text()
    line = re.search(rf"^  {store}: .*$", text, re.M).group(0)
    return float(re.search(r"diameterM: ([\d.]+)", line).group(1)), float(re.search(r"spanM: ([\d.]+)", line).group(1))


def corner_point(tree, x, z, standoff, half_span, reach):
    """The launcher top on the lower corner of the fuselage, for a launcher canted 45° outboard.

    Starts where the skin reaches furthest down and out, and moves out along
    the cant until a store `standoff` below it, with fins `half_span` long
    straight up and straight inboard, clears the skin `reach` fore and aft.
    Returns the point and how far it moved out.
    """
    side = 1 if x > 0 else -1
    s = 0.5 ** 0.5
    d, n = (side * s, -s), (side * s, s)
    base = foot(tree, x, z)[1]
    best = None
    for k in range(-25, 26):
        start = (x + d[0] * 3 + n[0] * k * 0.02, base + d[1] * 3 + n[1] * k * 0.02, z)
        hit = cast(tree, start, (-d[0], -d[1], 0), 6)
        if hit is not None and (best is None or hit.x * d[0] + hit.y * d[1] > best[0] * d[0] + best[1] * d[1]):
            best = (hit.x, hit.y)
    steps = int(reach / 0.1)
    for step in range(31):
        out = step * 0.01
        cx, cy = best[0] + d[0] * (standoff + out), best[1] + d[1] * (standoff + out)
        if all(
            cast(tree, (cx, cy, z + i * 0.1), direction, half_span) is None
            for i in range(-steps, steps + 1)
            for direction in ((0, 1, 0), (-side, 0, 0))
        ):
            return [best[0] + d[0] * out, best[1] + d[1] * out, z], out
    raise SystemExit(f"no clear corner at span {x}, nose {z}")


def tip_rail(tree, side=1):
    """The model's own tip rail: outer face, top, and its fore and aft ends."""
    best = []
    for step in range(-800, 300, 2):
        z = step / 100
        outer = None
        for k in range(-40, 80, 1):
            hit = cast(tree, (side * 12, k / 100, z), (-side, 0, 0))
            if hit is not None and (outer is None or abs(hit.x) > abs(outer)):
                outer = hit.x
        if outer is not None:
            best.append((z, abs(outer)))
    tip = max(x for _, x in best)
    along = [z for z, x in best if x > tip - 0.04]
    front, back = max(along), min(along)
    mid = (front + back) / 2
    top = cast(tree, (side * (tip - 0.025), 5, mid), (0, -1, 0))
    bottom = cast(tree, (side * (tip - 0.025), -5, mid), (0, 1, 0))
    return {"outer": tip, "top": top.y, "bottom": bottom.y, "front": front, "back": back}


def rise_under(tree, point, half_width, top_front, top_back):
    """How far the skin climbs above the foot point anywhere under a pylon's top, and whether the top overhangs."""
    x, y, z = point
    rise, overhang = 0.0, 0.0
    steps = 24
    for i in range(steps + 1):
        zz = top_back + (top_front - top_back) * i / steps
        for dx in (-half_width, 0, half_width):
            hit = cast(tree, (x + dx, y - 2, zz), (0, 1, 0))
            if hit is None or hit.y - y > 0.5:
                overhang = max(overhang, 1.0)
                continue
            rise = max(rise, hit.y - y)
    return rise, overhang
