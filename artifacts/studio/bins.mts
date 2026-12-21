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

 jet.updateMatrixWorld(true)
 const size=frame.geometry
 console.log(id, [size.lengthM, size.wingSpanM].join('/'))
 const render = (x:number)=>x.toFixed(2)
 const pts:Vector3[]=[]
 clean.traverse(obj=>{
   if(!(obj instanceof Mesh))return
   const attr=obj.geometry.getAttribute('position')
   for(let i=0;i<attr.count;i++) pts.push(new Vector3().fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld).sub(jet.position))
 })
 const ranges=(pts:Vector3[])=>{
   const xs=pts.map(p=>Math.abs(p.x))
   return pts.length?[Math.min(...xs),Math.max(...xs)].map(render).join('..'):'-'
 }
 for(let y=.3;y<1.22;y+=.1){
   const subset=pts.filter(p=>p.y>y-.05&&p.y<=y+.05&&p.z< -size.lengthM*.13)
   if(subset.length>0)console.log(y.toFixed(1),ranges(subset),[Math.min(...subset.map(p=>p.z)),Math.max(...subset.map(p=>p.z))].map(render).join('..'),subset.length)
 }
}
