import { approachSpeed,trimFlight } from '../../../../src/sim/trim';
import { radians,degrees } from '../../../../src/math';
import { airframe } from '../../../../src/sim/airframes';
import { atmosphere } from '../../../../src/sim/atmosphere';
const table=[[117,119,121,124,126,128,130,133,135,137,139,141,143,145,147,149],[126,129,131,134,136,139,141,144,146,148,151,153,155,157,159,161],[131,134,136,139,141,144,146,149,151,153,156,158,160,162,165,167]];
const stats=(d:number[])=>({n:d.length,min:Math.min(...d),max:Math.max(...d),rms:Math.sqrt(d.reduce((a,b)=>a+b*b,0)/d.length)});
for(const h of [0,500,2000,4000]){
 const f=airframe("fa18c"), normal=[], mech=[]; const rho=atmosphere(h).densityKgM3;
 for(const [idx,row] of table.entries())for(const [i,ref] of row.entries()){
 const cfg={pathRad:radians(-3),gearFraction:1,flapCommand:idx===0?1:2/3};const mass=(24000+1000*i)*.45359237; const alpha=radians(idx===2?7:8.1);
 const v=approachSpeed(h,mass,f,alpha,cfg); const trim=trimFlight(h,v,mass,f,cfg);
 if(!trim.feasible||Math.abs(trim.alphaRad-alpha)>1e-6)throw Error("trim");
 const d=v*(3600/1852)*Math.sqrt(rho/1.225)-ref;(idx===2?mech:normal).push(d);
 }
 console.log({h,normal:stats(normal),mech:stats(mech)});
}
