from pathlib import Path
import bpy,bmesh,math,json
from mathutils import Vector
from collections import Counter
D=Path.cwd()/'artifacts/studio'
bpy.ops.wm.open_mainfile(filepath=str(D/'master.blend'))
def pick(j):
 global jet,obs,body,s,m,e
 jet=j
 obs=bpy.data.collections[j].objects
 body=next(o for o in obs if o.name.startswith("Airframe"))
 m=body.data
 s=-1 if jet=='fa18c' else 1
 e=next((o for o in obs if o.name.startswith("Exhaust")),body)
def xyz(v):
 x,y,z=v.co
 return x,y*s,z
def save(n):
 bpy.ops.wm.save_as_mainfile(filepath=str(D/(n+".blend")),compress=True)
jets=["f5e","mig29a","jas39c","su27s","f16c","f15c","fa18c","m2000c"]
import sys
sys.path.insert(0,str(Path.cwd()/'tools/models'))
from jetkit import render_views
for j in ['f5e','m2000c','jas39c','su27s']:
 for col in bpy.context.scene.collection.children:
  col.hide_render=col.name!=j
  col.hide_viewport=col.name!=j
 bpy.context.view_layer.update()
 pick(j)
 render_views(body,str(D),j)
