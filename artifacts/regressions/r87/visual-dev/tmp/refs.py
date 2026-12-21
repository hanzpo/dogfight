import bpy,bmesh
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path.cwd()
sc=bpy.context.scene
groups=sc.collection.children
planes=('f16c','f15c','fa18c','f5e','mig29a','su27s')
for jet in planes:
 group=groups["REF "+jet];group.hide_viewport=False;bpy.context.view_layer.update()
 o=next(o for o in group.all_objects if o.name.endswith("-top"))
 print(jet, tuple(o.matrix_world.translation),tuple(o.rotation_euler),tuple(o.scale),o.empty_display_size,tuple(o.empty_image_offset),o.data.size[:],o.data.file_format)
 print("object", [(o.name,o.parent and o.parent.name,o.scale[:],list(o.rotation_euler)) for o in groups[jet].all_objects if o.name.startswith(("Airframe","Flap_R","Aileron_R"))])
 out=ROOT/"tmp"/(jet+"-top." + ('jpg' if o.data.file_format=='JPEG' else 'png'))
 if o.data.packed_file:out.write_bytes(o.data.packed_file.data)
 
