from pathlib import Path
from mathutils import Vector
import bpy, json, math, sys
folder = Path.cwd()/'artifacts/studio'
for name in sys.argv[sys.argv.index('--')+1:]:
    data=json.loads((folder/('damaged-'+name+'.json')).read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(Path.cwd()/data["path"]))
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
    lining=bpy.data.materials.new("lining")
    lining.use_nodes=True
    for g in data["geometry"]:
        m=bpy.data.meshes.new(g["part"])
        m.from_pydata(g["p"],[],[(i,i+1,i+2) for i in range(0,len(g["p"]),3)])
        m.uv_layers.new(name="UVMap")
        for i,uv in enumerate(g["uv"]): m.uv_layers[0].data[i].uv=uv
        m.polygons.foreach_set("use_smooth",[True]*len(m.polygons))
        m.normals_split_custom_set_from_vertices(g["n"])
        mat=bpy.data.materials.get(g["material"])
        if mat:
            m.materials.append(mat)
            c=m.color_attributes.new(name="Color",type="FLOAT_COLOR",domain='POINT')
            for i,v in enumerate(g['colour']): c.data[i].color=(*v,1)
            if not mat.get('is_set') and mat.use_nodes:
                tree=mat.node_tree
                bs=next((n for n in tree.nodes if n.type=="BSDF_PRINCIPLED"),None)
                if bs:
                    v=tree.nodes.new("ShaderNodeVertexColor")
                    v.layer_name='Color'
                    mult=tree.nodes.new('ShaderNodeMixRGB')
                    mult.blend_type="MULTIPLY"
                    mult.inputs[0].default_value=1
                    tree.links.new(v.outputs['Color'],mult.inputs[1])
                    col=bs.inputs['Base Color']
                    if col.is_linked: tree.links.new(col.links[0].from_socket,mult.inputs[2])
                    else: mult.inputs[2].default_value=col.default_value
                    tree.links.new(mult.outputs[0],col)
                    mat['is_set']=True
        m.update()
        o=bpy.data.objects.new(g["part"],m)
        sc.collection.objects.link(o)
    cam=bpy.data.objects.new('View',bpy.data.cameras.new('View'))
    cam.location=Vector((-math.sin(.64),math.cos(.64),.35))*data['l']*1.95
    cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=32
    sc.collection.objects.link(cam)
    sc.camera=cam
    sc.render.engine='CYCLES'
    sc.cycles.samples=8
    sc.cycles.use_denoising=True
    sc.render.resolution_x=1240
    sc.render.resolution_y=800
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format="PNG"
    sc.world=bpy.data.worlds.new("Overcast")
    sc.world.use_nodes=True
    sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.4,.52,.67,1)
    bpy.ops.object.light_add(type="SUN")
    sun=bpy.context.object
    sun.data.energy=3.7
    sun.rotation_euler=(.28,-.45,1)
    sc.render.filepath=str(folder/('wreck-'+name+'.png'))
    bpy.ops.render.render(write_still=True)
