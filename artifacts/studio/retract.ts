import {createSortie, stepSortie} from "../../src/sim/sortie"
import {AIRFRAME_IDS} from "../../src/sim/airframes"
import {bodyAxes} from "../../src/sim/flight-model"
import {BASE} from "../../src/sim/airfield"
for(const id of (process.env.ALL?AIRFRAME_IDS:["f16c"] as const)) {
 const st=createSortie(id),s=st.sortie,jet=st.aircraft[0]!
 let rot=0, liftoff=0, climb=0
 const line=()=>{const axes=bodyAxes(jet.orientation);console.log(id,st.time.toFixed(2),s.phase,jet.velocity.length().toFixed(1),jet.velocity.y.toFixed(2),jet.position.x.toFixed(2),jet.position.z.toFixed(1),jet.position.y.toFixed(2), (Math.asin(axes.nose.y)*57).toFixed(2), (Math.atan2(axes.right.y,axes.up.y)*57).toFixed(2), s.compression.map(n=>n.toFixed(3)),jet.flcs.pitch.toFixed(2),jet.loadFactor.toFixed(2),st.finishReason??"-")}
 for(let i=0;i<120*+(process.env.DURATION??30);i++){
 const speed=jet.velocity.length()
 const pitch = speed>=+(process.env.START??100) && !liftoff ? +(process.env.PULL??.4) :0
 stepSortie(st,{roll:0,yaw:0,pitch,throttle:+(process.env.POWER??1),fire:false},{gear:!!liftoff&&s.gearDown,brake:false})
 if(!rot&&!s.compression[1])rot=st.time
 if(!liftoff&&s.phase==='flight'){liftoff=st.time;if(!process.env.ALL)line()}
 if(!climb&&jet.position.y>BASE.height+12)climb=st.time
 if(st.finished)break
 if(!process.env.ALL && i%60===0)line()
 }
 line()
 console.log(id,"rot",rot,"air",liftoff,"climb",climb)
}

