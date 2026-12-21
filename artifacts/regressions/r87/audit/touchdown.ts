import { radians,solveIncreasing } from '../../../../src/math';
import { airframe } from '../../../../src/sim/airframes';
import { wheelStations,wheelCentre } from '../../../../src/sim/gear-geometry';
import { steadyFlight } from '../../../../src/sim/trim';
import { GRAVITY_MPS2 } from '../../../../src/sim/atmosphere';
const a=radians(13);
const frame=airframe('f16c'), w=wheelStations('f16c')[0]!,main=wheelCentre(w,1,0);
const heightAboveGroundM=w.radius+main.down*Math.cos(a)-main.forward*Math.sin(a);
const cfg={gearFraction:1,flapCommand:1,heightAboveGroundM};
for(const inc of [.30,.32,.33,.34,.345,.347,.35,.36]) {
 Object.assign(frame.aero.highLift,{clZero:.205,ground:{clIncrement:inc,inducedRelief:.30,marginChange:0,pivotCl:0,referenceProximity:1}});
 let ref=[125.33,128.6,131.76,134.74,137.61,140.43,143.25,146.02,148.70,151.30,153.83];
 const diffs=ref.map((v,i)=>{
  const weight=(20+i)*1000*.45359237*GRAVITY_MPS2;
  const tas=solveIncreasing(20,115,speed=>{
    const ff=steadyFlight(0,speed,frame,cfg);return ff.forces(a,ff.thrust(0)).normal-weight;
  });
  return tas*3600/1852-v;
 });
 console.log(inc,heightAboveGroundM.toFixed(3), Math.sqrt(diffs.reduce((s,x)=>s+x*x,0)/diffs.length).toFixed(3),Math.min(...diffs).toFixed(3),Math.max(...diffs).toFixed(3));
}
