import {createSortie,stepSortie} from "../../src/sim/sortie"
import {AIRFRAME_IDS} from "../../src/sim/airframes"
import {bodyAxes} from "../../src/sim/flight-model"
import {BASE} from "../../src/sim/airfield"
for (const id of AIRFRAME_IDS) {
 for (const steer of (process.env.YAW?[1,-1]:[0])){
 const s=createSortie(id),j=s.aircraft[0]!
 let start=0,rolling=0,max=0
 for(let i=0;i<120*36&&!s.finished;i++){
  if(!start&&j.velocity.length()>(steer?8:62)){start=s.time;rolling=j.position.z}
  const turn=start && s.time-start<1?steer*.3:0
  stepSortie(s,{pitch:0,roll:0,yaw:turn,fire:false,throttle:start?0:(steer?.3:1)},{gear:false,brake:!!start&&s.time-start>(steer?2:0)})
  max=Math.max(max,j.velocity.length())
 }
 console.log(id,steer,max.toFixed(2),s.sortie.phase,s.finishReason??'ok',Math.round(rolling-j.position.z),(j.position.x-BASE.x).toFixed(4),j.velocity.length().toPrecision(3),bodyAxes(j.orientation).nose.x.toFixed(4))
 }
}
