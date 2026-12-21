import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
for jet in planes:
 c=groups[jet];c.hide_viewport=False;bpy.context.view_layer.update()
 body=next(x for x in c.all_objects if x.name.startswith("Airframe"))
 print(jet,body.data.has_custom_normals, len(body.data.polygons),sum(f.use_smooth for f in body.data.polygons),"attrs",list(body.data.attributes.keys()), [u.name for u in body.data.uv_layers], "world", [tuple(round(v,4)for v in r)for r in body.matrix_world][:3])
 bm=bmesh.new();bm.from_mesh(body.data)
 print("nm",sum(not e.is_manifold for e in bm.edges),"flat",sum(not e.smooth for e in bm.edges), "ngons",sum(len(f.verts)>3 for f in bm.faces))
 for part in c.all_objects:
  if part.name.startswith(("Flap_R","Aileron_R")):
   print(part.name,part.location[:],list(part.get("hingeAxis",[])),part.data.has_custom_normals)
 
