"""Check the editable aircraft meshes in Blender. Use --views to also render drawing overlays."""
from math import fsum, radians, tan
from pathlib import Path
import re
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


class Shell:
    """A connected region in world space, including its authored attachment."""
    def __init__(self, obj, index, vertices, triangles):
        self.obj = obj
        self.index = index
        self.vertices = vertices
        self.triangles = triangles
        self.tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True, epsilon=1e-4)

    def moved(self, origin, rotation, offset):
        points = [offset + rotation @ (v - origin) for v in self.vertices]
        return Shell(self.obj, self.index, points, self.triangles)

    def clipped(self, distance):
        """Retain the render triangles outside an allowed joint, including partial faces."""
        points, faces = [], []
        offsets = [distance(p) for p in self.vertices]
        for triangle in self.triangles:
            start = len(points)
            for j, b in enumerate(triangle):
                a = triangle[j-1]
                da, db = offsets[a], offsets[b]
                if da * db < 0:
                    points.append(self.vertices[a].lerp(self.vertices[b], da / (da-db)))
                if db >= 0:
                    points.append(self.vertices[b])
            for k in range(start+2, len(points)):
                faces.append([start, k-1, k])
        if not faces:
            raise ValueError(f"{self.obj.name} has no surface outside the hinge")
        return Shell(self.obj, self.index, points, faces)


# Tailplane stops in degrees, trailing edge up, from src/sim/airframes.ts.
PITCH_TRAVEL = {
    "f16c": (-25, 25), "mig29a": (-15, 35), "fa18c": (-10.5, 24), "f15c": (-15, 26),
    "su27s": (-25, 25), "f5e": (-5.5, 17),
}


def pitch_steps(group):
    """Half-degree steps of Blender X rotation. The Hornet faces -Y."""
    low, high = PITCH_TRAVEL.get(group.name, (-25, 25))
    if group.name == "fa18c":
        low, high = -high, -low
    return range(round(2 * low), round(2 * high) + 1)


def leading_edge_travel(jet):
    """Leading-edge droop in degrees, read from the simulation."""
    source, pattern = {
        "f16c": ("viper.ts", r"LEADING_EDGE = \{\s*upRad: radians\((-?[\d.]+)\), downRad: radians\(([\d.]+)\)"),
        "mig29a": ("fulcrum.ts", r"FULCRUM_LEF = \{\s*downRad: radians\(([\d.]+)\)"),
        "su27s": ("flanker.ts", r"FLANKER_LE = \{\s*downRad: radians\(([\d.]+)\)"),
        "m2000c": ("airframes.ts", r"leadingEdge:\{schedule:\"mirage\", travelRad:radians\(([\d.]+)\)"),
        "jas39c": ("gripen.ts", r"LEADING_EDGE_FLAP = \{ travelRad: radians\(([\d.]+)\)"),
        "f5e": ("tiger.ts", r"TIGER_LE_MAX_RAD = radians\(([\d.]+)\)"),
    }[jet]
    text = (Path(__file__).resolve().parents[3] / "src" / "sim" / source).read_text()
    entry = re.search(pattern, text)
    if not entry:
        raise ValueError(f"No leading-edge travel for {jet} in {source}")
    values = [float(v) for v in entry.groups()]
    return (values[0], values[1]) if len(values) == 2 else (0, values[0])


def check_wing_panels(group, parts):
    """Sweep each panel and its neighbours about their exported hinge axes."""
    # Name, shell count per wing, signed mechanical stops in degrees.
    layout = {
        "m2000c": [("Elevon", 2, -25, 25), ("LeadingEdge", 2, *leading_edge_travel("m2000c"))],
        "j10a": [("Elevon", 2, -25, 25)],
        "jas39c": [("Elevon", 2, -25, 25), ("LeadingEdge", 2, *leading_edge_travel("jas39c"))],
        "f16c": [("Flaperon", 1, -20, 23), ("LeadingEdge", 1, *leading_edge_travel("f16c"))],
        "su27s": [("Flaperon", 1, -34, 22), ("LeadingEdge", 1, *leading_edge_travel("su27s"))],
        "f5e": [("Flap", 1, -20, 0), ("Aileron", 1, -25, 25), ("LeadingEdge", 1, *leading_edge_travel("f5e"))],
        "f15c": [("Flap", 1, -30, 0), ("Aileron", 1, -20, 20)],
        "mig29a": [("Flap", 1, -25, 0), ("Aileron", 1, -20, 20), ("LeadingEdge", 1, *leading_edge_travel("mig29a"))],
        "fa18c": [("Flap", 3, -45, 0), ("Aileron", 1, -42, 25), ("LeadingEdge", 1, 0, 34)],
    }.get(group.name)
    if not layout:
        return
    facing = -1 if group.name == "fa18c" else 1
    body = max(parts, key=lambda p: len(p.triangles))
    movable = tuple(name + "_" for name, *_ in layout)
    fixed = [p for p in parts if p is not body and not p.obj.name.startswith(movable)]
    for side in ("L", "R"):
        neighbours = []
        for name, count, low, high in layout:
            panels = [p for p in parts if p.obj.name.split(".")[0] == f"{name}_{side}"]
            # The slotted Hornet flap has a pair of links pivoting with it.
            panels.sort(key=lambda p: max(v.x for v in p.vertices) - min(v.x for v in p.vertices), reverse=True)
            linked = count == 3
            pods = [] if linked else panels[count:]
            panels = panels if linked else panels[:count]
            if len({p.obj for p in panels}) != 1 or len(panels) != count:
                raise ValueError(f"{group.name} needs {count} shell(s) on {name}_{side}")
            if count == 2 and panels[0].tree.overlap(panels[1].tree):
                raise ValueError(f"Separate the two panels on {name}_{side}")
            if any(not any(pod.tree.overlap(p.tree) for p in panels) for pod in pods):
                raise ValueError(f"{name}_{side} has a loose fitting")
            obj = panels[0].obj
            if any(abs(obj.matrix_local[i][j] - int(i == j)) > 1e-6 for i in range(3) for j in range(3)):
                raise ValueError(f"Apply rotation and scale to {obj.name} before export")
            origin = obj.matrix_world.translation
            axis = Vector(obj["hingeAxis"]).normalized()
            # Leading-edge hinges follow the sweep of the wing, up to 60° on a delta.
            if axis.x * facing < (.5 if name.startswith("LeadingEdge") else .8):
                raise ValueError(f"Invalid hinge on {obj.name}")
            chord = Vector((-axis.y, axis.x, 0)).normalized() * (-1 if name == "LeadingEdge" else 1)
            skins = panels[:1] if linked else panels
            blades = [p.clipped(lambda v: (v-origin).dot(chord) - .035) for p in skins]
            sweep = []
            for step in range(round(2 * low), round(2 * high) + 1):
                angle = step / 2
                rot = Matrix.Rotation(radians(angle), 3, axis)
                pose = [p.moved(origin, rot, origin) for p in panels]
                hung = [p.moved(origin, rot, origin) for p in pods]
                if any(v.x * origin.x <= 0 for p in pose for v in p.vertices):
                    raise ValueError(f"{obj.name} crosses the centreline at {angle} degrees")
                if linked:
                    for link in pose[1:]:
                        if not link.tree.overlap(pose[0].tree) or not any(link.tree.overlap(p.tree) for p in fixed):
                            raise ValueError(f"{obj.name} linkage detached at {angle} degrees")
                elif not all(p.tree.overlap(body.tree) for p in pose):
                    raise ValueError(f"{obj.name} detached at {angle} degrees")
                for skin, blade in zip(pose, blades):
                    edge = blade.moved(origin, rot, origin)
                    if edge.tree.overlap(body.tree):
                        raise ValueError(f"{obj.name} crosses the wing away from the hinge at {angle} degrees")
                    for part in fixed:
                        panel = edge if linked and part.obj is body.obj else skin
                        if panel.tree.overlap(part.tree):
                            raise ValueError(f"{obj.name} touches {part.obj.name} at {angle} degrees")
                for pod in hung:
                    if any(pod.tree.overlap(part.tree) for part in [body] + fixed):
                        raise ValueError(f"{obj.name} fitting touches a fixed part at {angle} degrees")
                if any(p.tree.overlap(q.tree) for p in pose for q in neighbours):
                    raise ValueError(f"{obj.name} collides with a neighbouring panel at {angle} degrees")
                sweep.extend(pose + hung)
            # Independent tail travel retains its X span. Bound its most
            # forward point over all possible pitch angles at that span.
            vertices = [v for p in sweep for v in p.vertices]
            for part in fixed:
                if not part.obj.name.startswith("Stabilator_"):
                    continue
                if min(abs(v.x) for v in vertices) > max(abs(v.x) for v in part.vertices):
                    continue
                anchor = part.obj.matrix_world.translation
                limit = min(anchor.y * facing - (v-anchor).yz.length for v in part.vertices)
                if max(v.y * facing for v in vertices) < limit:
                    continue
                # The bounding boxes of swept wings and swept tails can
                # overlap at different span stations. Test the actual skins.
                for step in range(-70, 71):
                    tilt = Matrix.Rotation(radians(step / 2), 3, "X")
                    tail = part.moved(anchor, tilt, anchor)
                    if any(p.tree.overlap(tail.tree) for p in sweep):
                        raise ValueError(f"Overlapping travel of {obj.name} and {part.obj.name}")
            neighbours.extend(sweep)


def check_yaw_surfaces(group, parts):
    """Check the rudders against the fin, fuselage and moving tailplanes."""
    single = group.name not in ("fa18c", "f15c", "mig29a", "su27s")
    panels = [p for p in parts if p.obj.name.startswith("Rudder_")]
    expected = {"Rudder_L"} if single else {"Rudder_L", "Rudder_R"}
    objects = {p.obj for p in panels}
    if {o.name.split(".")[0] for o in objects} != expected or len(objects) != len(expected):
        raise ValueError(f"{group.name} needs {len(expected)} rudder(s)")
    def span(part):
        return max((v - part.vertices[0]).length_squared for v in part.vertices)
    skins = {o: max((p for p in panels if p.obj == o), key=span) for o in objects}
    for p in panels:
        if p is not skins[p.obj] and not p.tree.overlap(skins[p.obj].tree):
            raise ValueError(f"{p.obj.name} has a loose fitting (face {p.index})")
    moving = [p for p in parts if p.obj.name.startswith("Stabilator_")]
    # Blender +Y is forward on the Hornet and aft on the others. The chord
    # runs aft in the plane normal to each canted rotation axis.
    aft = Vector((0, -1 if group.name == "fa18c" else 1, 0))
    for obj, panel in skins.items():
        fittings = [p for p in panels if p.obj == obj and p is not panel]
        if any(abs(obj.matrix_local[i][j] - int(i == j)) > 1e-6 for i in range(3) for j in range(3)):
            raise ValueError(f"Apply rotation and scale to {obj.name} before export")
        origin = obj.matrix_world.translation
        axis = Vector(obj["hingeAxis"]).normalized()
        mounted = abs(axis.x) < 1e-6 and abs(origin.x) < 1e-6 if single else axis.x * origin.x >= 0
        if axis.z < .8 or not mounted:
            raise ValueError(f"Invalid rudder hinge on {obj.name}")
        chord = (aft - axis * aft.dot(axis)).normalized()
        normal = axis.cross(chord)
        depth = max((abs((p-origin).dot(normal)) for p in panel.vertices if 0 < (p-origin).dot(chord) < .1), default=0)
        cove = max(.03, depth * tan(radians(30)) + .005)
        blade = panel.clipped(lambda p: (p-origin).dot(chord) - cove)
        fixed = [p for p in parts if p not in panels+moving]
        # The fin can be a separate shell seated in a dorsal fairing. Its
        # joint must stay on that same shell throughout rudder travel.
        attached = [part for part in fixed if panel.tree.overlap(part.tree)]
        if not attached:
            raise ValueError(f"{obj.name} detached from the fin")
        fin = max(attached, key=lambda part: len(part.triangles))
        # Pitch is independent of yaw. Precompute every tailplane pose
        # that can reach the rudder's side.
        poses = []
        for tail in moving:
            anchor = tail.obj.matrix_world.translation
            if not single and anchor.x * origin.x <= 0:
                continue
            poses += [(tail, tail.moved(anchor, Matrix.Rotation(radians(i/2), 3, "X"), anchor), i/2)
                      for i in pitch_steps(group)]
        for step in range(-60, 61):
            angle = step / 2
            rotation = Matrix.Rotation(radians(angle), 3, axis)
            pose = panel.moved(origin, rotation, origin)
            outer = [blade.moved(origin, rotation, origin)] + [p.moved(origin, rotation, origin) for p in fittings]
            if not single and any(v.x * origin.x <= 0 for v in pose.vertices):
                raise ValueError(f"{obj.name} crosses the centreline at {angle} degrees")
            if not pose.tree.overlap(fin.tree):
                raise ValueError(f"{obj.name} detached from the fin at {angle} degrees")
            for tail, other, pitch in poses:
                if any(piece.tree.overlap(other.tree) for piece in [pose] + outer[1:]):
                    raise ValueError(f"{obj.name} touches {tail.obj.name} at {angle} and {pitch} degrees")
            for part in fixed:
                if any(piece.tree.overlap(part.tree) for piece in outer):
                    raise ValueError(f"{obj.name} crosses {part.obj.name} outside the joint at {angle} degrees")


def airbrake_travel(jet):
    """Upper and lower panel travel in degrees, read from the simulation."""
    source = (Path(__file__).resolve().parents[3] / "src" / "sim" / "airbrake.ts").read_text()
    entry = re.search(rf"^\s*{jet}:\s*\{{\s*degrees:([\d.]+)(?:,\s*lowerDegrees:([\d.]+))?", source, re.M)
    if not entry:
        raise ValueError(f"No airbrake travel for {jet} in airbrake.ts")
    return float(entry[1]), float(entry[2] or entry[1])


def check_speedbrake(group, parts):
    """Sweep each linkage through the same positions as viewer/speedbrake.ts."""
    assembly = next((o for o in group.all_objects if o.name.startswith("SpeedbrakeAssembly")), None)
    if not assembly:
        if group.name in ("f16c", "f5e", "fa18c", "jas39c", "m2000c", "j10a"):
            raise ValueError(f"Missing {group.name} brake assembly")
        return
    suffix = assembly.name.removeprefix("SpeedbrakeAssembly")
    children = {o.name: o for o in assembly.children}
    fixed = [p for p in parts if p.obj.parent != assembly]
    moving = [p for p in parts if p.obj.parent == assembly]
    skin = max(fixed, key=lambda p: len(p.triangles))
    linkages = []
    count = assembly.get("actuators", 1)
    # Paired doors on one panel share its transform, one door per side.
    doors = assembly.get("leaves", 1)
    upper, lower = airbrake_travel(group.name)

    def members(obj):
        # The long shells are barrels and rods. Ignore small collars,
        # pins and saddles when checking their sliding clearances.
        def length(part):
            return max((point - part.vertices[0]).length_squared for point in part.vertices)
        return set(sorted((p for p in moving if p.obj == obj), key=length, reverse=True)[:count])

    for name, travel in (("Speedbrake", upper), ("SpeedbrakeLower", -lower),
                         ("SpeedbrakeL", upper), ("SpeedbrakeR", upper)):
        if name + suffix not in children:
            continue
        panel = children[name + suffix]
        sleeve, rod = [children.get(name + part + suffix) for part in ("Sleeve", "Ram")]
        if any(abs(panel.matrix_local[i][j] - int(i == j)) > 1e-6 for i in range(3) for j in range(3)):
            raise ValueError(f"Apply rotation and scale to {panel.name} before export")
        axis = Vector(panel.get("hingeAxis", (1, 0, 0))).normalized()
        origins = [o.matrix_world.translation if o else None for o in (panel, sleeve, rod)]
        linkages.append((panel, sleeve, rod, origins, axis, radians(travel), members(sleeve), members(rod)))
    if not linkages:
        raise ValueError(f"{assembly.name} has no brake panel")

    ticks = 102  # AIRBRAKE_TICKS in src/sim/runway.ts
    for tick in range(ticks + 1):
        pose, opened = [], []
        for panel, sleeve, rod, (hinge, base, pin), axis, travel, barrels, pistons in linkages:
            tilt = Matrix.Rotation(travel * tick / ticks, 3, axis)
            transforms = {panel: (hinge, tilt, hinge)}
            if sleeve:
                pickup = hinge + tilt @ (pin - hinge)
                turn = (pin - base).rotation_difference(pickup - base).to_matrix()
                transforms |= {sleeve: (base, turn, base), rod: (pin, turn, pickup)}
            pieces = {p: p.moved(*transforms[p.obj]) for p in moving if p.obj in transforms}
            pose.extend(pieces.values())
            # Test each door skin independently of its pins and fittings.
            leaves = sorted((q for p, q in pieces.items() if p.obj == panel),
                            key=lambda part: len(part.triangles), reverse=True)[:doors]
            if doors == 2 and (
                    len(leaves) != 2 or not all(
                        any(all(side * v.x > 0 for v in leaf.vertices) for leaf in leaves)
                        for side in (-1, 1))):
                raise ValueError(f"{panel.name} needs one door per side")
            tubes = [pieces[p] for p in barrels]
            rams = [pieces[p] for p in pistons]
            for part in [*leaves, *tubes, *rams]:
                if skin.tree.overlap(part.tree):
                    raise ValueError(f"{part.obj.name} intersects the skin on tick {tick}")
            for door in leaves:
                if any(door.tree.overlap(p.tree) for p in [*opened, *tubes, *rams]):
                    raise ValueError(f"{panel.name} brake collision on tick {tick}")
                opened.append(door)
            if sleeve and (not tubes or len(tubes) != count or len(rams) != count or
                    any(sum(bool(t.tree.overlap(r.tree)) for r in rams) != 1 for t in tubes) or
                    any(sum(bool(t.tree.overlap(r.tree)) for t in tubes) != 1 for r in rams)):
                raise ValueError(f"{panel.name} linkage disconnected on tick {tick}")
        check_assembly(group, fixed + pose, f" at brake tick {tick}")


def check_gear_doors(group, parts):
    """Swing every gear door through its travel, as viewer/gear-doors.ts does."""
    assembly = next((o for o in group.all_objects if o.name.startswith("GearDoorAssembly")), None)
    if not assembly:
        raise ValueError(f"Missing {group.name} gear door assembly")
    fixed = [p for p in parts if p.obj.parent != assembly]
    skin = max(fixed, key=lambda p: len(p.triangles))
    doors = []
    for door in assembly.children:
        if any(abs(door.matrix_local[i][j] - int(i == j)) > 1e-6 for i in range(3) for j in range(3)):
            raise ValueError(f"Apply rotation and scale to {door.name} before export")
        hinge = door.matrix_world.translation
        axis = Vector(door["hingeAxis"]).normalized()
        pieces = [p for p in parts if p.obj == door]
        leaf = max(pieces, key=lambda p: len(p.triangles))
        # Ignore the strip along the hinge line that stays in the rim.
        leaf = leaf.clipped(lambda p: (p - hinge - axis * axis.dot(p - hinge)).length - .045)
        doors.append((door, hinge, axis, radians(door["travel"]), pieces, leaf))
    if not doors:
        raise ValueError(f"{assembly.name} has no doors")
    for step in range(13):
        pose, leaves = [], []
        for door, hinge, axis, travel, pieces, leaf in doors:
            turn = Matrix.Rotation(travel * step / 12, 3, axis)
            pose.extend(p.moved(hinge, turn, hinge) for p in pieces)
            moved = leaf.moved(hinge, turn, hinge)
            if skin.tree.overlap(moved.tree):
                raise ValueError(f"{door.name} intersects the skin at {step / 12:.0%} travel")
            if any(moved.tree.overlap(other.tree) for other in leaves):
                for other in leaves:
                    for i, j in moved.tree.overlap(other.tree)[:3]:
                        print("  hit", [tuple(round(c, 3) for c in moved.vertices[k]) for k in moved.triangles[i]],
                              [tuple(round(c, 3) for c in other.vertices[k]) for k in other.triangles[j]])
                raise ValueError(f"{door.name} hits another door at {step / 12:.0%} travel")
            if step and sum(v.z for v in moved.vertices) >= sum(v.z for v in leaf.vertices):
                raise ValueError(f"{door.name} swings up into the airframe")
            leaves.append(moved)
        check_assembly(group, fixed + pose, f" with the gear doors {step / 12:.0%} open")


def check_assembly(group, parts, position=""):
    """Every independent shell must touch the airframe, directly or through a neighbour."""
    if not parts:
        raise ValueError(f"Empty aircraft collection {group.name}")

    # Start at the largest shell. Following the intersections transitively
    # allows a flap to touch only its hinge and a visor to touch only a helmet.
    anchor = max(range(len(parts)), key=lambda i: len(parts[i].triangles))
    remaining = set(range(len(parts))) - {anchor}
    stack = [anchor]
    while stack and remaining:
        tree = parts[stack.pop()].tree
        joined = {i for i in remaining if tree.overlap(parts[i].tree)}
        stack.extend(joined)
        remaining -= joined
    if remaining:
        detached = ", ".join(f"{parts[i].obj.name} (face {parts[i].index})" for i in sorted(remaining))
        raise ValueError(f"{group.name} has detached geometry{position}: {detached}")


def check_pitch_surfaces(group, parts):
    """Sweep each all-moving pair through the simulated pitch limits."""
    panels = [p for p in parts if p.obj.name.startswith(("Stabilator_", "Canard_"))]
    if not panels and group.name == "m2000c":
        return
    prefix = "Canard" if group.name in ("jas39c", "j10a") else "Stabilator"
    if sorted(panel.obj.name.split(".")[0] for panel in panels) != [f"{prefix}_L", f"{prefix}_R"]:
        raise ValueError(f"{group.name} needs a single shell per {prefix} with L and R suffixes")
    body = max(parts, key=lambda p: len(p.triangles))
    moving = panels + [p for p in parts if p.obj.name.startswith("Speedbrake")]
    fixed = [p for p in parts if p is not body and p not in moving]
    for panel in panels:
        obj = panel.obj
        if any(abs(obj.matrix_local[i][j] - int(i == j)) > 1e-6 for i in range(3) for j in range(3)):
            raise ValueError(f"Apply rotation and scale to {obj.name} before export")
        origin = obj.matrix_world.translation
        # Rotation about X leaves the span coordinate invariant. The left and
        # right sweeps and any moving dorsal panel must have disjoint spans.
        side = 1 if origin.x > 0 else -1
        root = min(side * p.x for p in panel.vertices)
        blade = panel.clipped(lambda p: side * p.x - root - .16)
        for other in moving:
            if other is not panel and max(side * p.x for p in other.vertices) >= root:
                raise ValueError(f"{panel.obj.name} overlaps the span of {other.obj.name}")
        for step in pitch_steps(group):
            angle = step / 2
            rotation = Matrix.Rotation(radians(angle), 3, "X")
            pose = panel.moved(origin, rotation, origin)
            contact = pose.tree.overlap(body.tree)
            if not contact:
                raise ValueError(f"{panel.obj.name} detached at {angle} degrees")
            if blade.moved(origin, rotation, origin).tree.overlap(body.tree):
                raise ValueError(f"{panel.obj.name} crosses the skin outside its root at {angle} degrees")
            for part in fixed:
                if pose.tree.overlap(part.tree):
                    raise ValueError(f"{panel.obj.name} touches {part.obj.name} at {angle} degrees")


def check_canopy(group):
    """Check the exported triangles, including the pilot and seat inside the glass."""
    def surface(prefix, glass=False):
        obj = next(o for o in group.all_objects if o.type == "MESH" and o.name.startswith(prefix))
        mesh = obj.data
        triangles = [tuple(f.vertices) for f in mesh.loop_triangles
                     if not glass or mesh.materials[f.material_index].name.split(".")[0] == "Canopy"]
        if not triangles:
            raise ValueError(f"{obj.name} has no {'glass' if glass else 'cockpit'} faces")
        return BVHTree.FromPolygons([obj.matrix_world @ v.co for v in mesh.vertices],
                                    triangles, all_triangles=True)

    overlaps = surface("Airframe", glass=True).overlap(surface("Cockpit"))
    if overlaps:
        raise ValueError(f"{group.name} cockpit crosses the canopy at {len(overlaps)} triangle pairs")


def check_shading(obj):
    # Check the actual render triangles. Welding an inspection copy can hide
    # collapsed bevels and changes how split normals meet at an edge.
    data = obj.data
    corners = data.corner_normals
    points = [v.co for v in data.vertices]
    for tri in data.loop_triangles:
        a, b, c = [points[i] for i in tri.vertices]
        longest = max((b - a).length, (c - b).length, (a - c).length)
        if 2 * tri.area <= longest * 1e-6:
            raise ValueError(f"{obj.name} face {tri.polygon_index} collapses at render precision")
        # Keep each corner within 60 degrees of the face. This also bounds
        # the interpolated normal away from zero throughout the triangle.
        normal = tri.normal
        for i in tri.loops:
            if not normal.dot(corners[i].vector) >= .5:
                raise ValueError(f"{obj.name} face {tri.polygon_index} has a grazing or reversed normal at loop {i}")


def check_nozzle(obj):
    """Close the petals with the "Nozzle" shape and audit that pose like the rest."""
    keys = obj.data.shape_keys
    if not keys or "Nozzle" not in keys.key_blocks:
        return
    closed = obj.copy()
    closed.data = obj.data.copy()
    closed.shape_key_clear()
    for vertex, key in zip(closed.data.vertices, keys.key_blocks["Nozzle"].data):
        vertex.co = key.co
    try:
        audit(closed, [])
    except ValueError as error:
        raise ValueError(f"{obj.name} with the nozzle closed: {error}") from None
    finally:
        mesh = closed.data
        bpy.data.objects.remove(closed)
        bpy.data.meshes.remove(mesh)


def audit(obj, parts):
    check_shading(obj)
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    try:
        # Join split UV/normal vertices in the inspection copy only.
        bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=1e-5)
        bmesh.ops.triangulate(mesh, faces=list(mesh.faces))
        mesh.faces.ensure_lookup_table()
        islands = {}
        for face in mesh.faces:
            if face in islands:
                continue
            stack = [face]
            while stack:
                current = stack.pop()
                if current in islands:
                    continue
                islands[current] = face
                stack.extend(neighbor for edge in current.edges for neighbor in edge.link_faces
                             if neighbor not in islands)

        # Separate components intentionally meet, for example the visor and helmet.
        tree = BVHTree.FromBMesh(mesh)
        crossings = 0
        for i, j in tree.overlap(tree):
            if i >= j:
                continue
            a, b = mesh.faces[i], mesh.faces[j]
            if islands[a] == islands[b] and set(a.verts).isdisjoint(b.verts):
                crossings += 1
        # The interior lining ends at the canopy rim.
        bad_edges = sum(not e.is_contiguous and not (e.is_boundary and obj.name.startswith("Cockpit"))
                        for e in mesh.edges)
        slivers = sum(face.calc_area() < 1e-10 for face in mesh.faces)
        if crossings or bad_edges or slivers:
            raise ValueError(f"{obj.name} has {crossings} intersections, {bad_edges} bad edges, "
                             f"{slivers} degenerate triangles")
        # Preserve the artist's split normals and animation pivots in the file.
        # Only the inspection copy is welded, triangulated and in world space.
        shells = {}
        for face, root in islands.items():
            shells.setdefault(root, []).append(face)
        for root, faces in shells.items():
            connected = dict.fromkeys(v for f in faces for v in f.verts)
            indices = {v: i for i, v in enumerate(connected)}
            vertices = [obj.matrix_world @ v.co for v in indices]
            triangles = [[indices[v] for v in f.verts] for f in faces]
            # Consistently inward normals pass both edge and corner tests but
            # bake the shell's interior occlusion onto the visible surface.
            # A single object can contain several independently wound shells.
            if all(e.is_manifold for f in faces for e in f.edges):
                points = [v - vertices[0] for v in vertices]
                volume6 = fsum(points[i].dot(points[j].cross(points[k])) for i, j, k in triangles)
                if not volume6 > 0:
                    raise ValueError(f"{obj.name} face {root.index} belongs to an inverted or flat shell")
            parts.append(Shell(obj, root.index, vertices, triangles))
        return len(mesh.faces)
    finally:
        mesh.free()


scene = bpy.context.scene
jets = [a for a in sys.argv[sys.argv.index("--") + 1:] if not a.startswith("--")] if "--" in sys.argv else []
for group in scene.collection.children:
    if group.name.startswith("REF") or (jets and group.name not in jets):
        continue
    # A hidden collection can have stale (identity) world matrices on load.
    hidden = group.hide_viewport
    try:
        group.hide_viewport = False
        bpy.context.view_layer.update()
        parts = []
        count = sum(audit(obj, parts) for obj in group.all_objects if obj.type == "MESH")
        for obj in [o for o in group.all_objects if o.type == "MESH"]:
            check_nozzle(obj)
        check_canopy(group)
        check_pitch_surfaces(group, parts)
        check_wing_panels(group, parts)
        check_yaw_surfaces(group, parts)
        check_speedbrake(group, parts)
        check_gear_doors(group, parts)
    finally:
        group.hide_viewport = hidden
        bpy.context.view_layer.update()
    check_assembly(group, parts)
    print(f"Checked {group.name} ({count} triangles, {len(parts)} connected shells)")

if "--views" in sys.argv:
    models = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(models))
    from jetkit import render_views

    output = models.parents[1] / "artifacts" / "studio"
    output.mkdir(parents=True, exist_ok=True)
    for jet in ("f5e", "jas39c", "su27s", "m2000c", "j10a"):
        if jet not in scene.collection.children:
            continue
        for group in scene.collection.children:
            group.hide_render = group.hide_viewport = group.name != jet
        bpy.context.view_layer.update()
        body = next(o for o in bpy.data.collections[jet].objects if o.name.startswith("Airframe"))
        render_views(body, str(output), jet)
