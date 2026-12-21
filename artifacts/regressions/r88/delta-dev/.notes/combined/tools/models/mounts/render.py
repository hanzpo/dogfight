import math

import bpy
from mathutils import Euler, Vector


def setup(resolution=(1200, 800)):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.film_transparent = False
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "OBJECT"
    shading.show_object_outline = True
    shading.show_cavity = False
    scene.display.render_aa = "8"
    world = bpy.data.worlds.new("World")
    world.color = (0.82, 0.84, 0.86)
    scene.world = world
    scene.view_settings.view_transform = "Standard"
    return scene


def bounds(objects):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for obj in objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            point = obj.matrix_world @ Vector(corner)
            lo = Vector(map(min, lo, point))
            hi = Vector(map(max, hi, point))
    return lo, hi


VIEWS = {
    "front": (Euler((math.radians(90), 0, 0)), Vector((0, -1, 0))),
    "side": (Euler((math.radians(90), 0, math.radians(-90))), Vector((-1, 0, 0))),
    "below": (Euler((math.radians(180), 0, math.radians(180))), Vector((0, 0, -1))),
    "top": (Euler((0, 0, math.radians(180))), Vector((0, 0, 1))),
    "three-quarter": (Euler((math.radians(70), 0, math.radians(-135))), None),
    "low-three-quarter": (Euler((math.radians(100), 0, math.radians(-150))), None),
}


def fit(view, lo, hi, margin=1.06):
    rotation, _ = VIEWS[view]
    basis = rotation.to_matrix()
    right, up = basis @ Vector((1, 0, 0)), basis @ Vector((0, 1, 0))
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    width = max(c.dot(right) for c in corners) - min(c.dot(right) for c in corners)
    height = max(c.dot(up) for c in corners) - min(c.dot(up) for c in corners)
    scene = bpy.context.scene
    aspect = scene.render.resolution_x / scene.render.resolution_y
    return max(width, height * aspect) * margin


def shoot(path, view, centre, extent, focus=None, scale=None):
    """Orthographic shot. Blender world: left +X, aft +Y, up +Z, so the nose looks along -Y."""
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    rotation, _ = VIEWS[view]
    cam.rotation_euler = rotation
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = scale or extent * 1.08
    cam_data.clip_start, cam_data.clip_end = 0.01, 200
    target = focus if focus is not None else centre
    back = rotation.to_matrix() @ Vector((0, 0, 1))
    cam.location = target + back * 60
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
