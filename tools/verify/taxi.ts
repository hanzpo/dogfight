import { strict as assert } from "node:assert";
import { clamp } from "../../src/math";
import { BASE, onRunway, paved, RAMP } from "../../src/sim/airfield";
import { AIRFRAME_IDS } from "../../src/sim/airframes";
import { bodyAxes } from "../../src/sim/flight-model";
import { GEAR_LAYOUT, STRUT_TRAVEL, wheelCentre, wheelStations } from "../../src/sim/gear-geometry";
import { SORTIE_HZ } from "../../src/sim/runway";
import { createFreeFlight, stepSortie } from "../../src/sim/sortie";

// Independent centreline samples at roughly one metre intervals. Exercise
// the stand lead-out, both turns, the full length of the connector and a
// stop on 36. All feedback lives here. The simulation only sees controls.
const path: [number,number][] = [];
for (let z=RAMP.z; z<=1271; z++) {
  const u=clamp((z-RAMP.z-RAMP.straight)/RAMP.turn,0,1);
  path.push([RAMP.x-(RAMP.x-162)*u*u*(3-2*u),z]);
}
for (let i=1; i<=46; i++) {
  const phi=i*Math.PI/92;
  path.push([133+29*Math.cos(phi),1271+29*Math.sin(phi)]);
}
for (let x=132; x>=40; x--) path.push([x,1300]);
for (let i=1; i<=60; i++) {
  const phi=i*Math.PI/120;
  path.push([39.7-38*Math.sin(phi),1262+38*Math.cos(phi)]);
}
for (let z=1261; z>=1140; z--) path.push([1.7,z]);

const offsets = Array.from({length:16},(_,i)=>[10*Math.cos(i*Math.PI/8),10*Math.sin(i*Math.PI/8)] as const);
let maxError=0, runs=0, checks=0;
for (const id of AIRFRAME_IDS) for (const fuel of [20,60,100]) {
  const flight=createFreeFlight(id,[],{preset:"clean",fuel},"ramp");
  const jet=flight.aircraft[0]!, gear=GEAR_LAYOUT[id], wheels=wheelStations(id);
  let i=0, brake=false, yaw=0, throttle=0;
  const error = (j:number)=>Math.hypot(path[j]![0]+BASE.x-jet.position.x,path[j]![1]+BASE.z-jet.position.z);
  for (let tick=0; tick<240*SORTIE_HZ; tick++) {
    assert(!flight.finished && flight.sortie.weightOnWheels, id+" lost contact");
    while (i+1<path.length && error(i+1)<error(i)) i++;
    maxError=Math.max(maxError,error(i));
    if (tick%3===0) {
      const axes=bodyAxes(jet.orientation);
      const [tx,tz]=path[Math.min(i+12,path.length-1)]!;
      const dx=tx+BASE.x-jet.position.x, dz=tz+BASE.z-jet.position.z;
      const curvature=2*(dx*axes.right.x+dz*axes.right.z)/(dx*dx+dz*dz);
      yaw=clamp(Math.atan((gear.nose-gear.main)*curvature)/.41,-1,1);
      const stop=i>path.length-40;
      const v=jet.velocity.length();
      throttle=stop ? 0 : clamp((6.5-v)*.075,0,.13);
      brake=stop || v>8.2;
      for (const [index,station] of wheels.entries()) {
        const w=wheelCentre(station,1,flight.sortie.compression[index]!);
        const x=jet.position.x+axes.nose.x*w.forward+axes.right.x*w.right+axes.down.x*w.down;
        const z=jet.position.z+axes.nose.z*w.forward+axes.right.z*w.right+axes.down.z*w.down;
        assert(paved(x,z),id+" ran off the pavement");
        ++checks;
        if (tick%30===0) for (const [a,b] of offsets) {
          assert(paved(x+a,z+b),id+" has under 10 m clearance at "+x+", "+z);
        }
      }
      if (stop && v<.04) break;
    }
    stepSortie(flight,{yaw,throttle,roll:0,pitch:0,fire:false},{gear:false,brake});
  }
  assert(i>path.length-40 && jet.velocity.length()<.04 && onRunway(jet.position.x,jet.position.z));
  // Heading is horizontal. The nose strut can still be compressed when
  // the wheels first stop, especially with a high CG and short wheelbase.
  const {nose} = bodyAxes(jet.orientation);
  assert(Math.abs(Math.atan2(nose.x, -nose.z)) < .001, id+" stopped off heading");
  const stopped = jet.position.clone();
  for (let t=0; t<3*SORTIE_HZ; t++) {
    assert(flight.sortie.compression.every(x => x > 0 && x < STRUT_TRAVEL), id+" unloaded or bottomed a strut");
    stepSortie(flight,{yaw:0,throttle:0,roll:0,pitch:0,fire:false},{gear:false,brake:true});
  }
  assert(!flight.finished && jet.position.distanceTo(stopped)<.2 && jet.velocity.length()<.01, id+" did not settle");
  assert(bodyAxes(jet.orientation).nose.z<-.999);
  ++runs;
}
assert(maxError<1.25,"Path error "+maxError);
console.log(runs+" ramp starts stopped on 36. Worst distance to a path sample "+maxError.toFixed(3)+" m.");
console.log(checks+" wheel centres on pavement. All sampled 10 m clearance rings on pavement.");
