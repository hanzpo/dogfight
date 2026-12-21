import { degrees,radians } from './src/math';
import { airframe, type AirframeId } from './src/sim/airframes';
import { createFreeFlight,stepSortie } from './src/sim/sortie';
import { bodyAxes } from './src/sim/flight-model';
import { GEAR_LAYOUT } from './src/sim/gear-geometry';
import { BASE } from './src/sim/airfield';
import { FLIGHT_DT } from './src/sim/config';
const fmt=(v:number,d=1)=>v.toFixed(d);
for(const id of ['fa18c','f16c'] as const) {
 const f16=id==='f16c', frame=airframe(id);
 const aero=frame.aero;
 if(f16) Object.assign(aero,{clZero:.097,clAlpha:3.54,clMax:1.89,clMaxAlphaRad:radians(36)});
 Object.assign(aero,{highLift:{travelRad:radians(f16?20:45),intermediate:f16?undefined:2/3,strokeS:f16?3:2.5,fullThroughPa:11000,clZero:f16?.27:.728,clAlpha:f16?3.54:4.3,inducedK:aero.inducedK}});
 for(const flap of (f16?[1]:[2/3,1]))for(const fuel of [20,60,100])for(const [trigger,stick] of [[0,0],[55,.4],[70,.3],[70,.5],[75,.14],[75,.3],[85,.14],[100,.4]]) {
   const f=createFreeFlight(id,[],{fuel} as any);
   const jet=f.aircraft[0]!, gear=f.sortie; gear.flapCommand=jet.flcs.flapFraction=flap;
   const power={...jet.controls,throttle:1};
   let nose=0,air=0,t=0,theta=0,theta1=0,q=0,q1=0,tail=100,speed=0,lastSpeed=0;
   const si=jet.massKg;
   while(f.time<40&&!f.finished){
     speed=jet.velocity.length();
     const pitch=speed<trigger?0:air?0:stick;
     stepSortie(f,{...power,pitch},{brake:false,gear:false});
     const pitchDeg=degrees(Math.asin(bodyAxes(jet.orientation).nose.y));
     const qDeg=degrees(jet.angularVelocity.y);
     if(!nose && gear.compression[1]===0 && gear.compression[0]!>0)nose=speed;
     if(!air && !gear.weightOnWheels) {air=speed;t=f.time;theta=pitchDeg;q=qDeg}
     if(air&&f.time<t+.1)q1=Math.max(q1,qDeg);
     const height=jet.position.y-BASE.height;
     for(const [x,y,z] of GEAR_LAYOUT[id].probes) tail=Math.min(tail,height+y*Math.cos(radians(pitchDeg))+z*Math.sin(radians(pitchDeg)));
     if(air&&f.time>=t+1) {theta1=pitchDeg;break;}
   }
   console.log([id,fmt(flap,2),fuel,fmt(si,0),trigger,stick,fmt(nose),fmt(air),fmt(air*1.94384),fmt(theta),fmt(theta1),fmt(q),fmt(q1-q),fmt(tail,2),gear.contactFailure??'ok'].join(' '));
 }
}
