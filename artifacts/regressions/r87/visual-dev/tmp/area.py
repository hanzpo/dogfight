import bpy
from mathutils import Vector
for jet in ("f16c","f15c","fa18c","f5e","mig29a","su27s"):
 group=bpy.data.collections[jet]
 group.hide_viewport=False;bpy.context.view_layer.update()
 for ob in group.all_objects:
  if not ob.name.startswith(('Flap','Aileron')) or ob.location.x<0:continue
  a=Vector(ob['hingeAxis']).normalized()
  chord=Vector((-a.y,a.x,0)).normalized()
  behind=total=0
  for tri in ob.data.loop_triangles:
   p=ob.data.vertices[tri.vertices[0]].co;q=ob.data.vertices[tri.vertices[1]].co;r=ob.data.vertices[tri.vertices[2]].co
   total+=max(0,(q-p).cross(r-p).z)
   pts=[]
   for m,n in [(p,q),(q,r),(r,p)]:
    x,y=m.dot(chord),n.dot(chord)
    if x>=0:pts.append(m)
    if x*y<0:pts.append(m.lerp(n,x/(x-y)))
   if len(pts)>2:
    behind+=sum(max(0,(pts[i]-pts[0]).cross(pts[i+1]-pts[0]).z)for i in range(1,len(pts)-1))
  print(jet,ob.name,round(behind,4),round(total,4))

