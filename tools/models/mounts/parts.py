"""Low-poly pylons, launchers and racks, built in body axes: right, up, nose, metres."""
import math
from dataclasses import dataclass, field

import bmesh
import bpy
from mathutils import Vector

from common import blender_from_body

GREY = (0.56, 0.58, 0.6, 1)
LIGHT_GREY = (0.66, 0.68, 0.7, 1)
DARK = (0.3, 0.31, 0.32, 1)
RU_GREY = (0.62, 0.66, 0.68, 1)


def material(name, colour, roughness=0.6, metallic=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = colour
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = colour
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


@dataclass
class Section:
    """A cross-section at `z` along the nose axis: top, bottom, half width, and chamfers on the top and bottom corners."""
    z: float
    top: float
    bottom: float
    half: float
    top_cut: float = 0.0
    bottom_cut: float = 0.0
    x: float = 0.0

    def ring(self):
        h = max(self.half, 0.004)
        tall = max(self.top - self.bottom, 0.004)
        tc = min(self.top_cut, h * 0.95, tall * 0.45)
        bc = min(self.bottom_cut, h * 0.95, tall * 0.45)
        x, t, b = self.x, self.top, self.top - tall
        return [
            (x + h - tc, t), (x + h, t - tc), (x + h, b + bc), (x + h - bc, b),
            (x - h + bc, b), (x - h, b + bc), (x - h, t - tc), (x - h + tc, t),
        ]


@dataclass
class Part:
    name: str
    sections: list = field(default_factory=list)
    boxes: list = field(default_factory=list)
    empties: dict = field(default_factory=dict)


def loft(bm, sections, mat_index=0):
    """Closed solid through cross-sections ordered nose to tail."""
    rings = []
    for section in sections:
        ring = []
        for x, y in section.ring():
            ring.append(bm.verts.new(blender_from_body((x, y, section.z))))
        rings.append(ring)
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            face = bm.faces.new((a[i], b[i], b[j], a[j]))
            face.material_index = mat_index
    bm.faces.new(list(reversed(rings[0]))).material_index = mat_index
    bm.faces.new(rings[-1]).material_index = mat_index


def box(bm, centre, size, mat_index=0):
    cx, cy, cz = centre
    sx, sy, sz = (s / 2 for s in size)
    loft(bm, [Section(cz + sz, cy + sy, cy - sy, sx, x=cx), Section(cz - sz, cy + sy, cy - sy, sx, x=cx)], mat_index)


def wedge_box(bm, centre, size, roll_deg, mat_index=0):
    """A box rolled about the nose axis around its own top centre."""
    before = set(bm.verts)
    box(bm, centre, size, mat_index)
    pivot = blender_from_body(centre) + Vector((0, 0, size[1] / 2))
    angle = math.radians(roll_deg)
    for v in set(bm.verts) - before:
        d = v.co - pivot
        v.co = pivot + Vector((d.x * math.cos(angle) + d.z * math.sin(angle), d.y, -d.x * math.sin(angle) + d.z * math.cos(angle)))


def build(part, materials):
    mesh = bpy.data.meshes.new(part.name)
    bm = bmesh.new()
    for sections, index in part.sections:
        loft(bm, sections, index)
    for spec in part.boxes:
        centre, size, index = spec[:3]
        roll = spec[3] if len(spec) > 3 else 0
        if roll:
            wedge_box(bm, centre, size, roll, index)
        else:
            box(bm, centre, size, index)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = False
    obj = bpy.data.objects.new(part.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    made = [obj]
    for name, (point, roll) in part.empties.items():
        empty = bpy.data.objects.new(name, None)
        empty.empty_display_type = "ARROWS"
        empty.empty_display_size = 0.1
        empty.location = blender_from_body(point)
        empty.rotation_euler = (0, math.radians(roll), 0)
        bpy.context.scene.collection.objects.link(empty)
        made.append(empty)
    return made


# ---------------------------------------------------------------- pylons

@dataclass
class PylonSpec:
    """Side profile: a top chord in the skin, a rounded nose that sweeps back and down, a flat keel and a raked tail.

    `lug` is where the next part hangs, measured forward from the middle of the top chord.
    """
    height: float
    top_chord: float
    width: float
    nose: float = 0.45
    tail: float = 0.3
    lug: float = 0.0
    top_shift: float = 0.0
    embed: float = 0.06
    colour: tuple = GREY
    ears: float = 0.0
    ear_drop: float = 0.0
    ear_z: float = 0.0
    ear_length: float = 1.2


def pylon(name, spec):
    h, w = spec.height, spec.width / 2
    front = spec.top_shift + spec.top_chord / 2
    back = spec.top_shift - spec.top_chord / 2
    top, keel = spec.embed, min(0.03, w * 0.4)
    sections = []
    steps = 5
    for i in range(steps + 1):
        angle = (i / steps) * math.pi / 2
        z = front - spec.nose * (1 - math.cos(angle))
        lower = min(-h * math.sin(angle), -0.02)
        sections.append(Section(z, top, lower, w * (0.3 + 0.7 * math.sin(angle) ** 0.5), bottom_cut=keel))
    sections.append(Section(back + spec.tail, top, -h, w, bottom_cut=keel))
    sections.append(Section(back, top, -0.04, w * 0.45, bottom_cut=0.01))
    part = Part(name, [(sections, 0)])
    lug = spec.top_shift + spec.lug
    keel_front, keel_back = front - spec.nose, back + spec.tail
    if not keel_back - 0.05 <= lug <= keel_front + 0.05:
        raise ValueError(f"{name}: lug point {lug:.2f} is off the keel {keel_back:.2f}..{keel_front:.2f}")
    part.empties["bottom"] = ((0, -h, lug), 0)
    if spec.ears:
        for side, label in ((-1, "ear-left"), (1, "ear-right")):
            reach = spec.ears - w + 0.04
            part.boxes.append(((side * (w + reach / 2 - 0.04), -spec.ear_drop + 0.04, spec.ear_z), (reach, 0.08, spec.ear_length * 0.7), 0))
            part.boxes.append(((side * spec.ears, -spec.ear_drop + 0.0, spec.ear_z), (0.08, 0.06, spec.ear_length), 0))
            part.empties[label] = ((side * spec.ears, -spec.ear_drop - 0.03, spec.ear_z), 0)
    return part, [material(f"{name} grey", spec.colour)]


PYLONS = {
    "f16-wing": PylonSpec(0.33, 1.6, 0.18, nose=0.4, tail=0.2, lug=0.3),
    "f16-centre": PylonSpec(0.22, 1.7, 0.2, nose=0.4, tail=0.3),
    "fa18-wing": PylonSpec(0.4, 2.1, 0.22, nose=0.45, tail=0.3, lug=0.2, top_shift=-0.1),
    "fa18-centre": PylonSpec(0.26, 1.8, 0.2, nose=0.4, tail=0.3),
    "f15-wing": PylonSpec(0.56, 2.6, 0.24, nose=0.5, tail=0.35, lug=0.3, ears=0.42, ear_drop=0.1, ear_z=0.75, ear_length=1.0),
    "f15-centre": PylonSpec(0.3, 2.1, 0.22, nose=0.45, tail=0.3),
    "mig29-wing": PylonSpec(0.3, 1.9, 0.17, nose=0.5, tail=0.3, lug=0.25, top_shift=-0.2, colour=RU_GREY),
    "mig29-centre": PylonSpec(0.2, 1.6, 0.2, nose=0.4, tail=0.3, colour=RU_GREY),
    "su27-wing": PylonSpec(0.34, 2.4, 0.18, nose=0.55, tail=0.3, lug=0.25, top_shift=-0.05, colour=RU_GREY),
    "su27-tunnel": PylonSpec(0.2, 1.7, 0.2, nose=0.4, tail=0.3, colour=RU_GREY),
    "m2000-wing": PylonSpec(0.28, 1.9, 0.16, nose=0.5, tail=0.3, lug=0.15, colour=LIGHT_GREY),
    "m2000-centre": PylonSpec(0.24, 1.9, 0.2, nose=0.45, tail=0.3, colour=LIGHT_GREY),
    "f5-wing": PylonSpec(0.24, 1.3, 0.16, nose=0.35, tail=0.2, lug=0.1, top_shift=-0.12),
    "f5-centre": PylonSpec(0.22, 1.6, 0.18, nose=0.4, tail=0.3),
    "jas39-wing": PylonSpec(0.28, 1.8, 0.16, nose=0.45, tail=0.3, lug=0.15, top_shift=-0.1),
    "jas39-centre": PylonSpec(0.22, 1.7, 0.2, nose=0.4, tail=0.3),
    "j10-outer": PylonSpec(0.22, 1.3, 0.14, nose=0.35, tail=0.2, lug=0.1, top_shift=-0.05, colour=LIGHT_GREY),
    "j10-wing": PylonSpec(0.3, 1.8, 0.16, nose=0.45, tail=0.3, lug=0.15, top_shift=-0.1, colour=LIGHT_GREY),
    "j10-centre": PylonSpec(0.22, 1.7, 0.2, nose=0.4, tail=0.3, colour=LIGHT_GREY),
}


# ---------------------------------------------------------------- launchers

@dataclass
class RailSpec:
    """A rail launcher: a body that hangs from its origin, with the missile's hangers sliding in a rail under it."""
    length: float
    height: float
    width: float
    shift: float = 0.0
    slot_z: float = 0.25
    nose: float = 0.35
    tail: float = 0.15
    rail: float = 0.025
    round_top: bool = False
    colour: tuple = GREY


def rail_launcher(name, spec):
    h, w = spec.height, spec.width / 2
    front, back = spec.shift + spec.length / 2, spec.shift - spec.length / 2
    cut = w * 0.9 if spec.round_top else 0.015
    sections = [
        Section(front, -h * 0.6, -h + 0.01, w * 0.3, top_cut=cut * 0.3, bottom_cut=0.008),
        Section(front - spec.nose * 0.5, -h * 0.2, -h, w * 0.8, top_cut=cut * 0.8, bottom_cut=0.012),
        Section(front - spec.nose, 0.0, -h, w, top_cut=cut, bottom_cut=0.012),
        Section(back + spec.tail, 0.0, -h, w, top_cut=cut, bottom_cut=0.012),
        Section(back, -h * 0.25, -h + 0.005, w * 0.7, top_cut=cut * 0.6, bottom_cut=0.01),
    ]
    rail_front, rail_back = front - spec.nose * 0.6, back + 0.05
    rail = [
        Section(rail_front, -h + 0.005, -h - spec.rail, 0.03),
        Section(rail_back, -h + 0.005, -h - spec.rail, 0.03),
    ]
    part = Part(name, [(sections, 0), (rail, 1)])
    part.boxes.append(((0, 0.01, spec.shift), (spec.width * 0.6, 0.04, spec.length * 0.35), 0))
    part.empties["slot-0"] = ((0, -h - spec.rail, spec.slot_z), 0)
    return part, [material(f"{name} body", spec.colour), material("Rail dark", DARK, 0.5, 0.3)]


@dataclass
class EjectorSpec:
    """A shallow housing let into the skin, with two hooks and sway pads under it."""
    length: float
    height: float
    width: float
    hooks: float
    colour: tuple = GREY


def ejector(name, spec):
    h, w, half = spec.height, spec.width / 2, spec.length / 2
    top = 0.15
    sections = [
        Section(half, top, -h * 0.4, w * 0.6, bottom_cut=0.01),
        Section(half - 0.12, top, -h, w, bottom_cut=0.015),
        Section(-half + 0.12, top, -h, w, bottom_cut=0.015),
        Section(-half, top, -h * 0.4, w * 0.6, bottom_cut=0.01),
    ]
    part = Part(name, [(sections, 0)])
    hook = 0.02
    for z in (spec.hooks / 2, -spec.hooks / 2):
        part.boxes.append(((0, -h - hook / 2 + 0.002, z), (0.03, hook, 0.06), 1))
        for side in (-1, 1):
            part.boxes.append(((side * (w - 0.02), -h - 0.012, z + 0.09), (0.03, 0.03, 0.05), 1))
    part.empties["slot-0"] = ((0, -h - hook, 0), 0)
    return part, [material(f"{name} body", spec.colour), material("Rail dark", DARK, 0.5, 0.3)]


RAILS = {
    "lau129": RailSpec(2.3, 0.14, 0.1, shift=-0.1, slot_z=0.35, nose=0.45),
    "lau7": RailSpec(2.75, 0.13, 0.12, shift=-0.05, slot_z=0.15, nose=0.5, round_top=True),
    "lau127": RailSpec(2.65, 0.14, 0.11, shift=-0.1, slot_z=0.25, nose=0.5),
    "lau114": RailSpec(2.4, 0.12, 0.1, shift=-0.1, slot_z=0.45, nose=0.45),
    "apu60": RailSpec(1.75, 0.11, 0.1, shift=-0.05, slot_z=0.15, nose=0.4, colour=RU_GREY),
    "p72": RailSpec(2.35, 0.14, 0.12, shift=-0.1, slot_z=0.2, nose=0.5, colour=RU_GREY),
    "apu470": RailSpec(3.2, 0.17, 0.14, shift=-0.15, slot_z=0.3, nose=0.6, colour=RU_GREY),
    "lm2000": RailSpec(2.2, 0.13, 0.11, shift=-0.1, slot_z=0.2, nose=0.5, colour=LIGHT_GREY),
    "lm530": RailSpec(2.5, 0.14, 0.12, shift=-0.1, slot_z=0.25, nose=0.5, colour=LIGHT_GREY),
    "jas-rail": RailSpec(2.2, 0.11, 0.1, shift=-0.1, slot_z=0.2, nose=0.45),
    "pl8-rail": RailSpec(2.2, 0.12, 0.1, shift=-0.1, slot_z=0.2, nose=0.45, colour=LIGHT_GREY),
    "pl12-rail": RailSpec(2.7, 0.13, 0.11, shift=-0.1, slot_z=0.25, nose=0.5, colour=LIGHT_GREY),
}

EJECTORS = {
    "lau116": EjectorSpec(1.3, 0.1, 0.2, 0.76),
    "lau106": EjectorSpec(1.3, 0.1, 0.2, 0.76),
    "aku470": EjectorSpec(1.8, 0.16, 0.22, 0.9, colour=RU_GREY),
}


# ---------------------------------------------------------------- racks

def beam(length, depth, half, nose=0.35, tail=0.2, shift=0.0):
    front, back = shift + length / 2, shift - length / 2
    return [
        Section(front, 0.0, -depth * 0.55, half * 0.55, bottom_cut=0.03),
        Section(front - nose, 0.0, -depth, half, bottom_cut=0.04),
        Section(back + tail, 0.0, -depth, half, bottom_cut=0.04),
        Section(back, 0.0, -depth * 0.6, half * 0.7, bottom_cut=0.03),
    ]


def braces(part, at, roll, spread=0.11, length=0.3):
    """A pair of sway-brace pads either side of a slot, rolled with it."""
    x, y, z = at
    angle = math.radians(roll)
    across = (math.cos(angle), math.sin(angle))
    down = (math.sin(angle), -math.cos(angle))
    for side in (-1, 1):
        for dz in (length / 2, -length / 2):
            cx = x + across[0] * side * spread - down[0] * 0.02
            cy = y + across[1] * side * spread - down[1] * 0.02
            part.boxes.append(((cx, cy, z + dz), (0.035, 0.05, 0.05), 1, roll))


def rack_part(name, length, depth, half, slots, colour=DARK, nose=0.35, tail=0.2):
    part = Part(name, [(beam(length, depth, half, nose, tail), 0)])
    part.boxes.append(((0, -0.005, 0.38), (0.08, 0.03, 0.12), 0))
    part.boxes.append(((0, -0.005, -0.38), (0.08, 0.03, 0.12), 0))
    for i, (point, roll) in enumerate(slots):
        part.empties[f"slot-{i}"] = (point, roll)
        braces(part, point, roll)
        x, y, z = point
        if abs(roll) > 1:
            side = math.copysign(1, roll)
            part.boxes.append(((x - side * 0.04, y + 0.04, z), (0.12, 0.09, 0.5), 0, roll))
        elif y < -depth + 0.01:
            gap = -depth - y + 0.04
            part.boxes.append(((x, y + gap / 2, z), (0.1, gap, 0.55), 0))
    return part, [material(f"{name} body", colour, 0.55, 0.2), material("Rack pads", DARK, 0.5, 0.3)]


TER_DEPTH, TER_HALF = 0.2, 0.13


def ter_cluster(z, depth=TER_DEPTH, half=TER_HALF, drop=0.07):
    """Two shoulder stations at 45 degrees, then the bottom one, hung low enough that the fins clear."""
    return [
        ((-(half + 0.02), -depth + 0.06, z), -45),
        ((half + 0.02, -depth + 0.06, z), 45),
        ((0, -depth - drop, z), 0),
    ]


RACKS = ("single", "ter", "mer", "ver", "mbd3")


def rack(name, _spec=None):
    if name == "ter":
        return rack_part("ter", 2.2, TER_DEPTH, TER_HALF, ter_cluster(0.0))
    if name == "mer":
        return rack_part("mer", 4.2, TER_DEPTH, TER_HALF, ter_cluster(1.25) + ter_cluster(-1.25))
    if name == "ver":
        return rack_part("ver", 1.7, 0.22, 0.15, [((-0.17, -0.2, 0.0), -30), ((0.17, -0.2, 0.0), 30)], colour=GREY)
    if name == "mbd3":
        fore, aft = ter_cluster(1.15, 0.22, 0.14), ter_cluster(-1.15, 0.22, 0.14)
        return rack_part("mbd3", 3.9, 0.22, 0.14, fore[:2] + aft[:2] + [fore[2], aft[2]], colour=RU_GREY)
    single = Part("single", [(beam(0.9, 0.07, 0.09, nose=0.15, tail=0.15), 0)])
    single.empties["slot-0"] = ((0, -0.07, 0), 0)
    braces(single, (0, -0.07, 0), 0, spread=0.1, length=0.5)
    return single, [material("single body", GREY), material("Rack pads", DARK, 0.5, 0.3)]
