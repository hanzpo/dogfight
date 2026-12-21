import assert from 'node:assert/strict'
import {AIRFRAME_IDS} from "../../src/sim/airframes"
import {stepAircraft as before} from "./legacy/flight-model"
import {createNeutralMerge,neutralMerge} from "../../src/sim/scenario"
import {createSortie,stepSortie} from "../../src/sim/sortie"
import {bodyAxes,stepAircraft} from "../../src/sim/flight-model"
import {cloneAircraft} from "../../test/helpers/envelope"
for(const id of AIRFRAME_IDS){
 const old=createNeutralMerge({...neutralMerge,airframes:{'blue-1':id}}).aircraft[0]!
 const live=cloneAircraft(old)
 const st=createSortie(id)
 st.aircraft[0]=cloneAircraft(old)
 Object.assign(st.sortie,{phase:'flight',gearDown:false,gearTicks:0,weightOnWheels:false})
 let low=1
 for(let i=0;i<3600;i++){
  const u={pitch:i<600?0:Math.sin(i/175)*.6,roll:i<360?1:Math.sin(i/126),yaw:.15*Math.sin(i/98),throttle:.77+.2*Math.cos(i/300),fire:false}
  old.commandedControls=u;live.commandedControls=u
  before(old,1/120);stepAircraft(live,1/120);stepSortie(st,u,{gear:false,brake:false})
  low=Math.min(low,bodyAxes(live.orientation).up.y)
  assert.deepEqual(live,old,'duel '+id+' '+i)
  assert.deepEqual(st.aircraft[0],old,'sortie '+id+' '+i)
  assert(!st.finished)
 }
 console.log(id,'3600 ticks match, minimum up.y',low)
}
