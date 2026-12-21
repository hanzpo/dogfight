import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
cuts={"f5e":[('near',(.768,2.528,.06),(.887,2.55,.06))],"f15c":[('tail',(5.81,5.068,-.239),(6.13,5.137,-.25)),('root',(1.932,4.23,-.005),(2.032,4.252,-.009))]}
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
