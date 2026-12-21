import { Group, Mesh,Vector3 } from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { airframe,AIRFRAME_IDS } from "../../src/sim/airframes"
import { AirframeSections } from "../../src/viewer/fracture"
import { AirframeDamage } from "../../src/viewer/airframe-damage"
import {extractAirframe, type ViewerAircraft} from "../../src/viewer"
import {writeFileSync,readFileSync} from "node:fs"
for (const id of AIRFRAME_IDS){
 const frame=airframe(id)
 const bytes=readFileSync('public'+frame.model!)
 const length=bytes.readUInt32LE(12)
 const json=JSON.parse(bytes.subarray(20,20+length).toString())
 const bin=bytes.subarray(20+length)
 json.materials=json.materials.map(({name}:any)=>({name}))
 delete json.images;delete json.textures;delete json.samplers
 const data=Buffer.from(JSON.stringify(json))
 const aligned=(data.length+3)&~3
 const glb=Buffer.alloc(20+aligned+bin.length,32)
 bytes.copy(glb,0,0,20); glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(aligned,12);data.copy(glb,20);bin.copy(glb,20+aligned)
 const gltf=await new GLTFLoader().parseAsync(glb.buffer,"")
 const clean=extractAirframe(gltf.scene)
 clean.rotation.y=(frame.modelYawDeg??0)*Math.PI/180
 clean.position.set(frame.cg[0],-frame.cg[1],-frame.cg[2])
 const jet=new Group(),world=new Group()
 world.add(jet);jet.add(clean);jet.position.set(0,1200,0)
 const root:ViewerAircraft={id:"blue-1",airframe:id,team:"blue",alive:false,loss:"breakup",velocity:[0,0,205],angularVelocity:[.05,.01,0],position:[0,1200,0],orientation:[0,0,0,1],integrity:0,condition:[.79,.12,.2,.34,.44,.7,1.1,.39]}
 const cache=new AirframeSections(clean,frame,true)
 const chunks:number[]=[]
 for(;;) {
   const before=performance.now()
   const done=cache.prepare(.65)
   chunks.push(performance.now()-before)
   if(done)break
 }
 const start=performance.now()
 const floor=(x,z)=>process.env.LAND ? 120+x*.10+z*.021 : 0
 const damage=new AirframeDamage(jet,world,root,0,floor,cache)
 damage.update(root,0,true)
 const spent=performance.now()-start
 for(let i=1;i<=22;i++) damage.update(root,i/60,true)
 world.updateMatrixWorld(true)
 const all=[]
 for(const [part,group] of damage.sections.parts){
  for(const child of group.children){
   if(!(child instanceof Mesh)||!child.visible) continue
   const attr=child.geometry.attributes
   const p=[],n=[],colour=[],uv=[]
   for(let i=0;i<attr.position.count;i++){
    const pos=new Vector3().fromBufferAttribute(attr.position,i).applyMatrix4(child.matrixWorld).sub(jet.position)
    const normal=new Vector3().fromBufferAttribute(attr.normal,i).transformDirection(child.matrixWorld)
    p.push([pos.x,-pos.z,pos.y])
    n.push([normal.x,-normal.z,normal.y])
    uv.push(attr.uv?[attr.uv.getX(i),1-attr.uv.getY(i)]:[0,0])
    colour.push(new Vector3().fromBufferAttribute(attr.color,i).toArray())
   }
   all.push({part,p,n,colour,uv,material:child.material.name||"lining"})
  }
 }
 console.log(id,chunks.length,Math.max(...chunks).toFixed(2),all.length,spent.toFixed(2)+'ms',damage.separated.size)
 if(!process.env.SKIP)writeFileSync('artifacts/studio/damaged-'+id+'.json',JSON.stringify({id,path:'public'+frame.model,geometry:all,l:frame.geometry.lengthM},(k,v)=>typeof v==='number'?+v.toFixed(5):v))
 for(let i=23;i<=60*90;i++)damage.update(root,i/60,true)
 console.log('settled',damage.impactTime?.toFixed(1),jet.position.y.toFixed(2),damage.wreck?.velocity.length().toFixed(2),[...damage.separated.values()].map(p=>+p.velocity.length().toFixed(1)))
 world.updateMatrixWorld(true)
 const gaps=[]
 for(const [name,part] of damage.sections.parts){
  let gap=Infinity
  for(const obj of part.children)if(obj instanceof Mesh && obj.visible){
    const pos=obj.geometry.attributes.position
    const v=new Vector3()
    for(let i=0;i<pos.count;i++)gap=Math.min(gap,v.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld).y-floor(v.x,v.z))
  }
  gaps.push([name,gap.toFixed(3)].join('/'))
 }
 console.log(id,'clearance',...gaps)
 damage.dispose()
}
