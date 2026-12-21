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
choose("fa18c")

c=bpy.data.collections.new("REF fa18c")
bpy.context.scene.collection.children.link(c)
c.hide_render=c.hide_select=True
c["note"]="Hand-drawn alignment guides for visual checks. Photo and drawing perspective varies. Excluded from export."
for key,url in {"side":"https://www.flickr.com/photos/109661044%40N07/50548097398","hood":"https://www.flickr.com/photos/109661044%40N07/50548826516/","profile":"https://blog.livedoor.jp/koyapop01/archives/56927160.html","plan":"https://www.aviastar.org/air/usa/mcdonnel_hornet.php","plan2":"https://www.doc8643.com/aircraft/F18H","top":"https://www.richard-seaman.com/Aircraft/AirShows/Vandenburg2004/Highlights/index.html","underside":"https://koyapop01.livedoor.blog/archives/2018-07.html"}.items(): c[key]=url
for name,rot,centre,width in [('side',(pi/2,0,-pi/2),[0,0,1.0267693436010268],18.005133846718007),('top',(0,0,pi/2),[0,0,0],18.010133578995855),('front',(pi/2,0,pi),[0,0,0.8928571428571429],13.619047619047619)]:
   im=bpy.data.images.load(str(here/('fa18c-guide-'+name+'.png')))
   im.name='Hornet • '+name+' trace'
   im.pack()
   ob=bpy.data.objects.new('REF fa18c-'+name,None)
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
save_as("pass18")
