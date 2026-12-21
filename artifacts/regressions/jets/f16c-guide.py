import bpy,bmesh,math,sys,os
from mathutils import Vector,Matrix,Euler
from math import pi,sin,cos
from pathlib import Path
here=Path(__file__).resolve().parent
def choose(key):
    global g,body,glass,rims,nozzles,seat
    for c in bpy.context.scene.collection.children:
        c.hide_viewport=c.hide_render=c.name!=key
    g=bpy.data.collections[key]
    bpy.context.view_layer.update()
    def find(name):return next((o for o in g.all_objects if o.name.startswith(name)),None)
    body=find("Airframe");rims=find("Canopy frame");nozzles=find("Exhaust");seat=find("Cockpit")
def save_as(name):
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(here/(name+'.blend')),compress=True,relative_remap=True)
def bounds(verts):
    return ' '.join("%.3f..%.3f"%(min(v[i] for v in verts),max(v[i] for v in verts)) for i in range(3))
def islands(ob):
    mesh=ob.data
    groups=[set() for v in mesh.vertices]
    for e in mesh.edges:
        a,b=e.vertices;groups[a].add(b);groups[b].add(a)
    # Also include split Blender vertices
    same={}
    for v in mesh.vertices:
        key=tuple(round(x,5) for x in v.co)
        if key in same:
            groups[same[key]].add(v.index);groups[v.index].add(same[key])
        same[key]=v.index
    ind=set(range(len(groups)))
    while ind:
        a=min(ind);bag={a};stack=[a]
        while stack:
            k=stack.pop()
            for n in groups[k]:
                if n not in bag: bag.add(n);stack.append(n)
        ind-=bag;yield sorted(bag)
def list_parts():
    for ob in g.all_objects:
        if ob.type!='MESH':continue
        print(ob.name,tuple(round(c,4) for c in ob.location),tuple(round(c,4) for c in ob.rotation_euler),ob.parent,tuple(ob.scale),[m.name for m in ob.data.materials][:8])
        for i,group in enumerate(islands(ob)):
            m=ob.data
            faces=[face for face in m.polygons if face.vertices[0] in set(group)]
            print(f" {i:2} #{min(group)}-{max(group)} {len(group)}v {len(faces)}f",bounds([ob.matrix_world @ m.vertices[k].co for k in group]),'mat',sorted(set(f.material_index for f in faces))[:5],'smooth',sum(1 for f in faces if f.use_smooth))
choose("f16c")

c=bpy.data.collections.new("REF f16c")
bpy.context.scene.collection.children.link(c)
c.hide_render=c.hide_select=True
c["note"]="Hand-drawn alignment guides for visual checks. Photo and drawing perspective varies. Excluded from export."
for key,url in {"reference":"https://commons.wikimedia.org/wiki/File:General_Dynamics_F-16_Fighting_Falcon_3-view_line_drawing.svg","profile":"https://skywarriors-gallery.com/usaf%2036fs-f16-10.html","upper":"https://www.dvidshub.net/image/8755931/bahrain-international-airshow-2024","hood":"https://www.dvidshub.net/image/8482522/edwards-afb-50th-anniversary-f-16-fighting-falcon-flies-over-desert-southern-california","front":"https://www.dvidshub.net/image/9514727/allied-aircraft-train-during-red-flag-nellis-26-1","aft":"https://www.dvidshub.net/image/8392265/balikatan-24-13th-fighter-squadron-maritime-strike","paint":"https://www.f-16.net/g3/f-16-photos/album38/album64/88-0419_005","knife":"https://www.dvidshub.net/image/8321255/f-16-viper-demonstration-team-attends-2024-heritage-flight-training-course"}.items(): c[key]=url
for name,rot,centre,width in [('side',(pi/2,0,pi/2),[0,0.004626038781163189,0.6463527239150508],16.02954755309326),('top',(0,0,-pi/2),[0,-0.04999999999999982,0],15.6),('front',(pi/2,0,0),[0,0,0.9587217043941412],10.386151797603196)]:
   im=bpy.data.images.load(str(here/('f16c-guide-'+name+'.png')))
   im.name='Viper • '+name+' trace'
   im.pack()
   ob=bpy.data.objects.new('REF f16c-'+name,None)
   ob.empty_display_type='IMAGE';ob.empty_display_size=width
   ob.data=im
   ob.use_empty_image_alpha=True
   ob.color[3]=.76;ob.empty_image_depth='FRONT'
   ob.show_empty_image_only_axis_aligned=True;ob.show_empty_image_perspective=False
   ob.location=centre;ob.rotation_euler=rot;ob.hide_select=ob.hide_render=True
   c.objects.link(ob)
c.hide_viewport=True
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=body
save_as("vf16")
