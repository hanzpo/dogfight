import { createFreeFlight, stepSortie } from "../../src/sim/sortie";
import { AIRFRAME_IDS, airframe } from "../../src/sim/airframes";
import { BASE, TOUCHDOWN } from "../../src/sim/airfield";
import { FINAL_SLOPE } from "../../src/sim/flight-start";
import { GRAVITY_MPS2 } from "../../src/sim/atmosphere";
import { clamp } from "../../src/math";
for (const id of AIRFRAME_IDS) for (const fuel of [20,60,100]) {
  const f = createFreeFlight(id,[],{left:"empty",right:"empty",fuel},"final");
  const jet = f.aircraft[0]!;
  const flcs = airframe(id).flcs;
  const targetSpeed = jet.velocity.length();
  let trim = jet.controls.throttle;
  let input = {...jet.controls};
  while (!f.finished && f.time < 150) {
    const speed = jet.velocity.length();
    const distance = BASE.z-TOUCHDOWN-jet.position.z;
    const height = jet.position.y-BASE.height;
    if (f.sortie.log.last && speed < .12) break;
    if (f.tick % 6 === 0) {
      const flare = height < 10;
      const descent = flare ? -1.15 - height*.13 : clamp(-jet.velocity.z*FINAL_SLOPE + (distance*FINAL_SLOPE-height) * .25,-7,0);
      const g = .79*(descent-jet.velocity.y) / GRAVITY_MPS2;
      const pitch = clamp(g/(g>0?flcs.maxLoadFactor-1:1-flcs.minLoadFactor),-.25,.25);
      trim = clamp(trim + .0004*(targetSpeed-speed),0,.6);
      const throttle = flare ? 0 : clamp(trim + .04*(targetSpeed-speed),0,1);
      input = {...input, throttle, pitch:f.sortie.log.last?0:pitch};
    }
    stepSortie(f,input,{gear:false,brake:!!f.sortie.log.last && f.time - f.sortie.log.last.time > .4});
  }
  const t = f.sortie.log.last
  console.log(id,fuel,f.time.toFixed(2), f.finishReason??"ok", t?.runway, t?.sinkMps.toFixed(2), t?.fromThresholdM.toFixed(1),jet.velocity.length().toFixed(2),jet.position.z.toFixed(1))
}
