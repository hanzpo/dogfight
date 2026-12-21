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
 clean.traverse(obj => {
   if(!(obj instanceof Mesh))return
   const attr=obj.geometry.getAttribute('position')
   let points=[]
   for(let i=0;i<attr.count;i++){
     const p=new Vector3().fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld).sub(jet.position)
     points.push(p)
   }
   const bounds= (points:Vector3[])=>['x','y','z'].map(k=> [Math.min(...points.map(p=>p[k as 'x'])),Math.max(...points.map(p=>p[k as 'x']))].map(render).join('..')).join(' ')
   const name=obj.material.name
   console.log(name,points.length,bounds(points))
   if(obj.material.name.includes('airframe')||points.length>750){
    for(let zone of ['fin','stabilizer','wing','canard']){
     const subset=points.filter(p=>zone==='fin'?p.z < -.14*size.lengthM && p.y>1:zone==='stabilizer'?p.z < -.21*size.lengthM && Math.abs(p.x)>size.wingSpanM*.21:zone==='canard'?p.z>1.8&&Math.abs(p.x)>size.wingSpanM*.15:Math.abs(p.x)>size.wingSpanM*.4)
     if(subset.length)console.log('  ',zone,subset.length,bounds(subset))
    }
   }
 })
}
