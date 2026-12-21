import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
import json
for jet in planes:
 group=groups[jet];group.hide_viewport=False;bpy.context.view_layer.update()
 body=next(x for x in group.all_objects if x.name.startswith("Airframe"))
 print(jet,[o.name for o in group.all_objects])
 print("guides",[(o.name,o.data.size[:] if o.type=="EMPTY" else str(o.type)) for o in groups['REF '+jet].all_objects])
 bm=bmesh.new();bm.from_mesh(body.data);bm.verts.ensure_lookup_table()
 Q=set(bm.verts); islands=[]
 while Q:
  v=Q.pop();stack=[v];seg={v}
  while stack:
   w=stack.pop()
   for e in w.link_edges:
    other=e.other_vert(w)
    if other in Q:Q.remove(other); seg.add(other);stack.append(other)
  islands.append(seg)
 R=[]
 for seg in sorted(islands,key=lambda s:-len(s)):
  lo=[min(v.co[i] for v in seg) for i in range(3)]
  hi=[max(v.co[i] for v in seg) for i in range(3)]
  if hi[0] < 1.5:continue
  pts=sorted([(v.index,*[round(q,5) for q in v.co])for v in seg])
  fs={f for v in seg for f in v.link_faces}
  print(len(pts),pts[0][0],pts[-1][0], [tuple(round(x,3) for x in a) for a in (lo,hi)],{f.material_index for f in fs})
  R.append([pts,[tuple(v.index for v in f.verts) for f in fs]])
 (ROOT/"tmp"/(jet+".json")).write_text(json.dumps(R))
 for ob in group.all_objects:
  if ob.name.startswith(("Flap","Aileron")) and "_R" in ob.name:
   print(ob.name, ob.get('hingeAxis'), ob.location)
   (ROOT/"tmp"/(jet+ob.name+".json")).write_text(json.dumps([[i,*[round(c,4) for c in ob.matrix_world@v.co]] for i,v in enumerate(ob.data.vertices)]))
 bm.free()
