import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
body=next(o for o in groups['f5e'].all_objects if o.name.startswith("Airframe"))
bm=bmesh.new();bm.from_mesh(body.data);bm.normal_update()
for s in [-1,1]:
 print("side",s)
 for f in bm.faces:
  if all(abs(v.co.x*s-2.189)<.00001 for v in f.verts):print(f.index, tuple(round(v,4)for v in f.calc_center_median())," ".join(str(v.index) for v in f.verts))
 
