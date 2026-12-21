import {createSortie,stepSortie,BASE} from '../../src/sim/sortie'
import {AIRFRAME_IDS} from '../../src/sim/airframes'
for(const id of AIRFRAME_IDS){
 const st=createSortie(id)
 const s=st.sortie
 const p=st.aircraft[0]!.position
 let phase=""
 for(let i=0;i<25000&&!st.finished;i++){
 const heading = Math.atan2(BASE.x-p.x,p.z-(BASE.z-BASE.halfLength+240))
 const course = Math.atan2(Math.sin(heading-s.heading),Math.cos(heading-s.heading))
 const home=s.focus<0
 const assist= s.assist
 const roll = home && !s.onGround && !assist ? (s.heading>-2?-1:Math.abs(course)<.21?0:Math.max(-1, Math.min(1,course*3))) :0
 const throttle= home ? assist||s.onGround?0:s.speed>145?.15:.62 :1
 const c={pitch: !home && p.y<385?.55:0,roll,yaw:0,throttle,fire:true}
 stepSortie(st,c,{brake:home&&s.onGround,gear: !s.onGround && s.gearDown!==home},1/120)
 const status=s.onGround?"ground":s.assist?"assist":home?"return":"outbound"
 if(phase!==status&&id==='f16c')console.log(status,st.time,p,s.speed,s.heading)
 phase=status
 }
 console.log(id,st.time.toFixed(1),s.speed.toFixed(1),Math.round(p.x),Math.round(p.y),Math.round(p.z),s.focus,st.finishReason)
}
