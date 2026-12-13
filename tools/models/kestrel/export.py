"""Export the editable ship in a fresh Blender background session. See README.md."""
from pathlib import Path
import runpy
import sys

import bpy


ROOT = Path(__file__).resolve().parents[3]


def panel_sections():
    # Each moving section has its own local pivot. Strip only the
    # assembled preview transforms, keeping all the individual meshes.
    source = Path(__file__).with_name("deflector.blend")
    with bpy.data.libraries.load(str(source), link=False) as (_, parts):
        parts.collections = ["Deflector", "DeflectorArm", "DeflectorRam"]
    sections = []
    for collection in parts.collections:
        bpy.context.scene.collection.children.link(collection)
        bpy.ops.object.select_all(action="DESELECT")
        for part in collection.objects:
            part.location = (0, 0, 0)
            part.rotation_euler = (0, 0, 0)
            part.select_set(True)
        bpy.context.view_layer.objects.active = collection.objects[0]
        bpy.ops.object.join()
        section = bpy.context.active_object
        section.name = section.data.name = collection.name
        # Park the prototypes below the deck in a raw GLB preview. The
        # runtime renderer takes the geometry from each object once.
        section.location.z = -5
        sections.append(section)
    graph = bpy.data.materials["04 · Enamel"].node_tree
    base = graph.nodes["Principled BSDF"].inputs["Base Color"]
    for link in list(base.links):
        graph.links.remove(link)
    base.default_value = (1, 1, 1, 1)
    return sections


def export():
    ship = bpy.data.collections["Kestrel • 42"]
    destination = ROOT / "public/models/kestrel.glb"
    destination.parent.mkdir(parents=True, exist_ok=True)

    # Join the render meshes in memory only. The source keeps editable assemblies.
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [obj for obj in ship.all_objects if obj.type == "MESH"]
    for obj in meshes:
        obj.hide_set(False)
        obj.select_set(True)
    if len(bpy.context.selected_objects) != len(meshes):
        raise RuntimeError("Make every Kestrel assembly visible and selectable before exporting")
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    shell = bpy.context.active_object
    shell.name = shell.data.name = "Kestrel"

    sections = panel_sections()
    for obj in (shell, *sections):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = shell

    # In glTF, COLOR_0 already multiplies the base colour. Bypass the Blender Mix node.
    steel = bpy.data.materials["01 · Salted steel"].node_tree
    steel.links.new(
        steel.nodes["Sheet"].outputs["Color"],
        steel.nodes["Principled BSDF"].inputs["Base Color"],
    )
    for label in ("02 · Smoke glass", "03 · Lamps"):
        graph = bpy.data.materials[label].node_tree
        base = graph.nodes["Principled BSDF"].inputs["Base Color"]
        for link in list(base.links):
            graph.links.remove(link)
        base.default_value = (1, 1, 1, 1)
    bpy.ops.export_scene.gltf(
        filepath=str(destination),
        use_selection=True,
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_image_format="AUTO",
        export_animations=False,
        export_yup=True,
    )

    # Share the fleet's attribute packing without running its aircraft export loop.
    previous_args = sys.argv
    try:
        sys.argv = [sys.argv[0], "--", "__no_aircraft__"]
        studio = runpy.run_path(str(ROOT / "tools/models/studio/export.py"))
    finally:
        sys.argv = previous_args
    studio["pack_attributes"](destination)
    print("Exported", destination, destination.stat().st_size)


if __name__ == "__main__":
    export()
