import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')

from mathutils.bvhtree import BVHTree
from math import radians
from collections import defaultdict
from itertools import chain
# Paired cuts at the original wing's sculpted creases. L/R use the same locations.
# Model X out, Y aft, Z up except Hornet.
cuts={
 'f16c': [('Flaperon',(1.67,2.786,-.028),(4.51223,3.096,-.062),.006,.006,.005)],
 'f15c': [('Flap',(2.032,4.25237,-.006),(3.98,4.67284,-.117),.008,.005,.001),
          ('Aileron',(3.98,4.67284,-.117),(6.043,5.1181,-.256),.005,.007,.000)],
 'f5e': [('Flap',(.804,2.54275,.060),(2.189,2.6695,.060),.004,.004,.000)],
 'mig29a': [('Flap',(2.16,3.47825,-.025),(4.08,4.13075,-.091),.011,.005,.004),
            ('Aileron',(4.08,4.13075,-.091),(5.54,4.62692,-.129),.005,.011,.003)],
 'su27s': [('Flaperon',(2.45,3.95861,.333),(5.43,5.20399,.112),.012,.012,.009)],
}
def reveal(bm):
 for group in (bm.verts,bm.edges,bm.faces):
  group.ensure_lookup_table()
  group.index_update()
 bm.normal_update()

def patch(bm,edges):
 # Orient run by the other face of each boundary edge.
 directions=[]
 for e in edges:
  i=e.link_loops[0];directions.append((i.link_loop_next.vert,i.vert))
 run=dict(directions)
 assert len(run)==len(directions) and len(set(run.values()))==len(directions),(len(run),len(directions))
 for v in run:
  if v not in run.values():break
 else:raise AssertionError('closed contour')
 line=[v]
 while v in run:
  v=run.pop(v)
  line.append(v)
 assert not run, ("extra contours",len(run), [(tuple(v.co),tuple(u.co)) for v,u in list(run.items())[:5]])
 return line

def closeRim(bm, side, start, end):
 reveal(bm)
 ends=[[],[]]; span=[]
 for e in bm.edges:
  if not e.is_boundary or e.verts[0].co.x*side<=0: continue
  if all(abs(v.co.x*side-start)<.001 for v in e.verts):ends[0].append(e)
  elif all(abs(v.co.x*side-end)<.001 for v in e.verts):ends[1].append(e)
  else:span.append(e)

 assert ends[0] and (end==2.189 or ends[1]) and span,(start,end,list(map(len,ends)),[(round(v.co.x,8),round(v.co.y,5)) for v in bm.verts if v.is_boundary and min(abs(abs(v.co.x)-x) for x in (start,end))<.004][:12])
 for e in (*ends[0], *ends[1], *span):
  e.smooth=False
 # Keep the neighbouring top paint through the thickness, away from national marks
 # on the underside. The rib's longitudinal and spanwise projections follow the cut.
 uv=bm.loops.layers.uv.active
 top=max((loop for e in span for loop in e.link_loops),key=lambda l:l.face.normal.z)
 swatch=top[uv].uv.copy()
 def panel(rim):
  centre=bm.verts.new(sum((v.co for v in rim),Vector())/len(rim))
  for i,v in enumerate(rim):
   f=bm.faces.new([rim[i-1],v,centre]);f.smooth=False;f.material_index=0
   for loop in f.loops:
    p=loop.vert.co-centre.co
    loop[uv].uv=swatch+Vector((.004*(p.x+p.y),.004*p.z))
 a,b=map(lambda e:patch(bm,e) if len(e)>1 else [],ends)
 panel(a)
 if b:panel(b)
 # Bridge the rails station by station; each local cove section keeps its original thickness.
 lines=defaultdict(list)
 for edge in span:
  i=edge.link_loops[0]
  lines[i.link_loop_next.vert]=i.vert
 startPoints=[v for v in lines if v not in lines.values()]
 rails=[]
 for v in startPoints:
  run=[v]
  while v in lines:
   v=lines.pop(v);run.append(v)
  rails.append(run)
 assert len(rails)==2 and not lines,(len(rails),len(lines))
 ra,rb=rails;rb.reverse()
 def tri(v1,v2,v3):
  f=bm.faces.new([v1,v2,v3]);f.smooth=False;f.material_index=0
  for loop in f.loops:
   p=loop.vert.co
   loop[uv].uv=swatch+Vector((.002*p.x,.002*p.z))
 while len(ra)>1 or len(rb)>1:
  if len(rb)==1 or len(ra)>1 and (ra[1].co-rb[0].co).length<=(rb[1].co-ra[0].co).length:
   tri(ra[0],ra[1],rb[0]);ra.pop(0)
  else:
   tri(rb[1],rb[0],ra[0]);rb.pop(0)
 for e in chain(ends[0],ends[1],span):assert e.is_contiguous
 reveal(bm)
 return (a,b,set(v for e in span for v in e.verts))

def matchFace(f,side,start,end):
 a,b,c=start;d,e,g=end
 x,y,z=f.calc_center_median();x*=side
 return a+.00001<=x<=d-.00001 and y>=b+(e-b)*(x-a)/(d-a) and abs(z-c-(g-c)*(x-a)/(d-a))<.135 and y<b+2.25 and all(abs(v.co.z)<.78 for v in f.verts)

def score(bm, side, a, b, swath):
 # Bisect along a straight pencil line. Restrict the selection to the old wing.
 a=Vector((a[0]*side,a[1],0));b=Vector((b[0]*side,b[1],0))
 direction=(b-a).normalized()
 normal=direction.cross(Vector((0,0,1))).normalized()
 fs=[f for f in bm.faces if swath(*[q*side if i==0 else q for i,q in enumerate(f.calc_center_median())])]
 edges={e for f in fs for e in f.edges}
 vertices={v for e in edges for v in e.verts}
 bmesh.ops.bisect_plane(bm,geom=fs+list(edges)+list(vertices),dist=.00001,plane_co=a,plane_no=normal)
 reveal(bm)
def scribe(bm,jet,side):
 if jet=='f16c':
  score(bm,side,(1.67,2.786),(4.51223,3.096),lambda x,y,z:1.66<x<4.514 and 2.48<y<3.44 and -.15<z<.16)
 if jet=='f5e':
  # Carry the existing aft spar seam to the fuselage.
  score(bm,side,(.804,2.54275),(1.14,2.5735),lambda x,y,z:.78<x<1.14 and 2.0<y<3.36 and -.1<z<.2)
  score(bm,side,(.804,1.9),(.804,3.4),lambda x,y,z:.75<x<1.14 and 2.30<y<3.4 and -.15<z<.28)
 if jet=='f15c':
  score(bm,side,(2.032,4.25237),(2.16,4.28),lambda x,y,z:1.82<x<2.16 and 3.7<y<5.45 and -.23<z<.22)
  score(bm,side,(2.032,4.),(2.032,5.6),lambda x,y,z:1.82<x<2.16 and 3.85<y<5.45 and -.23<z<.22)
  score(bm,side,(5.82,5.07),(6.043,5.1181),lambda x,y,z:5.82<x<6.52 and 4.55<y<5.72 and -.39<z<-.16)
  score(bm,side,(6.043,4.98),(6.043,5.54),lambda x,y,z:5.82<x<6.52 and 4.63<y<5.75 and -.39<z<-.16)
 if jet=='mig29a':
  score(bm,side,(2.16,3.47825),(4.08,4.13075),lambda x,y,z:2.16<x<5.54 and 3.22<y<4.99 and -.26<z<.10)
 if jet=='su27s':
  # The seam runs through a fixed tip beyond the actual flaperon.
  score(bm,side,(2.45,3.95861),(5.43,5.20399),lambda x,y,z:2.29<x<7.09 and 3.3<y<6.3 and -.18<z<.515)
  score(bm,side,(2.45,3.5),(2.45,5.2),lambda x,y,z:2.25<x<3.03 and 3.5<y<5.3 and .12<z<.45)
  score(bm,side,(5.43,4.83),(5.43,6.0),lambda x,y,z:4.66<x<7.05 and 4.7<y<6.6 and -.19<z<.30)

def hornet(group,bm,body):
 # The inboard flap is slotted. Place the real pivot below the skin, and move the
 # aft half of each of the existing four hinges with its flap.
 remove=[]
 for side,inner,outer in [(-1,3232,3286),(1,3494,3548)]:
  ob=next(o for o in group.all_objects if o.name.startswith("Flap_") and o.location.x*side>0)
  axis=Vector((-1.,.13708*side,.05235*side))
  ob['hingeAxis']=list(axis)
  pivot=Vector((side*2.60,-3.4864,.049))
  local=bmesh.new();local.from_mesh(ob.data)
  for v in local.verts:v.co+=ob.location-pivot
  for first,x in [(inner,1.837),(outer,3.142)]:
   pier=pivot+axis*((2.6-x)*side)
   # fixed fairing ends just below the hinge line
   for i in range(28,35):
    v=bm.verts[first+i]
    v.co.y=pier.y+.036
    v.co.z=min(v.co.z,pier.z+.057)
   for i in range(35,42):
    v=bm.verts[first+i]
    v.co.y=pier.y-.009
    v.co.z=pier.z+.007+.7*(v.co.z-(.139 if x<2 else .085))
   # little links on the rotating side
   arm=[(-.016,.015),(-.004,-.019),(.037,-.008),(.132,.058),(.110,.077),(.002,.074)]
   old=[bm.verts[first+i] for i in range(42,54)]
   remove.extend(old)
   dup={}
   for i,v in enumerate(old):
    d,z=arm[i%6]
    dup[v]=local.verts.new(Vector((v.co.x,pier.y-d,pier.z+z))-pivot)
   for f in set(f for v in old for f in v.link_faces):
    nf=local.faces.new([dup[v] for v in f.verts]);nf.smooth=False
    for l1,l2 in zip(f.loops,nf.loops):
     l2[local.loops.layers.uv.active].uv=l1[bm.loops.layers.uv.active].uv
  local.normal_update()
  local.to_mesh(ob.data);local.free();ob.data.update()
  ob.location=pivot
 bmesh.ops.delete(bm,geom=remove,context='VERTS')
 bm.normal_update();bm.to_mesh(body.data);body.data.update();bm.free()

def separate(jet):
 group=groups[jet]
 old=group.hide_viewport;group.hide_viewport=False;bpy.context.view_layer.update()
 body=next(o for o in group.all_objects if o.name.startswith("Airframe"))
 bm=bmesh.new();bm.from_mesh(body.data);reveal(bm)
 if jet=='fa18c':
  hornet(group,bm,body);group.hide_viewport=old;return
 sections=cuts[jet]
 for side,label in [(-1,"L"),(1,"R")]:
  scribe(bm,jet,side)
  moving=set()
  for name,start,end,inner,outer,back in sections:
   seg=[f for f in bm.faces if matchFace(f,side,start,end)]
   if jet=='f5e':
    seg += [f for f in bm.faces if all(abs(v.co.x*side-2.189)<1e-5 for v in f.verts)]
   print(jet,label,name,len(seg))
   assert len(seg)>12
   moving.update(seg)
   keep={f.index for f in seg}
   new=bm.copy();reveal(new)
   bmesh.ops.delete(new,geom=[f for f in new.faces if f.index not in keep],context='FACES')
   aa=Vector(start);bb=Vector(end)
   aa.x*=side;bb.x*=side
   axis=(bb-aa)*side;axis/=axis.x
   pivot=(aa+bb)/2
   pivot.y+=back
   first,last,hinge=closeRim(new,side,start[0],end[0])
   for v in new.verts:
    t=(side*v.co.x-start[0])/(end[0]-start[0])
    inset=inner*(1-t)-outer*t
    v.co+=inset*axis*side
    if v in hinge:
     v.co.y-=.007
     mid=pivot.z+axis.z*(v.co.x-pivot.x)
     v.co.z=mid+.85*(v.co.z-mid)
    v.co-=pivot
   reveal(new)
   obName=name+'_'+label
   md=bpy.data.meshes.new(obName);md.materials.append(body.data.materials[0])
   new.to_mesh(md);new.free();md.update()
   ob=bpy.data.objects.new(obName,md);group.objects.link(ob)
   ob.parent=body.parent;ob.location=pivot
   ob['hingeAxis']=list(axis)
   if jet=='fa18c':raise Exception("must preserve existing panels")
  bmesh.ops.delete(bm,geom=list(moving),context='FACES')
  closeRim(bm,side,sections[0][1][0],sections[-1][2][0])
 # Bisections split shared edges on adjacent fixed facets. Explicitly triangulate
 # those facets across the split to avoid importer-dependent sliver diagonals.
 flat=lambda v: min(((loop.link_loop_next.vert.co-v.co).cross(loop.link_loop_prev.vert.co-v.co).length/max(.00001,(loop.link_loop_next.vert.co-loop.link_loop_prev.vert.co).length) for loop in v.link_loops),default=1)
 rev=[f for f in bm.faces if len(f.verts)>=4 and any((l.link_loop_next.vert.co-l.vert.co).cross(l.link_loop_prev.vert.co-l.vert.co).length<2e-6*(l.link_loop_next.vert.co-l.link_loop_prev.vert.co).length for l in f.loops)]
 if rev:bmesh.ops.triangulate(bm,faces=rev,quad_method="BEAUTY",ngon_method="BEAUTY")
 bm.to_mesh(body.data);body.data.update();bm.free()
 group.hide_viewport=old

for jet in planes:separate(jet)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'tmp/working.blend'),compress=True,relative_remap=False)

