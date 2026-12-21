import bpy,bmesh,math,os,json
from mathutils import Vector
from pathlib import Path
D=Path.cwd()/'artifacts/studio'
bpy.ops.wm.read_factory_settings(use_empty=True)
jets={}
for path in sorted((D/'original').glob('*.glb')):
    jet=path.stem
    col=bpy.data.collections.new(jet)
    bpy.context.scene.collection.children.link(col)
    bpy.ops.import_scene.gltf(filepath=str(path),merge_vertices=True)
    objs=list(bpy.context.selected_objects)
    jets[jet]=objs
    for o in objs:
        for c in list(o.users_collection):c.objects.unlink(o)
        col.objects.link(o)
        if o.type!='MESH':continue
        print('OBJ',jet,o.name,len(o.data.vertices),[m.name for m in o.data.materials],tuple(round(x,2) for x in o.dimensions))
        o.data.name=o.name if 'exhaust' not in o.data.name.lower() else o.data.name
        if o.data.has_custom_normals:
            bpy.context.view_layer.objects.active=o
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.wm.save_as_mainfile(filepath=str(D/'base.blend'),compress=True)
