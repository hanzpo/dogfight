import bpy,bmesh
from mathutils import Vector, Matrix
from pathlib import Path
from collections import defaultdict
from math import radians
src=Path('tools/models/studio/audit.py').read_text().split("scene = bpy.context.scene")[0]
src=src.replace("crossings += 1", """crossings += 1
                if crossings<2:
                    print(obj.name,'XXX',i,j,'|',*[tuple(round(t,5) for t in v.co)for v in list(a.verts)+list(b.verts)])""")
src=src.replace("if crossings or bad_edges or slivers:","if crossings or bad_edges or slivers:").replace('raise ValueError(f"{obj.name} has {crossings}', 'print(f"{obj.name} has {crossings}').replace('raise ValueError(f"{obj.name} face', 'print(f"{obj.name} face')
exec(src)
def run(group):
 group.hide_viewport=False
 bpy.context.view_layer.update()
 parts=[]
 for obj in group.all_objects:
  if obj.type=='MESH' and obj.name.startswith(("Airframe","Flaperon_","Flap_","Aileron_","Stabilator_")):
   try:audit(obj,parts)
   except Exception as e:print('ERR',obj.name,e)
 body=max(parts,key=lambda p:len(p.triangles))
 moving=[p for p in parts if p.obj.name.startswith(("Flaperon_","Flap_","Aileron_"))]
 fixed=[p for p in parts if p!=body and p not in moving]
 world=group.name
 limits={"f15c":[(-30,0),(-20,20)],"f16c":[(-20,23)],"fa18c":[(-45,0),(-42,25)],"f5e":[(-20,0),(-21.5,21.5)],"mig29a":[(-25,0),(-20,20)],"su27s":[(-34,22)]}
 for p in moving:
  obj=p.obj
  if obj.name!="Flap_R":continue
  s,stop=limits[world][int(obj.name.startswith("Aileron"))]
  axis=Vector(obj["hingeAxis"]).normalized()
  chord=Vector((-axis.y,axis.x,0)).normalized()
  root=obj.matrix_world.translation
  blade=p.clipped(lambda v:(v-root).dot(chord)-.035)
  hits=defaultdict(list)
  report={}
  for step in range(int(s*2),int(stop*2)+1):
   angle=step/2
   rot=Matrix.Rotation(radians(angle),3,axis)
   pose=p.moved(root,rot,root)
   if not pose.tree.overlap(body.tree):hits["detached"].append(angle)
   for other in fixed+[body]+[j for j in moving if j is not p]:
    check=blade.moved(root,rot,root) if other is body else pose
    crosses=check.tree.overlap(other.tree)
    if not crosses:continue
    key=(other.obj.name,other.index)
    if key not in report: print("CONTACT",key, "range", [tuple(round(fn(v[i] for v in other.vertices),4)for i in range(3))for fn in (min,max)], "d",tuple(round(fn((v-root).dot(chord) for v in other.vertices),4)for fn in(min,max)))
    hits[key].append(angle)
    if key not in report:
     i,j=crosses[0]
     report[key]=tuple(round(q,3) for q in sum((other.vertices[k] for k in other.triangles[j]),Vector())/3)
  if hits or obj.name.split('.')[0].endswith("_R"):print(world,obj.name, {k:(min(v),max(v),len(v),report.get(k)) for k,v in hits.items()})
for name in ("fa18c",):run(bpy.data.collections[name])

