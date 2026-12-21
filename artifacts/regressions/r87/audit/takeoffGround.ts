import fs from "node:fs";
import { degrees,clamp } from '../../../../src/math';
import { airframe } from '../../../../src/sim/airframes';
import { createFreeFlight,stepSortie } from '../../../../src/sim/sortie';
import { bodyAxes } from '../../../../src/sim/flight-model';
import { atmosphere } from '../../../../src/sim/atmosphere';
const p=[...fs.readFileSync('B2-2.svg','utf8').matchAll(/<path fill="none" stroke-width="([^"]+)".*? d="([^"]+)"/g)];
const a=p[23][2].slice(1).trim().split(" L ").map(s=>s.split(" ").map(Number)).reverse();
function chart(w:number) {
 const x=94.28125+(w-16)*(548.105469-94.28125)/32;
 const i=a.findIndex(([xx])=>xx>=x);
 const [x1,y1]=a[i-1],[x2,y2]=a[i];
 const y=y1+(y2-y1)*(x-x1)/(x2-x1);return 120+100*(y-236.183594)/(519.816406-236.183594);
}
for (let w=20;w<=33;w++)console.log(w,chart(w).toFixed(2));
const fmt=(v:number)=>v.toFixed(2);
for(const inc of [.20,.25,.30,.35,.4]) for(const clZero of [.205])for(const fuel of [20,60,100])for(const throttle of [.85,1])for(const trigger of [0]) {
 const frame=airframe("f16c");
 Object.assign(frame.aero.highLift,{clZero,ground:{clIncrement:inc,inducedRelief:.30,marginChange:0,pivotCl:0,referenceProximity:1}});
 const f=createFreeFlight("f16c",[],{fuel} as any), gear=f.sortie, jet=f.aircraft[0]!;
 const vref=chart(jet.massKg/.45359237/1000), vr=vref-(throttle===1?15:10)+trigger;
 const power={...jet.controls,throttle};
 const pitchDeg=()=>degrees(Math.asin(bodyAxes(jet.orientation).nose.y)), qDeg=()=>degrees(jet.angularVelocity.y);
 const keas=()=>jet.velocity.length()*3600/1852*Math.sqrt(atmosphere(jet.position.y).densityKgM3/1.225);
 while(f.time<32 && gear.weightOnWheels && !f.finished) {
  const err=10-pitchDeg(), rate=qDeg(), pitch=keas()<vr ?0:clamp(.095*err-.014*rate,0,1);
  stepSortie(f,{...power,pitch},{brake:false,gear:false});
 }
 console.log([inc,fuel,throttle,trigger,fmt(vref),fmt(vr),fmt(keas()),fmt(keas()-vref),fmt(pitchDeg()),fmt(qDeg()),fmt(degrees(jet.aoaRad)),gear.contactFailure??'ok'].join(' '));
}
