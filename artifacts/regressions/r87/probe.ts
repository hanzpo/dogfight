import { BASE, groundAt, paved, RAMP, TOUCHDOWN } from "../../../src/sim/airfield";
import { AIRFRAME_IDS, airframe } from "../../../src/sim/airframes";
import { cloneFlight, logContact } from "../../../src/sim/flight-log";
import { recordStep, startTrack } from "../../../src/sim/flight-track";
import { clamp } from "../../../src/math";
import { airData } from "../../../src/sim/air-data";
import { pitchMinimum } from "../../../src/sim/flcs";
import { inertia } from "../../../src/sim/rigid-body";
import { GRAVITY_MPS2 } from "../../../src/sim/atmosphere";
import { bodyAxes } from "../../../src/sim/flight-model";
import { CRUISE_HEIGHT, FINAL_DISTANCE, FINAL_SLOPE } from "../../../src/sim/flight-start";
import { GEAR_TICKS, SORTIE_HZ } from "../../../src/sim/runway";
import { createFreeFlight, createSortie, editFreeFlight, stepSortie, type SortieState } from "../../../src/sim/sortie";
import {pitchDemand} from "../../../src/sim/flcs";
import {configuredAero} from "../../../src/sim/aero";
for(const id of ["f16c","fa18c","mig29a","f15c","f5e","su27s"] as const) for (const fuel of [20,60,100]) {
  const f = createFreeFlight(id,[],{preset:"clean",fuel},"final");
  const track = startTrack(f);
  const jet = f.aircraft[0]!;
  const {aero,flcs,geometry,mass,surfaces} = airframe(id);
  const targetSpeed = jet.velocity.length();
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
      if (axis.type === "linkage" && axis.servoTravel === 0) {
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
      const lpw = airData(jet.position.y,speed).qbar *geometry.wingAreaM2/(jet.massKg*GRAVITY_MPS2)
      const flight={...airframe(id),aero:configuredAero(aero,1,jet.flcs.flapFraction)}
      const demand=(x:number)=>pitchDemand(x,lpw,flight,jet.flcs.slowTrimAlphaRad).goalG;
      const grad=(demand(Math.sign(error)*.01)-demand(0))*Math.sign(error)*100;
      if(process.env.G && axis.type==="command")gradient = Math.max(.4,grad)
      if(id==="f16c"&&fuel===60&&height<=12 && !f.sortie.log.last&& (f.tick%24===0))console.log(...[height,speed,-jet.velocity.y,jet.aoaRad*57,jet.flcs.commandedAlphaRad*57,jet.loadFactor,error,grad,input.pitch].map(x=>x.toFixed(2)))
      const pitch = clamp(.79*error/(GRAVITY_MPS2*gradient),-.25,.25);
      trim = clamp(trim + .0004*(targetSpeed-speed),0,.6);
      const throttle = flare ? 0 : clamp(trim + .04*(targetSpeed-speed),0,1);
      input = {...input, throttle, pitch:f.sortie.log.last?0:pitch};
    }
    stepSortie(f,input,{gear:false,brake:!!f.sortie.log.last && f.time - f.sortie.log.last.time > .4});
    recordStep(track,f);
  }
  const {landings,last} = f.sortie.log;
console.log(id,fuel,"v0",targetSpeed.toFixed(1),last?.sinkMps.toFixed(2),last?.fromThresholdM.toFixed(0),landings,f.finishReason);
}