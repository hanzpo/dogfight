import {degrees} from "./src/math";
import {liftAxisLoad} from "./src/sim/air-data";
import { BASE, groundAt, paved, RAMP, TOUCHDOWN } from "./src/sim/airfield";
import { AIRFRAME_IDS, airframe } from "./src/sim/airframes";
import { cloneFlight, logContact } from "./src/sim/flight-log";
import { recordStep, startTrack } from "./src/sim/flight-track";
import { clamp } from "./src/math";
import { airData } from "./src/sim/air-data";
import { configuredAero } from "./src/sim/aero";
import { pitchDemand, pitchMinimum } from "./src/sim/flcs";
import { inertia } from "./src/sim/rigid-body";
import { GRAVITY_MPS2 } from "./src/sim/atmosphere";
import { bodyAxes } from "./src/sim/flight-model";
import { CRUISE_HEIGHT, FINAL_DISTANCE, FINAL_SLOPE } from "./src/sim/flight-start";
import { GEAR_TICKS, SORTIE_HZ } from "./src/sim/runway";
import { createFreeFlight, createSortie, editFreeFlight, stepSortie, type SortieState } from "./src/sim/sortie";
const id='f16c' as const;
for(const inc of [0,.12,.16,.18,.2,.22,.24,.26,.345])for(const fuel of [20,60,100]){
 const spec=airframe(id).aero.highLift!;
 Object.assign(spec,{clZero:.205,ground:inc?{clIncrement:inc,inducedRelief:.30,marginChange:0,pivotCl:0,referenceProximity:1}:undefined});
   const f = createFreeFlight(id,[],{preset:"clean",fuel},"final");

  const jet = f.aircraft[0]!;
  const {aero,flcs,geometry,mass,surfaces} = airframe(id);
  const targetSpeed = jet.velocity.length();
  let before:string="", maxG=0, maxAoA=0;
let trim = jet.controls.throttle;
  let input = {...jet.controls};
  while (!f.finished && f.time < 150) {
    const speed = jet.velocity.length();
    const distance = BASE.z-TOUCHDOWN-jet.position.z;
    const height = jet.position.y-BASE.height;
    if (f.sortie.log.last && speed < .1) break;
    if (f.tick % 6 === 0) {
      const flare = height < 10;
      const descent = flare ? -1.15 - height*.13 : clamp(-jet.velocity.z*FINAL_SLOPE + (distance*FINAL_SLOPE-height) * .25,-7,0);
      const axis = flcs.pitchControl;
      let error = descent-jet.velocity.y;
      let gradient = error > 0 ? flcs.maxLoadFactor-1 : 1-flcs.minLoadFactor;
      if (axis.type === "command") {
        // At approach speed there may be much less than maximum rated g
        // available. Measure the stick gradient either side of neutral.
        const {qbar} = airData(jet.position.y,speed);
        const lift = qbar * geometry.wingAreaM2 / (jet.massKg*GRAVITY_MPS2);
        const flight = {...airframe(id), aero:configuredAero(aero,1,jet.flcs.flapFraction)};
        const demand = (x:number) => pitchDemand(x,lift,flight,jet.flcs.slowTrimAlphaRad).goalG;
        const dx = error >= 0 ? .01 : -.01;
        gradient = (demand(dx)-demand(0))/dx;
      } else if (axis.servoTravel === 0) {
        // This pilot has to fly a direct elevator. Estimate the load per
        // stick travel from the static pitch balance. Use the pitch inertia
        // and restoring moment to estimate the delay before the flare.
        const {qbar} = airData(jet.position.y,speed);
        const force = qbar * geometry.wingAreaM2;
        const stiffness = -aero.cmAlpha * force * geometry.meanChordM;
        const lead = Math.sqrt(inertia(jet.engine.fuelKg,mass).iyy / stiffness);
        error -= lead * jet.acceleration.y;
        const gearing = axis.gearingPa / (axis.gearingPa + qbar);
        const liftSlope = force*aero.clAlpha / (jet.massKg*GRAVITY_MPS2);
        gradient = liftSlope * gearing * aero.cmPitchCommand / -aero.cmAlpha
          * (error >= 0 ? 1 - jet.flcs.pitchDatum : jet.flcs.pitchDatum - pitchMinimum(surfaces));
      }
      const pitch = clamp(.79*error/(GRAVITY_MPS2*gradient),-.25,.25);
      trim = clamp(trim + .0004*(targetSpeed-speed),0,.6);
      const throttle = flare ? 0 : clamp(trim + .04*(targetSpeed-speed),0,1);
      input = {...input, throttle, pitch:f.sortie.log.last?0:pitch};
    }
    if(!f.sortie.log.last) {
     const load=liftAxisLoad(jet.aoaRad,jet.acceleration,bodyAxes(jet.orientation));
     maxG=Math.max(maxG,load);maxAoA=Math.max(maxAoA,degrees(jet.aoaRad));
     before=[degrees(jet.aoaRad), load,maxG,maxAoA,Math.sqrt(2*airData(jet.position.y,speed).qbar/1.225)*3600/1852-125.33*Math.sqrt(jet.massKg/(20000*.45359237)),input.pitch].map(v=>v.toFixed(2)).join(" ");
    }
    stepSortie(f,input,{gear:false,brake:!!f.sortie.log.last && f.time - f.sortie.log.last.time > .4});

  }
  const {landings,last} = f.sortie.log;

 console.log(inc,fuel,f.finished,landings,last?.sinkMps.toFixed(2),last?.fromThresholdM.toFixed(1),before);
}
