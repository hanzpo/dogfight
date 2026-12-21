// CPU-only integration experiment. Read state. Change only stick and switches.
import { createSortie, stepSortie } from "../../src/sim/sortie"
import { BASE } from "../../src/sim/airfield"
import { bodyAxes } from "../../src/sim/flight-model"
import { AIRFRAME_IDS,airframe } from "../../src/sim/airframes"
const clamp=(v:number,l:number,h:number)=>Math.max(l,Math.min(h,v))
const pi=Math.PI
for (const id of AIRFRAME_IDS.filter(id=>process.env.ALL||id===(process.env.ID??"f16c"))) {
 const s=createSortie(id), j=s.aircraft[0]!, gear=s.sortie, flcs=airframe(id).flcs
 let leg=0, contact=0, last=0, trim=.24, lastH=0, first=0, maxBank=0
 const detailed=!process.env.ALL
 let c={pitch:0, roll:0, yaw:0, throttle:1, fire:false}, braking=false
 for(let i=0;i<280*120&&!s.finished;i++){
  const {z,y}=j.position,x=j.position.x-BASE.x,v=j.velocity.length()
  const {nose,right,up}=bodyAxes(j.orientation)
  const bank=Math.atan2(-right.y,up.y), track=Math.atan2(j.velocity.x,-j.velocity.z)
  if(!leg && gear.phase==="flight"){leg=1;first=s.time}
  if(leg===1&&z<-5500)leg=2
  if(leg===2&&x>3050)leg=3
  if(leg===3&&track<-1.7)leg=4
  if(leg===4&&z>-5200)leg=5
  if(leg===5&&gear.weightOnWheels){leg=6;contact=s.time}
  if(leg!==last||i%600===0){
   if(detailed)console.log(leg,s.time.toFixed(2),...[x,y,z,v,j.velocity.y,track*57,bank*57,Math.asin(nose.y)*57,c.pitch,c.throttle].map(q=>q.toFixed(2)),gear.focus,j.health)
   last=leg
  }
  if(i%6===0){
   if(!leg)c={...c,pitch:v<100?0:.32}
   else if(leg===6){c={pitch:0,roll:0,yaw:0,throttle:0,fire:false};braking=s.time-contact>.6}
   else {
    const desired=leg===1?Math.atan2(700-x,v*7):leg===2?.93:leg===3?track-pi/2:pi+Math.atan2(x,v*7)
    const error=Math.atan2(Math.sin(desired-track),Math.cos(desired-track))
    const target=clamp(Math.atan(v*error*.44/9.80665),-1,1)
    const roll=s.time-first<3?0:clamp(2.5*(target-bank)/flcs.maxRollRateRadS,-1,1)
    const descent=leg>=4
    const slope=.04
    const h=descent?clamp(BASE.height+(640-z)*slope,BASE.height+1,420):420
    const vertical=descent&&h<419?-slope*j.velocity.z:0
    const speed=leg===5?clamp(102+(-z-2400)*.02,102,165):165
    const vy=clamp((h-y)*.22+vertical,-12,Math.min(16,3+3*(s.time-first)))
    const g=(1+(vy-j.velocity.y)*.7/9.80665)/Math.max(.4,Math.cos(bank))
    const pitch=(g-1)/(g>=1?flcs.maxLoadFactor-1:1-flcs.minLoadFactor)
    trim=clamp(trim+.05*(speed-v)*.002,0,.65)
    c={pitch,roll,yaw:0,throttle:clamp(trim+(speed-v)*.055,0,1),fire:true}
    braking=v>speed+8 && leg>=4
    maxBank=Math.max(maxBank,Math.abs(bank))
   }
  }
  stepSortie(s,c,{gear:leg===1&&gear.gearDown||leg===5&&!gear.gearDown,brake:braking,mode:leg===1&&!gear.ag&&gear.focus>=0})
 }
 console.log("RESULT",id,s.time.toFixed(2),gear.phase,s.finishReason??'incomplete',gear.focus,j.health.toFixed(2),...[j.position.x-BASE.x,j.position.y,j.position.z,j.velocity.length(),maxBank*57,first,contact].map(v=>v.toFixed(2)))
}
