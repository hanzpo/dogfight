import { expect, it } from "vitest";
import { Vector3 } from "three";
import { airframe } from "../src/sim/airframes";
import { hitVolumesFor } from "../src/sim/damage";
import { SORTIE_HZ } from "../src/sim/runway";
import { createSortie, stepSortie } from "../src/sim/sortie";

const idle={pitch:0,roll:0,yaw:0,throttle:0,fire:false};
const switches={gear:false,brake:true};
it("nearby course effects can miss for longer than the former damage timer",()=>{
  const state=createSortie("f16c"),jet=state.aircraft[0]!;
  // Keep both sources nearby without changing their timing or game rules.
  for (const v of state.sortie.vehicles) if (v.kind==="AAA" || v.kind==="SAM") {
    Object.assign(v,{x:jet.position.x,y:jet.position.y-2,z:jet.position.z-1100});
  }
  for(let i=0;i<8*SORTIE_HZ;i++) stepSortie(state,idle,switches);
  expect(state.sortie.particles.length).toBeGreaterThan(0);
  expect(jet.damage.hitsTaken).toBe(0);
  expect(jet.damage.integrity).toBe(1);
});

it("a contact damages only the touched part and each effect is spent once",()=>{
  const state=createSortie("f16c"),jet=state.aircraft[0]!;
  const left=hitVolumesFor(airframe(jet.airframe)).volumes.find(v=>v.subsystem==="left-wing")!;
  const [x,y,z]=left.offset;
  const centre=new Vector3(-x,y,z).applyQuaternion(jet.orientation).add(jet.position);
  for (let i=1;i<=2;i++) {
    state.sortie.particles.push({id:i,source:"AAA",position:centre.clone(),
      previousPosition:centre.clone(),velocity:new Vector3(),age:0});
    stepSortie(state,idle,switches);
    stepSortie(state,idle,switches);
    expect(jet.damage.hitsTaken).toBe(i);
    expect(jet.damage.subsystems["left-wing"]).toBeCloseTo(1-i*left.subsystemLoss);
    expect(jet.damage.subsystems["right-wing"]).toBe(1);
    expect(jet.alive).toBe(true);
  }
});

it("requires contact with every objective plus runway recovery to win",()=>{
  const state=createSortie("f16c");
  const s=state.sortie,jet=state.aircraft[0]!;
  // A test fixture starts one scene object in contact with each prop.
  // Only the normal simulation can update completion, score and winner.
  for(const [i,v] of s.vehicles.entries()) {
    const position=new Vector3(v.x,v.y+1,v.z);
    s.items.push({id:i,kind:"bomb",store:"mk82",position,previousPosition:position.clone(),velocity:new Vector3(),age:5});
  }
  stepSortie(state,idle,switches);
  expect(s.items.length).toBe(0);
  expect(s.vehicles.every(v=>v.cleared===state.time)).toBe(true);
  expect(state.events.filter(e=>e.type==="hit")).toHaveLength(5);
  expect(state.finished).toBe(false);
  expect(jet.alive).toBe(true);
  s.phase="rollout";
  for(let i=0;i<SORTIE_HZ && !state.finished;i++) stepSortie(state,idle,switches);
  expect(state.winnerId).toBe(jet.id);
});
