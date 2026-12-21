import { Group, Mesh,Vector3 } from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { airframe,AIRFRAME_IDS } from "../../src/sim/airframes"
import { AirframeSections } from "../../src/viewer/fracture"
import { AirframeDamage } from "../../src/viewer/airframe-damage"
import {extractAirframe, type ViewerAircraft} from "../../src/viewer"
import {writeFileSync,readFileSync} from "node:fs"
import { ConvexHull } from "three/examples/jsm/math/ConvexHull.js"
import { Triangle } from 'three'
import { GEAR_LAYOUT } from '../../src/sim/gear-geometry'
import { sectionAt } from "../../src/sim/structure"

function farthest(points,sites){
  const hull=new ConvexHull().setFromPoints(sites)
  const tris=hull.faces.map(({edge})=>new Triangle(edge.vertex.point,edge.next.vertex.point,edge.prev.vertex.point))
  let worst=0,point
  const closest=new Vector3()
  for(const p of points){
    if(hull.containsPoint(p))continue
    let d=Infinity
    for(const t of tris)d=Math.min(d,p.distanceToSquared(t.closestPointToPoint(p,closest)))
    if(d>worst){point=p;worst=d}
  }
  return [Math.sqrt(worst),point]
}

const measured={}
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

 const region=label=>({fin:4,finRight:4,left:1,right:2}[label]??0)
 const points=[]
 for(const [label,part] of cache.parts){
   for(const child of part.children){
     if(!(child instanceof Mesh)||child.userData.cut)continue
     const pos=child.geometry.getAttribute('position')
     for(let i=0;i<pos.count;i++){
       const p=new Vector3().fromBufferAttribute(pos,i).add(part.position)
       p.x=-p.x
       points.push({p,bit:region(label)})
     }
   }
 }
 const baseProbes=GEAR_LAYOUT[id].probes.map(([x,y,z])=>({p:new Vector3(x,y,z),bit:region(sectionAt(frame,{x:-x,y,z}))}))
 const contained=points.filter(r=>!r.bit)
 const core=baseProbes.filter(p=>!p.bit)
 const toHull=pts=>[...new Set(new ConvexHull().setFromPoints(pts).faces.flatMap(({edge:e})=>[e.vertex.point,e.next.vertex.point,e.prev.vertex.point]))]
 const extra=[]
 const result=[]
 for(const active of [0,1,2,4]){
   const full=points.filter(p=>!p.bit||p.bit===active)
   const verts=toHull(full.map(p=>p.p))
   const subset=baseProbes.filter(p=>!p.bit||p.bit===active)
   const all=()=>[...subset,...extra.filter(p=>!p.bit||p.bit===active)].map(r=>r.p)
   let [d,p]=farthest(verts,all())
   const before=d
   const n=extra.length
   while(d>.045){
     const bit=points.find(r=>r.p===p).bit
     extra.push({bit,p:new Vector3(...p.toArray().map(x=>Math.round(x*1000)/1000))})
     ;[d,p]=farthest(verts,all())
   }
   let worst=0
   for(const p of all())worst=Math.max(worst,Math.sqrt(Math.min(...full.slice(0,0).map(r=>r.p.distanceToSquared(p)),full.reduce((m,r)=>Math.min(m,r.p.distanceToSquared(p)),Infinity))))
   result.push([active,before.toFixed(2),d.toFixed(3),extra.length-n,worst.toFixed(3)].join('/'))
 }
 console.log(id,result.join('   '))
 measured[id]=extra.map(({bit,p})=>[bit,...p.toArray()])
 cache.dispose()
}
writeFileSync('artifacts/studio/contact-sites.json',JSON.stringify(measured))
