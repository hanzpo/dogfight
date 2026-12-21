import {BASE} from '../../src/sim/airfield'
import {createSortie,stepSortie} from '../../src/sim/sortie'
import {AIRFRAME_IDS,airframe} from '../../src/sim/airframes'
import {trimLevelFlight} from '../../src/sim/trim'
import {Euler} from 'three'
const dt=1/120
for(const id of AIRFRAME_IDS.filter(id=>id===(process.env.ID||"f16c"))){
 const st=createSortie(id);const s=st.sortie;const jet=st.aircraft[0]!;
 const vs=+(process.env.SINK??2),vx=+(process.env.SPEED??98)
 const trim=trimLevelFlight(BASE.height+4,vx,jet.massKg,airframe(id));
 const pitch=trim.alphaRad-Math.atan2(vs,vx)
 const d=Number(process.env.DIRECTION??1)
 jet.position.set(BASE.x,BASE.height+4,BASE.z-d*1200)
 jet.velocity.set(0,-vs,vx*d)
 jet.orientation.setFromEuler(new Euler(-pitch,d===1?0:Math.PI,0,'YXZ'))
 Object.assign(s,{phase:"flight",focus:-1,weightOnWheels:false})
 for(const v of s.vehicles)v.cleared=0
 let first=0,peak=0,stop=0,bounces=0,was=false,lowest=100
 for(let i=0;i<60/dt&&!st.finished;i++){
 stepSortie(st,{throttle:0,pitch:0,roll:0,yaw:0,fire:false},{brake:!!first&&st.time-first>.6,gear:false})
 if(i%60===0 && st.time<16)console.log(...[st.time,jet.position.x+4095,...jet.velocity.toArray(),...jet.angularVelocity.toArray(),...s.compression,...s.rimSpeed].map(n=>n.toFixed(5)))
 if(!first&&s.weightOnWheels)first=st.time
 peak=Math.max(peak,...s.compression)
 lowest=Math.min(lowest,jet.position.y-BASE.height)
 if(was&&!s.weightOnWheels)bounces++
 was=s.weightOnWheels
 }
 console.log(id,'angle',Math.round(pitch*57),'contact',first.toFixed(1),'peak',peak.toFixed(3),'bounce',bounces,'low',lowest.toFixed(2),'velocity',jet.velocity.length().toFixed(2),'z',jet.position.z.toFixed(1),st.finishReason??'failed')
}
