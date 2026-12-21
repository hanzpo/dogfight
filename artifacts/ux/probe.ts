import {createFreeFlight, stepSortie} from "../../src/sim/sortie";
import {AIRFRAME_IDS} from "../../src/sim/airframes";
import {BASE,TOUCHDOWN} from "../../src/sim/airfield";
import {FINAL_SLOPE} from "../../src/sim/flight-start";
for (const start of ["final", "airborne"] as const) {
  console.log(start,"id fuel m/s y agl alpha throttle first accel rate 30s deviation vspeed touch-time z-delta",);
  for(const id of AIRFRAME_IDS) for(const fuel of [20,100]){
    const f=createFreeFlight(id,[],{left:"empty",right:"empty",fuel},start);
    const a=f.aircraft[0]!, cmd={...a.controls};
    const vals:any[]=[id,fuel,a.velocity.length(),a.position.y,a.heightAboveGroundM,a.aoaRad*180/Math.PI,cmd.throttle*100];
    const before = a.position.y;
    for(let k=1;k<=120*110 && !f.finished;k++){
      stepSortie(f,cmd,{gear:false,brake:false});
      if(k===1) vals.push(a.acceleration.length().toExponential(2),a.angularVelocity.length().toExponential(2));
      if(k===30*120) vals.push(a.position.y-(start==="final"?BASE.height+(BASE.z-TOUCHDOWN-a.position.z)*FINAL_SLOPE:before),a.velocity.y);
      if(f.sortie.phase==="rollout"||f.finished) {vals.push(f.time, a.position.z-BASE.z+TOUCHDOWN, f.finishReason??"contact");break}
      if(start==="airborne"&&k>=30*120)break;
    }
    console.log(vals.map(x=>typeof x==="number"?Number(x.toFixed(2)):x).join(" "));
  }
}
