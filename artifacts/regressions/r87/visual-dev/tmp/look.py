import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
for c in groups:
 print(c.name,len(c.all_objects), c.hide_viewport)
 if c.name in planes:
  for obj in c.all_objects:
   if obj.type=='MESH' and (any(x in obj.name.lower() for x in ("wing","ailero","flap","slat","flaper","hinge","elevon","main","body","fuselage","airframe")) or len(obj.data.vertices)>500):
    print(' ',obj.name, len(obj.data.vertices), tuple(round(x,2) for x in obj.location), tuple(round(x,2) for x in obj.dimensions), [s.name for s in obj.material_slots][:3])
 
