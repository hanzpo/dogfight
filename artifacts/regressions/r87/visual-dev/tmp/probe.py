import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
# Inboard, outboard hinge endpoints in Blender, from registered drawings.
cuts={
 'f16c': [('Flaperon',(1.51,2.632,-.026),(4.67,2.932,-.056))],
 'f15c': [('Flap',(2.08,4.423,-.021),(4.044,4.463,-.124)),('Aileron',(4.086,4.664,-.123),(5.793,4.94,-.219))],
 'f5e': [('Flap',(.871,2.577,.06),(2.181,2.672,.06))],
 'mig29a': [('Flap',(1.932,3.574,-.011),(4.052,4.121,-.10)),('Aileron',(4.095,4.158,-.103),(5.493,4.545,-.119))],
 'su27s': [('Flaperon',(2.397,3.874,.336),(5.474,5.128,.104))],
 'fa18c': [('Flap',(1.554,-3.325,.195),(3.706,-3.62,.082))]
}

from mathutils.bvhtree import BVHTree
for jet,spec in cuts.items():
 group=groups[jet];group.hide_viewport=False;bpy.context.view_layer.update()
 body=next(x for x in group.all_objects if x.name.startswith("Airframe"))
 bm=bmesh.new();bm.from_mesh(body.data)
 tree=BVHTree.FromBMesh(bm)
 for name,start,end in spec:
  print(jet,name)
  for k in [0,.05,.2,.4,.6,.8,.95,1]:
   x,y,z=Vector(start).lerp(Vector(end),k)
   def profile(y):
    a=tree.ray_cast(Vector((x,y,z+.3)),Vector((0,0,-1)),.6)[0]
    b=tree.ray_cast(Vector((x,y,z-.3)),Vector((0,0,1)),.6)[0]
    if a is None or b is None:return ('-','-')
    return ((a.z+b.z)/2,a.z-b.z)
   middle,t=profile(y)
   if middle=='-':print(' none', round(x,3));continue
   last=y
   while profile(last)[0]!='-' and abs(last-y)<2:last+= -.005 if jet=='fa18c' else .005
   print(f" x={x:.3f} y={y:.3f} z={middle:.4f} ({(middle-z)*1000:+.1f} mm), th={t*1000:.1f}, TE={last:.3f} chord={abs(last-y):.3f}")
 bm.free()
