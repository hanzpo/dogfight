import bpy
from pathlib import Path
from mathutils import Vector,Matrix
from math import radians
import sys
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
scene.render.resolution_x=680
scene.render.resolution_y=340
scene.render.resolution_percentage=100
scene.display.render_aa='8'
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.display.shading.light='STUDIO'
scene.display.shading.color_type='TEXTURE'
scene.display.shading.show_backface_culling=True
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type='BOTH'
scene.display.shading.show_shadows=True
scene.display.shading.show_specular_highlight=True
scene.display.shading.show_object_outline=False
scene.display.shading.background_type='WORLD'
scene.world=bpy.data.worlds.new('Inspection')
scene.world.color=(.16,.18,.23)
scene.view_settings.view_transform='Standard'
cam=bpy.data.cameras.new('Look');cam.type='ORTHO'
camera=bpy.data.objects.new('Look',cam)
scene.collection.objects.link(camera);scene.camera=camera
controls={'f15c':[30,0,(3.9,4.65,-.10),5.36],
          'f16c':[20,0,(3.05,2.87,-.13),4.09],
          'fa18c':[45,42,(3.32,-3.57,.01),5.11],
          'f5e':[20,0,(1.88,2.64,.04),3.47],
          'mig29a':[25,0,(3.62,4.13,-.13),4.67],
          'su27s':[18,0,(4.23,4.53,.2),5.2]}
for jet,(flaps,droop,centre,size) in controls.items():
 if '--one' in sys.argv and jet!=sys.argv[sys.argv.index('--one')+1]:continue
 for group in scene.collection.children:group.hide_viewport=group.hide_render=group.name!=jet
 group=bpy.data.collections[jet];bpy.context.view_layer.update()
 for run in ['max','rise']:
  if jet not in ('su27s','f16c','fa18c'): continue
  for obj in group.all_objects:
   if not obj.name.startswith(('Flap','Aileron')):continue
   axis=Vector(obj['hingeAxis']).normalized()
   angle=((-21 if run=='rise' else 34) if jet=='su27s' else (-23 if run=='rise' else 20) if jet=='f16c' else (-25 if run=='rise' else 42) if obj.name.startswith('Aileron') else 45)
   obj.rotation_mode='XYZ'
   obj.rotation_euler=Matrix.Rotation(-radians(angle),3,axis).to_euler()
  root=Vector({'su27s':(5.18,5.03,.15),'f16c':(2.10,2.82,-.03),'fa18c':(3.54,-3.57,.065)}[jet]);facing=-1 if jet=='fa18c' else 1
  camera.location=root+Vector((.66,facing*(-.45 if run=='max' else .55),.33 if run=='max' else -.55))*15
  camera.rotation_euler=(root-camera.location).to_track_quat('-Z','Y').to_euler()
  cam.ortho_scale=1.37
  bpy.context.view_layer.update()
  scene.render.filepath=str(Path('tmp')/(jet+'-'+run+'.png'))
  bpy.ops.render.render(write_still=True)

