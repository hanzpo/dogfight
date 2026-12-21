import {airframe} from './src/sim/airframes.ts'
import {createFreeFlight,stepSortie} from './src/sim/sortie.ts'
import {BASE,TOUCHDOWN} from './src/sim/airfield.ts'
import {CRUISE_HEIGHT,FINAL_DISTANCE,FINAL_SLOPE} from './src/sim/flight-start.ts'
import {SORTIE_HZ} from './src/sim/runway.ts'
import {degrees} from './src/math.ts'
for (let id of ['m2000c','jas39c','f16c','fa18c','f15c','su27s','mig29a','f5e']) for(let start of ['airborne','final'])for(let fuel of [20,60,100]){
  const game=createFreeFlight(id,[],{preset:"clean",fuel},start),j=game.aircraft[0],u={...j.controls},s={gear:false,brake:false}, x0=j.position.y;
  let a0=degrees(j.aoaRad),v0=j.velocity.length(),g0=j.loadFactor; 
  for(let i=0;i<30*SORTIE_HZ;i++)stepSortie(game,u,s);
  const offset=j.position.y-(start=="airborne"?CRUISE_HEIGHT:BASE.height+(BASE.z-TOUCHDOWN-j.position.z)*FINAL_SLOPE);
  console.log(id,start,fuel,[offset,j.velocity.y,a0,degrees(j.aoaRad),v0,j.velocity.length(),g0,j.loadFactor,degrees(j.flcs.alphaIntegralRad),j.engine.fuelFlowKgS].map(x=>x.toFixed(5)).join(' '));
}
