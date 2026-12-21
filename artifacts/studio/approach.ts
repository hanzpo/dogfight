import {BASE, groundAt, TOUCHDOWN} from '../../src/sim/airfield'
import {createSortie, stepSortie} from '../../src/sim/sortie'
import {AIRFRAME_IDS} from '../../src/sim/airframes'
import {SORTIE_HZ} from '../../src/sim/runway'
const report:Record<string,number> = {}
let bad=0
const ids = process.env.ALL?AIRFRAME_IDS:['f16c','f5e'] as const
for(const id of ids) for(const end of [-1,1]) for(const distance of [550,1000,2200,3600,5500])
 for (const height of [30,100,250,450]) for (const speed of [100,140,210,265])
 for(const factor of [0,.25,.6]){
 const st=createSortie(id), s=st.sortie, jet=st.aircraft[0]!
 const z=BASE.z+end*(TOUCHDOWN+distance),x=BASE.x-distance*factor
 const y=BASE.height+height
 if(y-groundAt(x,z)<3)continue
 jet.position.set(x,y,z)
 let heading=Math.atan2(BASE.x-x,end*distance)
 Object.assign(s,{phase:"flight",heading,speed,focus:-1})
 for(const v of s.vehicles)v.cleared=0
 for(let tick=0;tick<110*SORTIE_HZ&&!st.finished;tick++){
   stepSortie(st,{roll:0,pitch:0,yaw:0,throttle:0,fire:false},{gear:false,brake:s.phase==='rollout'})
 }
 const result = st.winnerId?'recovered':(st.finishReason??'timeout')
 const key = end+'/'+result
 report[key]=(report[key]??0)+1
 if(!st.winnerId&&bad++<7)console.log(id,end,distance,height,speed,factor,key,Math.round(jet.position.x),Math.round(jet.position.y),Math.round(jet.position.z))
}
console.log(report)
