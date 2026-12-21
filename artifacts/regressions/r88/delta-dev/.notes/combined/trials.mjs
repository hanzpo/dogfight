import {Vector3} from 'three';
import {degrees as d,radians as r} from './src/math.ts';
import {airframe} from './src/sim/airframes.ts';
import {createFreeFlight,stepSortie} from './src/sim/sortie.ts';
import {stepAircraft} from './src/sim/flight-model.ts';
import {createAircraft} from './src/sim/aircraft.ts';
import {bodyAxes} from './src/sim/rigid-body.ts';
import {BASE} from './src/sim/airfield.ts';
import {GEAR_LAYOUT} from './src/sim/gear-geometry.ts';
import {atmosphere} from './src/sim/atmosphere.ts';
import {startInFlight} from './src/sim/trim.ts';
import {liftCoefficient as cl,alphaForLiftCoefficient as inv} from './src/sim/aero.ts';
import {trimFlight} from './src/sim/trim.ts';
function approach(id) {
 const f=airframe(id),rates=[120,130,140,150];
 const mass=id==='jas39c'?8240:9396;
 const tr=v=>trimFlight(0,v*1852/3600,mass,f,{pathRad:r(-3),gearFraction:1});
 const elev=[10,12,14,15,18,20,26].map(a=>cl(r(a),f.aero).toFixed(3)).join('/');
 let err=0,mins=1e6;
 for(let x=-1000;x<1000;x++){
   const a=f.aero.clMaxAlphaRad*(x/1000), b=a+f.aero.clMaxAlphaRad/1000;
   const delta=cl(b,f.aero)-cl(a,f.aero);
   mins=Math.min(mins,delta);
   err=Math.max(err,Math.abs(a-inv(cl(a,f.aero),f.aero)));
 }
 if(mins<=0||err>1e-6)throw Error(id+' slope: '+mins+' inv '+err);
 return ['CL@10/12/14/15/18/20/26',elev,'trim@120/130/140/150kt',rates.map(v=>d(tr(v).alphaRad).toFixed(2)).join('/')];
}
function initial(id) {
 let dec=0,turn=0,yaw=0,amax=0;
 for(let start of ["airborne","final"]) for(let fuel=20;fuel<=100;fuel++){
    const game=createFreeFlight(id,[],{preset:'clean',fuel},start);
    const j=game.aircraft[0];
    if(start==='final') amax=Math.max(amax,d(j.aoaRad));
    stepSortie(game,{...j.controls},sw);
    dec=Math.max(dec,j.acceleration.length());
    turn=Math.max(turn,j.angularVelocity.length());
 }
 const f=airframe(id), pp=(...xs)=>xs.map(x=>x.toFixed(3)).join('/');
 const {alphaRad:a,deltaCl:y,slope}=f.aero.liftKnot;
 const m=[-1,1].map(z=>slope*(f.aero.clMaxAlphaRad-a)/(f.aero.clMax-z*f.aero.clZero-y));
 if(!m.every(v=>v>0&&v<=3))throw Error('monotone');
 let err=0;
 for(let i=-4096;i<=4096;i++){const a=i*f.aero.clMaxAlphaRad/4096;err=Math.max(err,Math.abs(inv(cl(a,f.aero),f.aero)-a));}
 console.log('starts',id,amax.toFixed(2),dec.toExponential(2),turn.toExponential(2),'m',pp(...m),'err',err.toExponential(2));
}
const motion={throttle:1,pitch:0,roll:0,yaw:0,fire:false}, sw={brake:false,gear:false};
const sky={groundHeightM:0,weightOnWheels:false,dragAreaM2:0};
const dt=1/120;
function launch(id,stick,speed=85,fuel=60,release=false){
 const game=createFreeFlight(id,[],{preset:'clean',fuel});
 const j=game.aircraft[0],s=game.sortie;
 const hull=GEAR_LAYOUT[id].probes;
 let off=-1,rise=0,q0=0,v=0,theta=0,gap=1e5,peak=0,climb=0;
 for(let n=0;n<120*30&&!game.finished;n++){
  const pull=j.velocity.length()>=speed&&(off<0||!release);
  stepSortie(game,{...motion,pitch:pull?stick:0},sw);
  const {nose,right,up}=bodyAxes(j.orientation);
  const q=d(j.angularVelocity.y);
  for(const [x,y,z] of hull)gap=Math.min(gap,j.position.y-BASE.height+x*right.y+y*up.y+z*nose.y);
  if(off<0&&!s.weightOnWheels){off=n;v=j.velocity.length();q0=q;theta=d(Math.asin(nose.y));}
  if(off>=0){
    if(n-off<=12)rise=Math.max(rise,q-q0);
    if(n-off<=60)peak=Math.max(peak,q);
    if(n-off>=120){climb=j.velocity.y;break}
  }
 }
 return {v,theta,q0,rise,peak,gap:gap*100,climb,fail:game.finishReason||off<0};
}
function slow(id,kind,lift=1.15,time=4){
 const h=1600;
 const jet=createAircraft({id:'probe',team:'blue',headingDeg:0,position:new Vector3(0,h,0)},id);
 const area=airframe(id).geometry.wingAreaM2;
 const v=Math.sqrt(2*jet.massKg*9.80665/(atmosphere(h).densityKgM3*area*lift));
 const trim=startInFlight(jet,v);
 if(!trim.feasible)throw Error('Unreachable trim '+id);
 let beta=0,maxRoll=0,maxPitch=0,maxAlpha=0,minAlpha=1e5,departure=0,maxG=0,drift=0;
 for(let i=0;i<time/dt;i++){
 const t=i*dt;
 jet.commandedControls.roll=kind==='roll'&&t<2?1:kind==='reverse'&&t<2?(t<1?1:-1):0;
 jet.commandedControls.pitch=kind==='reverse'?1:kind==='pulse'&&t<.5?.14:0;
 stepAircraft(jet,dt,sky);
 beta=Math.max(beta,d(Math.abs(jet.sideslipRad)));maxRoll=Math.max(maxRoll,d(Math.abs(jet.angularVelocity.x)));
 maxPitch=Math.max(maxPitch,d(Math.abs(jet.angularVelocity.y)));
 maxAlpha=Math.max(maxAlpha,d(jet.aoaRad));minAlpha=Math.min(minAlpha,d(jet.aoaRad));maxG=Math.max(maxG,jet.loadFactor);
 if(jet.flcs.departed)departure=1;
 drift=Math.max(drift,Math.abs(jet.velocity.y));
 }
 return {v,trim:d(trim.alphaRad),beta,maxRoll,maxPitch,maxAlpha,minAlpha,departure,maxG,drift,lastRoll:d(jet.angularVelocity.x),lastPitch:d(jet.angularVelocity.y)};
}
function stress(id){
 let dep=0,alpha=0,beta=0,g=0,rate=0;
 for(const h of [1000,4000,9500])for(const speed of [70,120,180,250,320,410])for(const roll of [0,1])for(const pitch of [-1,.5,1]){
 const j=createAircraft({id:'stress',team:'blue',headingDeg:0,position:new Vector3(0,h,0)},id);
 startInFlight(j,speed);
 j.commandedControls={...motion,roll,pitch};
 let was=false;
 for(let i=0;i<360;i++){
  stepAircraft(j,dt,sky);
  was ||=j.flcs.departed;
  alpha=Math.max(alpha,d(Math.abs(j.aoaRad)));beta=Math.max(beta,d(Math.abs(j.sideslipRad)));
  g=Math.max(g,Math.abs(j.loadFactor));rate=Math.max(rate,j.angularVelocity.length());
 }
 if(was)dep++;
 }
 return {dep,alpha,beta,g,rate};
}
for(const id of ['m2000c','jas39c']){
 const mode='integrated';
 console.log(id,mode,...approach(id));initial(id);
 const A=launch(id,.14),B=launch(id,.4,55),C=launch(id,1,55),R=slow(id,'roll',1.15,3),X=slow(id,'reverse',1.15,3),D=slow(id,'none',1.35),P=slow(id,'pulse'),S=stress(id);
 const accents=[];
 for(const fuel of [20,60,100])for(const release of [false,true])for(const speed of [70,85,100])for(const stick of [.12,.14,.18,.22,.35])accents.push(launch(id,stick,speed,fuel,release));
 const F=accents.filter(a=>a.fail).length, maxRise=Math.max(...accents.map(a=>a.rise)),minGap=Math.min(...accents.map(a=>a.gap));
 const pp=(...xs)=>xs.map(x=>x.toFixed(2)).join('/');
 console.log(id,mode,'A',pp(A.v,A.theta,A.rise,A.peak,A.gap,A.climb),'B',pp(B.v,B.gap),'C',C.fail?'strike':pp(C.gap),'R',pp(R.beta,R.maxRoll,R.lastRoll),'X',pp(X.beta,X.maxRoll,X.departure,X.maxAlpha),'D',pp(D.drift),'P',pp(P.maxPitch,P.maxAlpha,P.lastPitch),'S',pp(S.dep,S.alpha,S.beta,S.g),'multi',pp(F,maxRise,minGap));
 }
