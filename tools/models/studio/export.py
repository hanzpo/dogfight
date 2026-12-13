"""Export edited aircraft from Blender. Pass aircraft IDs after -- to export a subset."""
from dataclasses import dataclass
import json
from math import cos, sin, sqrt
from pathlib import Path
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[3]


def hemisphere(samples):
    """Cosine-weighted directions on the outward hemisphere, in the local tangent frame."""
    for i in range(samples):
        radius = sqrt((i + .5) / samples)
        angle = i * 2.39996323
        yield Vector((cos(angle) * radius, sin(angle) * radius, sqrt(1 - radius * radius)))


RAYS = tuple(hemisphere(96))


def transparent(obj, polygon):
    mat = obj.material_slots[polygon.material_index].material
    return mat and mat.name.startswith("Canopy")


def tucked(obj, polygon):
    if not obj.name.startswith("LeadingEdge") or "hingeAxis" not in obj:
        return False
    x, y, _ = obj["hingeAxis"]
    chord = Vector((y, -x, 0))
    if sum((v.co.dot(chord) for v in obj.data.vertices), 0) < 0:
        chord.negate()
    return polygon.center.dot(chord) < 0


def visibility(tree, position, normal):
    """Soft, local occlusion only. Avoid horizon darkening on exposed, smooth surfaces."""
    origin = position + normal * .006
    rotate = normal.to_track_quat('Z', 'Y')
    blocked = 0
    for direction in RAYS:
        _, _, _, distance = tree.ray_cast(origin, rotate @ direction, .82)
        if distance is not None:
            blocked += (1 - distance / .82) ** 2
    return 1 - .77 * blocked / len(RAYS)


@dataclass
class Sample:
    position: Vector
    normal: Vector
    total: float
    weight: float


def paint_shade(obj, tree):
    mesh = obj.data
    if mesh.color_attributes:
        raise ValueError(f"{obj.name} already has painted vertex colours")
    transform = obj.matrix_world
    normals = transform.to_3x3().inverted().transposed()
    # Match hard edges but share samples across coincident UV seams.
    points = [transform @ v.co for v in mesh.vertices]
    samples = {}
    corners = {}
    for face in mesh.polygons:
        if transparent(obj, face) or tucked(obj, face):
            continue
        for i in face.loop_indices:
            point = points[mesh.loops[i].vertex_index]
            normal = (normals @ mesh.corner_normals[i].vector).normalized()
            key = (*point, *normal)
            if key not in samples:
                samples[key] = Sample(point, normal, visibility(tree, point, normal) * .018, .018)
            corners[i] = samples[key]

    # On large triangles a dark vertex buried inside the fuselage can
    # otherwise shade metres of exposed wing. Fit linear vertex values to
    # three interior samples (barycentric weights 2/3, 1/6, 1/6).
    for tri in mesh.loop_triangles:
        if tri.loops[0] not in corners or tri.area < .002:
            continue
        group = [corners[i] for i in tri.loops]
        centre = sum((s.position for s in group), Vector()) / 3
        axis = sum((s.normal for s in group), Vector()) / 3
        light = [visibility(tree, s.position.lerp(centre, .5), s.normal.lerp(axis, .5).normalized())
                 for s in group]
        mean = sum(light) / 3
        for sample, value in zip(group, light):
            sample.total += tri.area * (2 * value - mean)
            sample.weight += tri.area

    colour = mesh.color_attributes.new(name="Sky", type='BYTE_COLOR', domain='CORNER')
    mesh.color_attributes.render_color_index = 0
    for i in range(len(mesh.loops)):
        light = 1
        if i in corners:
            sample = corners[i]
            light = max(.23, min(1, sample.total / sample.weight))
        colour.data[i].color = (light, light, light, 1)
    return mesh, colour


def bake_shade(objects):
    # Bake the assembled airframe. Exclude the moving brake and the clear hood
    # so the stowed panel and the glazing don't cast permanent shadows.
    surfaces = [obj for obj in objects if obj.type == 'MESH' and
                not obj.name.startswith(("Speedbrake", "Cockpit"))]
    vertices, triangles = [], []
    for obj in surfaces:
        mesh = obj.data
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ vert.co for vert in mesh.vertices)
        triangles.extend(tuple(i + offset for i in tri.vertices) for tri in mesh.loop_triangles
                         if not transparent(obj, tri))
    tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    for obj in surfaces:
        yield paint_shade(obj, tree)


def pack_attributes(path):
    """Store light in bytes and UVs/normals in 16 bits, keeping positions and paint intact."""
    source = path.read_bytes()
    size = struct.unpack_from("<I", source, 12)[0]
    model = json.loads(source[20:20+size])
    # Blender needs unique object names across the entire studio. The
    # viewer mounts each aircraft separately using the same node names.
    hinged = ("Elevon_", "Aileron_", "Flap_", "Flaperon_", "Rudder_", "LeadingEdge_", "LeadingEdgeRoot_")
    for node in model["nodes"]:
        name = node.get("name", "")
        if name.startswith(hinged) and "hingeAxis" in bpy.data.objects[name]:
            # Blender (+Z up) to glTF (+Y up). Keep the oblique hinge in
            # the model so the viewer rotates around the same line we audit.
            x, y, z = bpy.data.objects[name]["hingeAxis"]
            node.setdefault("extras", {})["hingeAxis"] = [x, z, -y]
        if name.startswith(("Stabilator_", "Canard_", *hinged)):
            node["name"] = name.split(".")[0]
        if not name.startswith(("Speedbrake", "GearDoor")):
            continue
        node["name"] = name.removesuffix("_" + path.stem)
        obj = bpy.data.objects.get(name)
        if obj and "hingeAxis" in obj:
            x, y, z = obj["hingeAxis"]
            node.setdefault("extras", {})["hingeAxis"] = [x, z, -y]
        if obj and "travel" in obj:
            node.setdefault("extras", {})["travel"] = obj["travel"]
    binary = memoryview(source)[28+size:]
    views = model["bufferViews"]
    # Blender exports one tightly packed view per attribute. Do not touch
    # index buffers, positions, cockpit colours or the embedded images.
    updates = {}
    for mesh in model["meshes"]:
        for primitive in mesh["primitives"]:
            for name, index in primitive["attributes"].items():
                accessor = model["accessors"][index]
                ref = accessor["bufferView"]
                if ref in updates or name not in ("NORMAL", "TEXCOORD_0", "COLOR_0"):
                    continue
                if name == "COLOR_0" and mesh["name"].startswith("Cockpit"):
                    continue
                view = views[ref]
                expected = (5123, "VEC4") if name == "COLOR_0" else (5126, "VEC3" if name == "NORMAL" else "VEC2")
                if ("byteStride" in view or accessor.get("byteOffset", 0) or
                        (accessor["componentType"], accessor["type"]) != expected):
                    raise ValueError(f"Unexpected Blender layout for {name} in {path}")
                start = view.get("byteOffset", 0)
                data = binary[start:start + view["byteLength"]]
                if name == "NORMAL":
                    normal = np.frombuffer(data, "<f4").reshape(-1, 3)
                    # Four-byte alignment per KHR_mesh_quantization.
                    packed = np.zeros((len(normal), 4), "<i2")
                    packed[:, :3] = np.rint(normal.clip(-1, 1) * 32767)
                    view["byteStride"] = 8
                    accessor.update(componentType=5122, normalized=True)
                elif name == "TEXCOORD_0":
                    uv = np.frombuffer(data, "<f4")
                    if uv.min() < 0 or uv.max() > 1:
                        continue
                    packed = np.rint(uv * 65535).astype("<u2")
                    accessor.update(componentType=5123, normalized=True)
                else:
                    colours = np.frombuffer(data, "<u2")
                    packed = np.rint(colours / 257).astype("u1")
                    accessor.update(componentType=5121, normalized=True)
                updates[ref] = packed.tobytes()

    for field in ("extensionsUsed", "extensionsRequired"):
        model.setdefault(field, []).append("KHR_mesh_quantization")
    output = bytearray()
    for i, view in enumerate(views):
        start = view.get("byteOffset", 0)
        block = updates.get(i, binary[start:start + view["byteLength"]])
        view.update(byteLength=len(block), byteOffset=len(output))
        output.extend(block)
        output.extend(bytes(-len(output) % 4))
    model["buffers"][0]["byteLength"] = len(output)
    meta = json.dumps(model, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    meta += b" " * (-len(meta) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(meta) + len(output), len(meta), b"JSON")
    path.write_bytes(header + meta + struct.pack("<I4s", len(output), b"BIN\x00") + output)


jets = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for collection in bpy.context.scene.collection.children:
    jet = collection.name
    if jet.startswith("REF") or (jets and jet not in jets):
        continue
    dest = ROOT / "public" / ("F16_Clean.glb" if jet == "f16c" else f"aircraft/{jet}.glb")
    bpy.ops.object.select_all(action='DESELECT')
    collection.hide_viewport = False
    collection.hide_select = False
    bpy.context.view_layer.update()
    for ob in collection.all_objects:
        ob.hide_set(False)
        ob.select_set(True)
    baked = []
    try:
        baked.extend(bake_shade(collection.all_objects))
        bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', use_selection=True,
                                  export_vertex_color='ACTIVE', export_image_format="AUTO",
                                  export_animations=False, export_yup=True,
                                  export_morph_normal=False, export_try_sparse_sk=True)
        pack_attributes(dest)
        print("Exported", jet, dest.stat().st_size)
    finally:
        for mesh, colour in baked:
            mesh.color_attributes.remove(colour)
        bpy.ops.object.select_all(action='DESELECT')
