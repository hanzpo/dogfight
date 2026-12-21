"""Blender finishing pass. Run paint.py first, then blender -b -P tools/models/finish.py.

Updates the public models in place. All dimensions are in metres.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from paint import OUTPUT, SCHEMES

# Windscreen frame (rear bow for the single-piece F-16 canopy), spine aerial.
STATIONS = {
    "f16c": (2.14, .65), "fa18c": (3.98, .72), "f15c": (5.10, 1.8),
    "mig29a": (4.05, .92), "su27s": (6.0, 1.14), "m2000c": (3.6, .86),
    "f5e": (2.7, .08), "jas39c": (3.42, .82),
}


def surface(obj, length, span, facing, image):
    mesh = obj.data
    for attr in list(mesh.color_attributes):
        mesh.color_attributes.remove(attr)
    # Restore adjacency at split glTF normals. Preserve hard leading edges,
    # control-surface breaks and the lips of the intakes.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    for face in bm.faces:
        face.smooth = True
    for edge in bm.edges:
        edge.smooth = (
            edge.is_manifold and edge.calc_face_angle() < math.radians(39)
            and edge.link_faces[0].material_index == edge.link_faces[1].material_index
        )
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    uv = mesh.uv_layers.active or mesh.uv_layers.new()
    for face in mesh.polygons:
        for index in face.loop_indices:
            point = obj.matrix_world @ mesh.vertices[mesh.loops[index].vertex_index].co
            u = .5 + facing * point.y / length
            across = .5 - facing * point.x / span
            if abs(face.normal.z) < .51:
                v = .75 + .25 * (4.3 - point.z) / 6
            elif face.normal.z > 0:
                v = .5 * across
            else:
                v = .5 + .25 * across
            uv.data[index].uv = u, 1 - v
    for material in mesh.materials:
        name = material.name.lower()
        shader = material.node_tree.nodes.get("Principled BSDF")
        if "canopy" in name:
            shader.inputs["Base Color"].default_value = (.038, .065, .085, 1)
            material.name = "Canopy"
            material.use_backface_culling = True
            material.surface_render_method = 'BLENDED'
            shader.inputs["Alpha"].default_value = .48
            shader.inputs["Roughness"].default_value = .13
            shader.inputs["Metallic"].default_value = .36
        elif "airframe" in name or "eagle gray" in name:
            material.name = "Airframe paint"
            tree = material.node_tree
            albedo = shader.inputs["Base Color"]
            if not albedo.is_linked or albedo.links[0].from_node.type != 'TEX_IMAGE':
                tex = tree.nodes.new("ShaderNodeTexImage")
                tex.location = (-520, 320)
                tree.links.new(tex.outputs[0], albedo)
            albedo.links[0].from_node.image = image
            albedo.default_value = (1, 1, 1, 1)
            shader.inputs["Metallic"].default_value = .09
            shader.inputs["Roughness"].default_value = .57


def framing(body, facing, station):
    """Trace the glazing boundary and its cross-section directly on the canopy."""
    mesh = body.data
    boundary = set()
    bow = set()
    for face in mesh.polygons:
        if "canopy" not in mesh.materials[face.material_index].name.lower():
            continue
        intersections = []
        for key in face.edge_keys:
            boundary.symmetric_difference_update([key])
            a, b = [mesh.vertices[i].co for i in key]
            y = -facing * station
            if min(a.y, b.y) <= y < max(a.y, b.y):
                intersections.append(a.lerp(b, (y - a.y) / (b.y - a.y)))
        if len(intersections) == 2:
            bow.add(tuple(tuple(round(v, 5) for v in point) for point in intersections))
    curve = bpy.data.curves.new("Glazing seals", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = .026
    curve.bevel_resolution = 0
    curve.use_fill_caps = True
    for edges in ([(tuple(mesh.vertices[a].co), tuple(mesh.vertices[b].co)) for a, b in boundary], list(bow)):
        # Each connected path becomes one continuous section with a closed profile.
        while edges:
            path = list(edges.pop())
            for _ in range(2):
                path.reverse()
                while True:
                    match = next((edge for edge in edges if path[-1] in edge), None)
                    if not match:
                        break
                    edges.remove(match)
                    path.append(match[1] if match[0] == path[-1] else match[0])
            closed = path[0] == path[-1]
            if closed:
                path.pop()
            if len(path) < 2:
                continue
            spline = curve.splines.new("POLY")
            spline.points.add(len(path) - 1)
            spline.use_cyclic_u = closed
            for point, position in zip(spline.points, path):
                point.co = (*position, 1)
    obj = bpy.data.objects.new("Canopy frame", curve)
    bpy.context.collection.objects.link(obj)
    obj.parent = body
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    return obj


def cockpit(body, facing, jet):
    """An opaque recessed tub under the glazing plus a seat and helmet at game scale."""
    mesh = body.data
    glass = [f for f in mesh.polygons if "canopy" in mesh.materials[f.material_index].name.lower()]
    points = {i: mesh.vertices[i].co for face in glass for i in face.vertices}
    ceiling = max(v.z for v in points.values())
    station = {"f16c": 3.16, "fa18c": 3.34, "f15c": 4.25, "f5e": 2.03,
               "jas39c": 2.85, "mig29a": 3.37, "su27s": 5.03, "m2000c": 2.92}[jet]
    rim = set()
    for face in glass:
        rim.symmetric_difference_update(face.edge_keys)
    edge_indices = {i for pair in rim for i in pair}
    cabin = bmesh.new()
    dark = (.019, .023, .028, 1)
    paint = cabin.loops.layers.color.new("Interior")
    vertices = {}
    for i, v in points.items():
        depth = 0 if i in edge_indices else max(0, v.z - ceiling + .50)
        vertices[i] = cabin.verts.new((v.x, v.y, v.z - depth))
    for face in glass:
        panel = cabin.faces.new([vertices[i] for i in face.vertices])
        for loop in panel.loops:
            loop[paint] = dark

    def cushion(offset, down, axes, colour):
        result = bmesh.ops.create_uvsphere(cabin, u_segments=12, v_segments=8, radius=1.)
        for v in result["verts"]:
            v.co = Vector((v.co.x * axes[0], v.co.y * axes[1] - facing * (station + offset),
                           v.co.z * axes[2] + ceiling - down))
            for loop in v.link_loops:
                loop[paint] = colour
                loop.face.smooth = True

    cushion(-.26, .43, (.245, .14, .32), (.14, .15, .135, 1))
    cushion(0, .48, (.25, .18, .15), (.18, .21, .16, 1))
    cushion(0, .265, (.146, .163, .164), (.61, .62, .6, 1))
    cushion(.094, .249, (.142, .096, .091), (.055, .077, .087, 1))
    cabin_mesh = bpy.data.meshes.new("Cockpit")
    cabin.to_mesh(cabin_mesh)
    cabin.free()
    obj = bpy.data.objects.new("Cockpit", cabin_mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = body


def aerial(body, facing, station, trim):
    y = -station * facing
    hit, point, _, _ = body.ray_cast(Vector((0, y, 5)), Vector((0, 0, -1)))
    if not hit:
        return
    verts = [(x, y + dy * facing, point.z + dz) for x in (-.014, .014)
             for dy, dz in [(-.14, -.04), (.11, -.04), (.13, .21), (.045, .24)]]
    mesh = bpy.data.meshes.new("Blade aerial")
    faces = [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, i+4, (i+1)%4+4, (i+1)%4) for i in range(4)]
    mesh.from_pydata(verts, [], [face[::-1] if facing == 1 else face for face in faces])
    obj = bpy.data.objects.new("Blade aerial", mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = body
    mesh.materials.append(trim)


def finish(jet):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    target = Path("public/F16_Clean.glb") if jet == "f16c" else Path(f"public/aircraft/{jet}.glb")
    bpy.ops.import_scene.gltf(filepath=str(target.resolve()), merge_vertices=True)
    image = bpy.data.images.load(str((OUTPUT / f"{jet}.jpg").resolve()))
    facing = -1 if jet == "fa18c" else 1
    body = None
    for obj in list(bpy.context.scene.objects):
        if obj.name.startswith(("REF ", "Canopy frame", "Blade aerial", "Cockpit")):
            bpy.data.objects.remove(obj, do_unlink=True)
        elif obj.type == "MESH":
            surface(obj, *SCHEMES[jet][:2], facing, image)
            if any("canopy" in m.name.lower() for m in obj.data.materials):
                body = obj
    trim = bpy.data.materials.new("Window trim")
    trim.diffuse_color = (.085, .099, .105, 1)
    bow, antenna = STATIONS[jet]
    frame = framing(body, facing, bow)
    frame.data.materials.append(trim)
    aerial(body, facing, antenna, trim)
    cockpit(body, facing, jet)
    bpy.ops.export_scene.gltf(filepath=str(target.resolve()), export_format="GLB", export_image_format="AUTO",
                              export_animations=False, export_yup=True)
    print("FINISHED", jet, target.stat().st_size, "bytes")


for name in SCHEMES:
    finish(name)
