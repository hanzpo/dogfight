import {validateBytes} from 'gltf-validator';
import fs from 'node:fs';
for (const id of ["f5e","mig29a","jas39c","su27s","f16c","f15c","fa18c","m2000c"]){
const b=fs.readFileSync(id==='f16c'?'public/F16_Clean.glb':'public/aircraft/'+id+'.glb');
const info=await validateBytes(new Uint8Array(b),{maxIssues:2000});
const t=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
const parts=t.meshes.flatMap(m=>m.primitives)
console.log(id,b.length,parts.reduce((s,p)=>s+t.accessors[p.indices].count/3,0),parts.length,info.issues.numErrors,info.issues.numWarnings,[...new Set(info.issues.messages.map(m=>m.code))].join(','));
}
