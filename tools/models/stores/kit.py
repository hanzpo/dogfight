"""
Low-poly weapon stores, built in Blender from numbers.

A store is described by stations measured aft from its nose, in metres, and
roll angles measured from the top towards the right, in degrees. `Store`
turns those into jetkit solids in body axes (right, up, nose) with the origin
on the long axis halfway between the outermost suspension lugs, so the
exported file has the nose along +z, up +y and the store's left along +x.
"""

import json
import math
import os
import re
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.dirname(HERE))

import jetkit  # noqa: E402
from jetkit import Solid, _bridge, _clean, surface  # noqa: E402

BODY, GLASS, RADOME, YELLOW, BROWN, DARK, METAL, ACCENT = range(8)

LUG_HEIGHT = 0.02


def srgb(hex_colour):
    channels = [int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels) + (1.0,)


PALETTES = {
    "missile": "#c9ccce",
    "missile_ru": "#f0f0ec",
    "bomb_us": "#4f5432",
    "bomb_ru": "#4a5246",
    "bomb_fr": "#5a5c40",
    "pod_us": "#5b6148",
    "pod_ru": "#b4b8b8",
    "tank": "#bcc0c4",
    "tank_ru": "#a9b0b0",
}


def palette(body, radome="#e4e2da", accent="#9a9d9f"):
    return [
        ("Body", srgb(body), 0.55, 0.1),
        ("Seeker", srgb("#2a2238"), 0.08, 0.3),
        ("Radome", srgb(radome), 0.6, 0.0),
        ("Yellow", srgb("#e0b21c"), 0.5, 0.0),
        ("Brown", srgb("#6e4a2a"), 0.6, 0.0),
        ("Recess", srgb("#141516"), 0.85, 0.0),
        ("Metal", srgb("#5b5e60"), 0.45, 0.6),
        ("Accent", srgb(accent), 0.5, 0.1),
    ]


# ---------------------------------------------------------------- catalogue


def catalogue():
    """Name, kind and size of every store, read from the game's catalogue so the two cannot drift apart."""
    with open(os.path.join(REPO, "src", "sim", "weapons", "catalog.ts")) as handle:
        text = handle.read()
    text = text[text.index("export const STORES") :]
    entries = {}
    starts = list(re.finditer(r"^\s{2}(\w+): (?:missile\(|)\{", text, re.M))
    for index, match in enumerate(starts):
        end = starts[index + 1].start() if index + 1 < len(starts) else len(text)
        chunk = text[match.start() : end]
        number = lambda key: float(re.search(key + r": ([\d._]+)", chunk).group(1).replace("_", ""))
        kind = re.search(r'kind: "(\w+)"', chunk)
        entries[match.group(1)] = {
            "name": re.search(r'name: "([^"]+)"', chunk).group(1),
            "kind": kind.group(1) if kind else "missile",
            "lengthM": number("lengthM"),
            "diameterM": number("diameterM"),
            "spanM": number("spanM"),
        }
    return entries


# ---------------------------------------------------------------- profiles


def ogive(s0, length, r0, r1, steps=5):
    """A tangent ogive from radius r0 at s0 to r1, tangent to the body there."""
    height = r1 - r0
    rho = (height * height + length * length) / (2 * height)
    points = []
    for i in range(steps + 1):
        x = length * i / steps
        points.append((s0 + x, r0 + math.sqrt(max(rho * rho - (length - x) ** 2, 0)) + height - rho))
    return points


def dome(s0, radius, steps=3, sweep=90.0, base=None):
    """A spherical cap from its tip at s0, opening through `sweep` degrees to its base."""
    points = []
    for i in range(steps + 1):
        angle = math.radians(sweep) * i / steps
        points.append((s0 + radius * (1 - math.cos(angle)), radius * math.sin(angle)))
    return points


def cone(s0, s1, r0, r1, steps=1):
    return [(s0 + (s1 - s0) * i / steps, r0 + (r1 - r0) * i / steps) for i in range(steps + 1)]


def boattail(s0, s1, r0, r1, steps=4, power=1.6):
    """A tail that leaves the body tangent and narrows faster towards the end."""
    return [(s0 + (s1 - s0) * i / steps, r1 + (r0 - r1) * (1 - (i / steps) ** power)) for i in range(steps + 1)]


class Profile:
    """Stations aft from the nose with the material of the skin aft of each."""

    def __init__(self):
        self.points = []

    def add(self, points, material=BODY):
        for s, r in points:
            if self.points and abs(self.points[-1][0] - s) < 1e-6 and abs(self.points[-1][1] - r) < 1e-6:
                self.points[-1] = (s, r, material)
                continue
            self.points.append((s, r, material))
        return self

    def band(self, s0, s1, material):
        """Paint the skin between s0 and s1, adding stations at its edges."""
        for s in (s0, s1):
            if not any(abs(p[0] - s) < 1e-6 for p in self.points):
                for i in range(len(self.points) - 1):
                    a, b = self.points[i], self.points[i + 1]
                    if a[0] < s < b[0]:
                        r = a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0])
                        self.points.insert(i + 1, (s, r, a[2]))
                        break
        self.points = [(s, r, material if s0 - 1e-6 <= s < s1 - 1e-6 else m) for s, r, m in self.points]
        return self

    def radius(self, s):
        for a, b in zip(self.points, self.points[1:]):
            if a[0] <= s <= b[0]:
                return a[1] + (b[1] - a[1]) * (s - a[0]) / max(b[0] - a[0], 1e-9)
        return 0.0

    def smallest(self, s0, s1):
        inside = [r for s, r, _ in self.points if s0 <= s <= s1]
        return min(inside + [self.radius(s0), self.radius(s1)])


# ---------------------------------------------------------------- the store


class Store:
    def __init__(self, store_id, lugs, lug_height, count=16):
        self.id = store_id
        self.lugs = list(lugs)
        self.mid = (min(self.lugs) + max(self.lugs)) / 2 if self.lugs else 0.0
        self.lug_height = lug_height
        self.count = count
        self.solids = []
        self.cutters = []
        self.profile = None
        self.squash = 1.0
        self.lug_top = None

    def at(self, s, roll, r):
        """Body-axis point at station s, roll angle from the top towards the right, radius r."""
        a = math.radians(roll)
        return (r * math.sin(a), r * math.cos(a), self.mid - s)

    def body(self, profile, squash=1.0, cap=BODY, cap_nose=None):
        self.profile = profile
        self.squash = squash
        solid = Solid("body")
        rings = []
        materials = []
        for s, r, material in profile.points:
            if r < 1e-5:
                rings.append([solid.add_vertex((0.0, 0.0, self.mid - s))])
            else:
                rings.append(
                    [
                        solid.add_vertex((r * math.cos(2 * math.pi * k / self.count), r * squash * math.sin(2 * math.pi * k / self.count), self.mid - s))
                        for k in range(self.count)
                    ]
                )
            materials.append(material)
        _bridge(solid, rings, materials[:-1], cap if cap_nose is None else cap_nose, cap)
        self.solids.append(solid)
        return solid

    def fins(self, rolls, planform, thickness=0.05, edge=0.0015, material=BODY, root=None):
        """
        Fins at each roll angle. `planform` is (radius, leading-edge station,
        chord) from the root outwards; the root is carried into the body
        along the same edges so the fin meets the skin cleanly.
        """
        (r0, s0, c0), (r1, s1, c1) = planform[0], planform[1]
        lo, hi = min(s0, s0 + c0), max(s0, s0 + c0)
        inner = root if root is not None else 0.75 * self.profile.smallest(lo, hi)
        t = (inner - r0) / (r1 - r0)
        rows = [(inner, s0 + (s1 - s0) * t, c0 + (c1 - c0) * t)] + list(planform)
        made = []
        for roll in rolls:
            sections = []
            for r, s, chord in rows:
                sections.append((*self.at(s, roll, r), chord))
            solid = surface(f"fin{roll}", sections, thickness, edge)
            solid.face_materials = [material] * len(solid.faces)
            self.solids.append(solid)
            made.append(solid)
        return made

    def disc(self, centre, axis, radius, half, count=10, material=BODY):
        """A short cylinder: rollerons, fuzes, end caps."""
        axis = Vector(axis).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        solid = Solid("disc")
        rings = []
        for side in (-1, 1):
            base = Vector(centre) + axis * half * side
            rings.append([solid.add_vertex(tuple(base + (u * math.cos(2 * math.pi * k / count) + v * math.sin(2 * math.pi * k / count)) * radius)) for k in range(count)])
        _bridge(solid, rings, [material], material, material)
        self.solids.append(solid)
        return solid

    def ring(self, s_front, chord, r_outer, thickness, material=BODY):
        """A short open cylinder, such as the ring that joins bomb fin tips."""
        solid = Solid("ring")
        loops = []
        for s, r in ((s_front, r_outer), (s_front + chord, r_outer), (s_front + chord, r_outer - thickness), (s_front, r_outer - thickness)):
            loops.append([solid.add_vertex((r * math.cos(2 * math.pi * k / self.count), r * math.sin(2 * math.pi * k / self.count), self.mid - s)) for k in range(self.count)])
        n = self.count
        for i in range(4):
            a, b = loops[i], loops[(i + 1) % 4]
            for k in range(n):
                solid.add_face([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], material)
        self.solids.append(solid)
        return solid

    def block(self, s_front, length, roll, r_bottom, r_top, half_width, material=METAL, taper=0.0):
        """A block standing on the skin at a roll angle, from s_front aft for `length`."""
        a = math.radians(roll)
        radial = Vector((math.sin(a), math.cos(a), 0.0))
        side = Vector((math.cos(a), -math.sin(a), 0.0))
        solid = Solid("block")
        corners = []
        for end in (0, 1):
            for level, r in ((0, r_bottom), (1, r_top)):
                shrink = taper * level
                for sign in (-1, 1):
                    nose = self.mid - (s_front + shrink + end * (length - 2 * shrink))
                    point = radial * r + side * (sign * half_width) + Vector((0, 0, nose))
                    corners.append(solid.add_vertex(tuple(point)))
        for face in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            solid.add_face([corners[i] for i in face], material)
        self.solids.append(solid)
        return solid

    def nominal(self):
        """The body's largest radius: the catalogue diameter over two, from which the lug line is measured."""
        return max(r for _, r, _ in self.profile.points) * self.squash

    def bomb_lugs(self, width=0.014, length=0.045):
        """Suspension lugs on top: a low saddle and an upright loop, their tops at the lug line."""
        for s in self.lugs:
            r = self.profile.radius(s) * self.squash
            top = self.nominal() + self.lug_height
            self.block(s - length, 2 * length, 0, r - 0.015, max(r, top - self.lug_height) + 0.006, width * 1.8, METAL, 0.006)
            self.block(s - length / 2, length, 0, r - 0.01, top, width / 2, METAL, 0.008)
            self.lug_top = top

    def hangers(self, width=0.03, length=0.06):
        """Missile rail hangers: a stem and a flange, T-shaped seen from the front."""
        for s in self.lugs:
            r = self.profile.radius(s) * self.squash
            top = self.nominal() + self.lug_height
            self.block(s - length / 2, length, 0, r - 0.01, top - 0.008, 0.008, METAL)
            self.block(s - length / 2, length, 0, top - 0.008, top, width / 2, METAL)
            self.lug_top = top

    def tubes(self, s_face, rings, radius, depth, forward=True, count=10):
        """Recessed rocket tubes cut into a flat face at s_face; `rings` are (radius, number, phase deg)."""
        for ring_radius, number, phase in rings:
            for k in range(number):
                a = math.radians(phase) + 2 * math.pi * k / number
                x, y = ring_radius * math.sin(a), ring_radius * math.cos(a)
                s_out = s_face - 0.05 if forward else s_face + 0.05
                s_in = s_face + depth if forward else s_face - depth
                self.cutter_cylinder(x, y, s_out, s_in, radius, count)

    def recess(self, s_face, radius, depth, forward=True, count=None):
        s_out = s_face - 0.05 if forward else s_face + 0.05
        s_in = s_face + depth if forward else s_face - depth
        self.cutter_cylinder(0, 0, s_out, s_in, radius, count or self.count)

    def cutter_cylinder(self, x, y, s0, s1, radius, count):
        solid = Solid("cutter")
        rings = []
        for s in (s0, s1):
            rings.append([solid.add_vertex((x + radius * math.cos(2 * math.pi * k / count), y + radius * math.sin(2 * math.pi * k / count), self.mid - s)) for k in range(count)])
        _bridge(solid, rings, [DARK], DARK, DARK)
        self.cutters.append(solid)


# ---------------------------------------------------------------- Blender


def make_materials(colours):
    made = []
    for name, colour, roughness, metallic in colours:
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        material.diffuse_color = colour
        shader = material.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = colour
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metallic
        made.append(material)
    return made


def _object(solid, materials):
    mesh = bpy.data.meshes.new(solid.name)
    mesh.from_pydata([tuple(jetkit.to_blender(p)) for p in solid.vertices], [], solid.faces)
    for material in materials:
        mesh.materials.append(material)
    for polygon, material in zip(mesh.polygons, solid.face_materials):
        polygon.material_index = material
    mesh.update()
    obj = bpy.data.objects.new(solid.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    _clean(obj)
    return obj


def _boolean(base, other, operation):
    modifier = base.modifiers.new(operation.lower(), "BOOLEAN")
    modifier.operation = operation
    modifier.solver = "EXACT"
    modifier.material_mode = "TRANSFER"
    modifier.object = other
    bpy.context.view_layer.objects.active = base
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(other, do_unlink=True)


def assemble(store, colours, smooth_angle=35.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = make_materials(colours)
    objects = [_object(solid, materials) for solid in store.solids]
    base = objects[0]
    for other in objects[1:]:
        _boolean(base, other, "UNION")
    for cutter in store.cutters:
        _boolean(base, _object(cutter, materials), "DIFFERENCE")
    _clean(base, tolerance=2e-4)
    bm = bmesh.new()
    bm.from_mesh(base.data)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges, delimit={"MATERIAL"})
    bm.to_mesh(base.data)
    bm.free()
    unused = [i for i, m in enumerate(base.data.materials) if not any(p.material_index == i for p in base.data.polygons)]
    for index in reversed(unused):
        base.data.materials.pop(index=index)
    base.name = store.id
    base.data.name = store.id
    bpy.context.view_layer.objects.active = base
    base.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle), keep_sharp_edges=False)
    return base


def measure(obj, store):
    report = jetkit.check(obj)
    points = [obj.matrix_world @ v.co for v in obj.data.vertices]
    gltf = np.array([(p.x, p.z, -p.y) for p in points])
    return {
        "bboxMin": [round(float(v), 4) for v in gltf.min(axis=0)],
        "bboxMax": [round(float(v), 4) for v in gltf.max(axis=0)],
        "lugTopY": round(store.lug_top, 4) if store.lug_top is not None else None,
        "lugsZ": [round(store.mid - s, 4) + 0.0 for s in store.lugs],
        "lugSpacingM": round(max(store.lugs) - min(store.lugs), 4) if len(store.lugs) > 1 else 0.0,
        "triangles": report["triangles"],
        "check": {k: report[k] for k in ("components", "nonmanifold_edges", "boundary_edges", "degenerate_faces", "inward_faces")},
    }


def export(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
    )
    quantize(path)


def quantize(path):
    """Store normals as 16-bit (KHR_mesh_quantization); positions and indices keep full precision."""
    source = open(path, "rb").read()
    size = struct.unpack_from("<I", source, 12)[0]
    model = json.loads(source[20 : 20 + size])
    binary = memoryview(source)[28 + size :]
    views = model["bufferViews"]
    updates = {}
    for mesh in model["meshes"]:
        for primitive in mesh["primitives"]:
            index = primitive["attributes"].get("NORMAL")
            if index is None:
                continue
            accessor = model["accessors"][index]
            ref = accessor["bufferView"]
            if ref in updates:
                continue
            view = views[ref]
            start = view.get("byteOffset", 0)
            normal = np.frombuffer(binary[start : start + view["byteLength"]], "<f4").reshape(-1, 3)
            packed = np.zeros((len(normal), 4), "<i2")
            packed[:, :3] = np.rint(normal.clip(-1, 1) * 32767)
            view["byteStride"] = 8
            accessor.update(componentType=5122, normalized=True)
            updates[ref] = packed.tobytes()
    for field in ("extensionsUsed", "extensionsRequired"):
        model.setdefault(field, []).append("KHR_mesh_quantization")
    output = bytearray()
    for i, view in enumerate(views):
        start = view.get("byteOffset", 0)
        block = updates.get(i, binary[start : start + view["byteLength"]])
        view.update(byteLength=len(block), byteOffset=len(output))
        output.extend(block)
        output.extend(bytes(-len(output) % 4))
    model["buffers"][0]["byteLength"] = len(output)
    meta = json.dumps(model, separators=(",", ":")).encode()
    meta += b" " * (-len(meta) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(meta) + len(output), len(meta), b"JSON")
    with open(path, "wb") as handle:
        handle.write(header + meta + struct.pack("<I4s", len(output), b"BIN\x00") + output)


# ---------------------------------------------------------------- previews


def render_previews(obj, directory, name):
    """Side, plan (rolled 45 degrees so X fins lie in the picture), front and three-quarter views on a light ground, for checking against photographs."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "MATERIAL"
    shading.show_cavity = False
    shading.show_object_outline = True
    shading.object_outline_color = (0.1, 0.1, 0.1)
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("w")
    world.color = (0.8, 0.8, 0.8)
    scene.world = world
    scene.render.image_settings.file_format = "PNG"
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    centre = (lo + hi) / 2
    length = hi.y - lo.y
    data = bpy.data.cameras.new("cam")
    camera = bpy.data.objects.new("cam", data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    views = {
        "side": (Vector((-1, 0, 0)), "ORTHO", length * 1.08, (1600, 420), 0),
        "plan": (Vector((-1, 0, 0)), "ORTHO", length * 1.08, (1600, 420), 45),
        "front": (Vector((0, -1, 0)), "ORTHO", max(hi.x - lo.x, hi.z - lo.z) * 1.25, (500, 500), 0),
        "quarter": (Vector((-0.9, -1.0, 0.45)), "PERSP", None, (1200, 600), 0),
    }
    for label, (direction, kind, scale, (w, h), roll) in views.items():
        obj.rotation_euler = (0, math.radians(roll), 0)
        direction = direction.normalized()
        data.type = kind
        if kind == "ORTHO":
            data.ortho_scale = scale
            camera.location = centre + direction * 20
        else:
            data.lens = 50
            camera.location = centre + direction * length * 1.25
        camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
        scene.render.resolution_x, scene.render.resolution_y = w, h
        scene.render.filepath = os.path.join(directory, f"{name}-{label}.png")
        bpy.ops.render.render(write_still=True)
    obj.rotation_euler = (0, 0, 0)
