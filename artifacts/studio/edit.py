from pathlib import Path
import bpy,bmesh,math,json
from mathutils import Vector
from collections import Counter
D=Path.cwd()/'artifacts/studio'
bpy.ops.wm.open_mainfile(filepath=str(D/'repair.blend'))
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
def edit(o):
 global bm,mesh
 mesh=o.data
 bm=bmesh.new()
 bm.from_mesh(mesh)
 bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001)
 bm.normal_update()
def apply():
 bm.normal_update()
 bm.to_mesh(mesh)
 mesh.update()
 bm.free()
def holes():
 bmesh.ops.holes_fill(bm,edges=[a for a in bm.edges if a.is_boundary],sides=5)
def slot(name,rgb,metal,rough):
 mat=bpy.data.materials.get(name)
 if not mat:
  mat=bpy.data.materials.new(name)
  mat.use_nodes=True
  mat.diffuse_color=(*rgb,1)
  n=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
  n.inputs['Base Color'].default_value=(*rgb,1)
  n.inputs['Metallic'].default_value=metal
  n.inputs['Roughness'].default_value=rough
 if mesh.materials.find(name)<0:mesh.materials.append(mat)
 return mesh.materials.find(name)
def selectmat(index,start,stop):
 return [f for f in bm.faces if f.material_index==index and start< s*f.calc_center_median().y<stop]
def panels(i,y1,y2,gap,depth,style=0):
 fs=selectmat(i,y1,y2)
 bmesh.ops.join_triangles(bm,faces=fs,angle_face_threshold=.065,angle_shape_threshold=.95,cmp_materials=True)
 fs=[f for f in selectmat(i,y1,y2) if len(f.verts)==4 and min(ed.calc_length() for ed in f.edges)>gap*3 and abs(f.normal.y)<.64]
 print(jet,y1,len(fs))
 if not fs:return
 if style==1:
  fs=[f for f in fs if f.calc_center_median().z>-.2 or abs(f.normal.z)<.95]
 r=bmesh.ops.inset_individual(bm,faces=fs,thickness=gap,depth=depth,use_even_offset=True)
 for f in r['faces']:
  f.material_index=dark
  f.smooth=False
 for f in fs:
  f.smooth=False
  f.material_index=plate
 if style==2:
  r=bmesh.ops.inset_individual(bm,faces=fs,thickness=.021,depth=.009,use_even_offset=True)
  for f in r['faces']:f.material_index=edgeMetal
def hot():
 global dark,plate,edgeMetal
 edit(e)
 dark=slot("Burnished grooves",(.027,.023,.023),.53,.56)
 plate=slot("Heat stained titanium",(.185,.144,.114),.77,.38)
 edgeMetal=slot("Pale steel",(.31,.291,.263),.73,.33)
def lip(i,a,b):
 for f in selectmat(i,a,b):
  if f.normal.y*s>.5:
   f.material_index=edgeMetal;f.smooth=False
def moveRing(ys,rad,delta):
 for v in bm.verts:
  x,y,z=xyz(v)
  if abs(y-ys)>.002:continue
  c=Vector((math.copysign(rad[0],x),v.co.y,rad[1]))
  if abs((v.co-c).length-rad[2])<.005:v.co+=(v.co-c).normalized()*delta

pick('su27s');edit(body)
def cut(p,n,pred):
 fs=[f for f in bm.faces if f.material_index==0 and pred(f)]
 bmesh.ops.bisect_plane(bm,geom=fs+list({e for f in fs for e in f.edges})+list({v for f in fs for v in f.verts}),plane_co=p,plane_no=n,dist=.00004)
def onfin(f):
 x,y,z=f.calc_center_median()
 return 1.92<abs(x)<2.6 and y>3.9 and max(v.co.z for v in f.verts)>.43
for z in [.49,.72,1.22,2.52,3.135]:
 cut((0,0,z),(0,0,1),onfin)
def mid(f):return onfin(f) and .49<f.calc_center_median().z<3.135
for shift in [0,.019,-.019]:
 cut((0,7.154+shift,0),(0,1,-.04),mid)
bm.normal_update()
for v in bm.verts:
 x,y,z=xyz(v)
 if 1.92<abs(x)<2.6 and y>3.9 and z>.43:
  axis=2.255+.022*z
  extra=.77 if z<.52 else 1.05 if z<.81 else .83 if z<1.25 else .64 if z<2.7 else .52 if z<3.3 else .32
  q=abs(x)-axis
  width=q*(1+extra)
  if abs(y-7.154-.04*z)<.001 and z<3.134 and z>.51:width-=math.copysign(.008,q)
  v.co.x=math.copysign(axis+width-.034*max(0,1-(z-.52)/1.4),x)
for f in bm.faces:
 x,y,z=f.calc_center_median()
 if mid(f) and abs(y-7.154-.04*z)<.019:f.smooth=False
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
apply()
save('fin')

