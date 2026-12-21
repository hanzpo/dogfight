import bpy, math,sys
from mathutils import Vector
from pathlib import Path
D=Path.cwd()/'artifacts/studio'
src=sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=str(D/'base.blend' if src=='before' else Path.cwd()/'tools/models/studio/aircraft.blend'))
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=94
scene.render.resolution_x=1120
scene.render.resolution_y=670
scene.render.resolution_percentage=100
sh=scene.display.shading
sh.light='STUDIO'
sh.studio_light='paint.sl'
sh.color_type='SINGLE'
sh.single_color=(.52,.54,.56)
sh.show_cavity=True
sh.cavity_type='BOTH'
sh.show_shadows=True
scene.world=bpy.data.worlds.new("Inspection")
scene.world.color=(.105,.134,.168)
cam=bpy.data.objects.new("Camera",bpy.data.cameras.new("Camera"))
scene.collection.objects.link(cam)
scene.camera=cam
cam.data.lens=62
for col in scene.collection.children:
 j=col.name
 if j.startswith("REF"):continue
 for c in scene.collection.children:
  c.hide_render=c.name!=j
  c.hide_viewport=c.name!=j
 bpy.context.view_layer.update()
 body=next(o for o in col.objects if o.name.startswith('Airframe'))
 s=-1 if j=='fa18c' else 1
 length=body.dimensions.y
 c=Vector((0,0,.56))
 for view,direction in [('three',(1.13,-1.36,.7)),('six',(-1.1,1.48,.52)),('plan',(0.001,.01,2.95))]:
  cam.location=c+Vector((direction[0]*s,direction[1]*s,direction[2]))*length
  cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
  scene.render.filepath=str(D/(src+j+'-'+view+'.jpg'))
  bpy.ops.render.render(write_still=True)

