import { expect, it } from "vitest";
import { COMBAT_AIRFRAME_IDS } from "../src/sim/airframes";
import { cloneFlight } from "../src/sim/flight-log";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { createFreeFlight, createSortie, stepSortie, type SortieState } from "../src/sim/sortie";
import { snapshotFromMatch } from "../src/viewer";

const armed = <T extends { sortie: { stores: { safe?: boolean } } }>(state: T) => { state.sortie.stores.safe = false; return state; };

const released = {gear:false,brake:false};
const controls = (fire:boolean) => ({pitch:0,roll:0,yaw:0,throttle:0,fire});
function step(state: SortieState, ticks: number, fire = false) {
  for (let i=0; i<ticks; ++i) stepSortie(state,controls(fire),released);
}

it.each(COMBAT_AIRFRAME_IDS)("%s accepts a one-tick tap and a held trigger with no selection", id => {
  const duel = new DogfightSimulation({...neutralMerge,airframes:{"blue-1":id}});
  const modes = [
    armed(createFreeFlight(id)),
    createFreeFlight(id,[],undefined,"airborne"),
    createSortie(id),
  ];
  for (const state of [...modes,duel.state]) {
    const tick = (fire:boolean) => {
      if (state.sortie) stepSortie(state as SortieState,controls(fire),released);
      else {
        duel.setHumanControls("blue-1",controls(fire));
        duel.step();
      }
    };
    const jet = state.aircraft[0]!;
    const initial = jet.ammo;
    tick(true);
    for (let i=0; i<23; ++i) tick(false);
    expect(jet.ammo).toBe(initial-1);
    expect(state.events.filter(e => e.type === "gun-fired")).toHaveLength(1);
    expect(state.projectiles.length).toBeGreaterThan(0);
    for (let i=0; i<60; ++i) tick(true);
    const shown = snapshotFromMatch(state).tracers!.length;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(state.projectiles.length);
    const after = jet.ammo;
    expect(after).toBeLessThan(initial-2);
    for (let i=0; i<24; ++i) tick(false);
    expect(jet.ammo).toBe(after);
    expect(state.events.some(e => e.type === "hit")).toBe(false);
    expect(state.finished).toBe(false);
  }
});

it("preserves pending taps and airborne tracers across independent checkpoint restores", () => {
  const flight=createFreeFlight("f16c",[],undefined,"airborne");
  step(flight,1,true);
  const pending = cloneFlight(flight);
  step(flight,10);
  step(pending,10);
  expect(pending).toEqual(flight);
  expect(flight.projectiles.length).toBe(1);
  const copy = cloneFlight(flight);
  step(copy,16,true);
  expect(copy.projectiles[0]?.position).not.toEqual(flight.projectiles[0]?.position);
  step(flight,16,true);
  expect(copy).toEqual(flight);
});

it("a highlighted marker is never scored for a miss and impacts appear at the prop", () => {
  const state=createFreeFlight("f16c",[],undefined,"airborne");
  const jet=state.aircraft[0]!;
  const {x,y,z}=jet.position;
  const first = {kind:"Balloon" as const,x:x+45,y,z:z-100,id:1,height:y,startZ:z-100,yaw:0};
  state.sortie.vehicles.push(first,{...first,x,id:2,z:z-180});
  step(state,1,true);
  expect(state.sortie.freeFlight?.hits).toBe(0);
  step(state,5);
  expect(state.sortie.freeFlight?.hits).toBe(0);
  step(state,36);
  expect(state.sortie.vehicles[0]?.cleared).toBeUndefined();
  expect(state.sortie.vehicles[1]?.cleared).toBeDefined();
  expect(state.sortie.freeFlight?.hits).toBe(1);
  expect(snapshotFromMatch(state,0).impacts?.[0]?.[2]).toBeLessThan(z-160);
});

it("releases the last round once and never fires an empty inventory", () => {
  const state=armed(createFreeFlight("f15c"));
  const jet=state.aircraft[0]!;
  jet.ammo=1;
  step(state,120,true);
  step(state,1);
  step(state,120,true);
  expect(jet.ammo).toBe(0);
  expect(state.sortie.shotSequence).toBe(1);
  expect(state.events.filter(e=>e.type==="winchester")).toHaveLength(1);
});

it("keeps runway guidance through selections and cannot transfer a hold to the gun", () => {
  const state=createFreeFlight("fa18c",[],undefined,"final");
  const jet=state.aircraft[0]!;
  const ammo=jet.ammo;
  stepSortie(state,controls(false),{...released,selection:1});
  step(state,2,true);
  stepSortie(state,controls(true),{...released,selection:0});
  step(state,30,true);
  expect(state.sortie.freeFlight?.home).toBe(true);
  expect(state.sortie.focus).toBe(-1);
  expect(jet.ammo).toBe(ammo);
  step(state,1);
  step(state,1,true);
  step(state,20);
  expect(jet.ammo).toBe(ammo-1);
  expect(state.sortie.freeFlight?.home).toBe(true);
});
