import bpy,bmesh
from mathutils import Vector, Matrix
from pathlib import Path
from collections import defaultdict
from math import radians
exec(Path('tools/models/studio/audit.py').read_text().split("scene = bpy.context.scene")[0])
def run(group):
 group.hide_viewport=False
 bpy.context.view_layer.update()
 parts=[]
 for obj in group.all_objects:
  if obj.type=='MESH' and obj.name.startswith(("Airframe","Flaperon_","Flap_","Aileron_","Stabilator_")):
   audit(obj,parts)
 body=max(parts,key=lambda p:len(p.triangles))
 moving=[p for p in parts if p.obj.name.startswith(("Flaperon_","Flap_","Aileron_"))]
 fixed=[p for p in parts if p is not body and p not in moving]
 world=group.name
 limits={"f15c":[(-30,0),(-20,20)],"f16c":[(-20,23)],"fa18c":[(-45,0),(-42,25)],"f5e":[(-20,0),(-22,22)],"mig29a":[(-25,0),(-20,20)],"su27s":[(-34,22)]}
 sweeps=defaultdict(list)
 for obj in {p.obj for p in moving}:
  s,stop=limits[world][int(obj.name.startswith("Aileron"))]
  members=[p for p in moving if p.obj==obj]
  primary=max(members,key=lambda m: max(v.x for v in m.vertices)-min(v.x for v in m.vertices))
  axis=Vector(obj["hingeAxis"]).normalized()
  chord=Vector((-axis.y,axis.x,0)).normalized()
  root=obj.matrix_world.translation
  blade=primary.clipped(lambda v:(v-root).dot(chord)-.035)
  hits=defaultdict(list)
  report={}
  for step in range(int(s*2),int(stop*2)+1):
   angle=step/2
   rot=Matrix.Rotation(radians(angle),3,axis)
   posed=[p.moved(root,rot,root) for p in members]
   if len(posed)>1:
    links=[q for q in posed if max(v.x for v in q.vertices)-min(v.x for v in q.vertices)<.2]
    foil=next(p for p in posed if p not in links)
    for link in links:
     if not link.tree.overlap(foil.tree) or not any(link.tree.overlap(o.tree) for o in fixed):hits['detached'].append(angle)
   elif not posed[0].tree.overlap(body.tree):hits["detached"].append(angle)
   for other in fixed+[body]:
    check=blade.moved(root,rot,root) if other.obj.name.startswith("Airframe") else posed[0]
    if not check.tree.overlap(other.tree):continue
    hits[other.obj.name].append(angle)
   sweeps[obj].append((angle,posed))
  if hits or obj.name.split('.')[0].endswith("_R"):print(world,obj.name, {k:(min(v),max(v),len(v)) for k,v in hits.items()})
 for a in sweeps:
  for b in sweeps:
   if a==b or a.name>=b.name or a.location.x*b.location.x<0:continue
   collisions=[]
   for ang1,g1 in sweeps[a]:
    for ang2,g2 in sweeps[b]:
     if any(j.tree.overlap(k.tree)for j in g1 for k in g2):
      collisions.append((ang1,ang2))
   if collisions:print("pairs",world,a.name,b.name,len(collisions),collisions[:4],collisions[-1])
for name in ("f16c","f15c","fa18c","f5e","mig29a","su27s"):run(bpy.data.collections[name])

