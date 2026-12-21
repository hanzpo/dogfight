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
import { radians,degrees,solveIncreasing } from "./src/math";
import { approachSpeed, startInFlight } from "./src/sim/trim";
import { advanceAirbrake,airbrakeArea } from "./src/sim/airbrake";
import { AIRBRAKE_TICKS } from "./src/sim/config";
import { liftAxisLoad } from "./src/sim/air-data";
const id='f16c' as const;
const frame=airframe(id);
for(const inc of [0,.12,.16,.18,.2,.22,.24,.26,.30,.345])for(const fuel of [20,60,100])for(const approach of [11,13])for(const flareHeight of [5.5,7,8.5,10])for(const brake of [false,true]){
 const spec=frame.aero.highLift!;
 Object.assign(spec,{clZero:.205,ground:inc?{clIncrement:inc,inducedRelief:.30,marginChange:0,pivotCl:0,referenceProximity:1}:undefined});
 const f=createFreeFlight(id,[],{preset:"clean",fuel},"final"),jet=f.aircraft[0]!,s=f.sortie;
 const height=24;
 jet.position.set(BASE.x,BASE.height+height,BASE.z-TOUCHDOWN-height/FINAL_SLOPE);
 jet.airbrakeTicks=advanceAirbrake(id,0,brake,5,.22,jet.position.y,1,false);
 const config={pathRad:radians(-3),heightAboveGroundM:height,gearFraction:1,flapCommand:1,dragAreaM2:airbrakeArea(id,jet.airbrakeTicks,.22,frame.geometry.wingAreaM2)};
 const speed=approachSpeed(jet.position.y,jet.massKg,frame,radians(approach),config);
 const trim=startInFlight(jet,speed,config);
 let input={...jet.controls},t0=NaN,flareAt=0,alpha=0, vKeas=0, sink=0, level=0, peak=0, theta=0,fg=0,stick=0;
 const wing={...frame,aero:configuredAero(frame.aero,1,1)};
 const vChart=125.33*Math.sqrt(jet.massKg/(20000*.45359237));
 while(!f.finished && f.time<22 && !s.weightOnWheels) {
  const h=jet.position.y-BASE.height;
  if(f.tick%6===0){
   if(h<flareHeight && !Number.isFinite(t0)){t0=f.time;flareAt=jet.position.z-BASE.z+BASE.halfLength}
   const flare=Number.isFinite(t0),sec=flare?f.time-t0:-10;
   const target=approach+(13-approach)*clamp(sec/1,0,1);
   const {qbar}=airData(jet.position.y,jet.velocity.length());
   const scale=qbar*frame.geometry.wingAreaM2/(jet.massKg*GRAVITY_MPS2);
   const desired=radians(target)+.55*(radians(target)-jet.aoaRad)-jet.flcs.alphaIntegralRad;
   const pitch=solveIncreasing(-.6,.6,x=>pitchDemand(x,scale,wing,jet.flcs.slowTrimAlphaRad).alpha-desired,11);
   const throttle=trim.throttle*(1-clamp(sec/.65,0,1));
   input={...input,pitch,throttle,airbrake:brake};
  }
  level=liftAxisLoad(jet.aoaRad,jet.acceleration,bodyAxes(jet.orientation));
  vKeas=Math.sqrt(2*airData(jet.position.y,jet.velocity.length()).qbar/1.225)*3600/1852;
  alpha=degrees(jet.aoaRad);sink=-jet.velocity.y;theta=degrees(Math.asin(bodyAxes(jet.orientation).nose.y));
  if(Number.isFinite(t0))peak=Math.max(peak,level);
  stepSortie(f,input,{gear:false,brake:false});
 }
 const fmt=(v:number=NaN)=>+v.toFixed(2);
 console.log([inc,fuel,approach,flareHeight,+brake,fmt(alpha),fmt(theta),fmt(vKeas-vChart),fmt(sink),fmt(level),fmt(peak),fmt(s.log.last?.fromThresholdM),fmt(flareAt),s.contactFailure??'-'].join(' '));
}
