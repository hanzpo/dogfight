import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
group=groups['fa18c'];group.hide_viewport=False;bpy.context.view_layer.update()
body=next(o for o in group.all_objects if o.name.startswith("Airframe"))
for s in [-1,1]:
 for x in [1.837,3.142]:
  vs=[v for v in body.data.vertices if abs(v.co.x*s-x)<.049 and -3.75<v.co.y<-2.81 and -.15<v.co.z<.23]
  print(x,s,len(vs),'indices',min(v.index for v in vs),max(v.index for v in vs))
  print(' '.join(str((v.index,*[round(c,3)for c in v.co]))for v in vs[::4]))
 
