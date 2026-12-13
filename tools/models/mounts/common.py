import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
OUT = ROOT / "public" / "stores" / "mounts"

AIRCRAFT = {
    "f16c": ("F16_Clean.glb", 0),
    "fa18c": ("aircraft/fa18c.glb", 180),
    "f15c": ("aircraft/f15c.glb", 0),
    "mig29a": ("aircraft/mig29a.glb", 0),
    "su27s": ("aircraft/su27s.glb", 0),
    "m2000c": ("aircraft/m2000c.glb", 0),
    "f5e": ("aircraft/f5e.glb", 0),
    "jas39c": ("aircraft/jas39c.glb", 0),
    "j10a": ("aircraft/j10a.glb", 0),
}


def args():
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def body_matrix(yaw_deg):
    """Blender world (left, aft, up) after glTF import, turned by the model yaw, to body axes (right, up, nose)."""
    yaw = Matrix.Rotation(math.radians(yaw_deg), 4, "Z")
    to_body = Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    return to_body @ yaw


def blender_from_body(point):
    """Body (right, up, nose) to Blender world (left, aft, up) for an unturned model."""
    right, up, nose = point
    return Vector((-right, -nose, up))


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before]


def aircraft_tree(aircraft_id):
    """BVH of the aircraft skin in body axes, and the imported objects."""
    file, yaw = AIRCRAFT[aircraft_id]
    objects = import_glb(ROOT / "public" / file)
    to_body = body_matrix(yaw)
    verts, polys = [], []
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type != "MESH" or obj.name.startswith(("Cockpit", "Canopy", "Blade")):
            continue
        mesh = obj.evaluated_get(depsgraph).to_mesh()
        matrix = to_body @ obj.matrix_world
        base = len(verts)
        verts.extend(matrix @ v.co for v in mesh.vertices)
        polys.extend([base + i for i in p.vertices] for p in mesh.polygons)
        obj.evaluated_get(depsgraph).to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys), objects


def cast(tree, origin, direction, distance=40.0):
    hit, normal, _, dist = tree.ray_cast(Vector(origin), Vector(direction).normalized(), distance)
    return hit


def hits_along(tree, origin, direction, distance=40.0):
    """Every surface crossed along a ray."""
    direction = Vector(direction).normalized()
    point, out, travelled = Vector(origin), [], 0.0
    while travelled < distance:
        hit, _, _, dist = tree.ray_cast(point, direction, distance - travelled)
        if hit is None:
            break
        out.append(hit.copy())
        point = hit + direction * 1e-4
        travelled += dist + 1e-4
    return out
