import { describe, expect, it } from "vitest";
import { groundAt } from "../src/sim/airfield";
import { stepFlightItems } from "../src/sim/flight-items";
import { currentStore, remaining } from "../src/sim/loadout";
import { createSortie, refreshObjectives, stepSortie } from "../src/sim/sortie";
import { STORES, type StoreId } from "../src/sim/weapons/catalog";
import { weaponCueMarkup } from "../src/ui/weaponCues";

const neutral = { pitch:0, roll:0, yaw:0, throttle:.6, fire:false };
const switches = { gear:false, brake:false };

function attack(selection: number) {
  const state = createSortie("f16c", { preset:"guided" });
  const jet = state.aircraft[0]!;
  jet.position.set(0,2000,0);
  jet.velocity.set(0,0,180);
  jet.orientation.identity();
  Object.assign(state.sortie, { phase:"flight", weightOnWheels:false, gearDown:false, gearTicks:0 });
  const z = 2200;
  state.sortie.vehicles = [{ kind:"Tank", unit:"test", x:0, z, y:groundAt(0,z), startZ:z }];
  refreshObjectives(state.sortie,jet);
  stepSortie(state,neutral,{ ...switches, selection });
  return { state, jet };
}

describe("guided ground weapons", () => {
  it.each([[1,"agm65d"],[2,"gbu12"]] as const)("releases store %s with a target and destroys it", (selection, store: StoreId) => {
    const { state, jet } = attack(selection);
    expect(currentStore(state.sortie.stores)).toBe(store);
    expect(state.sortie.stores.designation).toBeDefined();
    expect(state.sortie.stores.designationVehicle).toBe(0);
    stepSortie(state,{ ...neutral, fire:true },switches);
    expect(state.sortie.items).toHaveLength(1);
    expect(state.sortie.items[0]).toMatchObject({ kind:"guided", store });
    expect(remaining(state.sortie.stores,selection)).toBe(1);
    for (let tick=0; tick<3000 && state.sortie.vehicles[0]!.cleared === undefined; tick++) {
      state.time = ++state.tick / 120;
      stepFlightItems(state,jet);
    }
    expect(state.sortie.vehicles[0]!.cleared).toBeDefined();
    expect(state.events.some(event => event.type === "hit" && event.detail === STORES[store].name)).toBe(true);
  });

  it("keeps a powered missile locked to a moving vehicle", () => {
    const { state, jet } = attack(1);
    stepSortie(state,{ ...neutral, fire:true },switches);
    const item = state.sortie.items[0]!;
    state.sortie.vehicles[0]!.x = 80;
    state.sortie.vehicles[0]!.z = 2240;
    stepFlightItems(state,jet);
    expect(item.target?.position.x).toBe(80);
    expect(item.target?.position.z).toBe(2240);
  });

  it("releases without guidance when a TV or IR missile has no target", () => {
    const state = createSortie("f16c", { preset:"guided" });
    const jet = state.aircraft[0]!;
    jet.position.set(0,2000,0);
    jet.velocity.set(0,0,180);
    jet.orientation.identity();
    Object.assign(state.sortie, { phase:"flight", weightOnWheels:false, gearDown:false, gearTicks:0 });
    state.sortie.vehicles = [];
    stepSortie(state,neutral,{ ...switches, selection:1 });
    stepSortie(state,{ ...neutral, fire:true },switches);
    expect(state.sortie.items).toHaveLength(1);
    expect(state.sortie.items[0]!.target).toBeUndefined();
    expect(remaining(state.sortie.stores,1)).toBe(1);
  });

  it("draws a target diamond and lock readout", () => {
    const { state, jet } = attack(2);
    const cue = weaponCueMarkup({
      state,
      own:jet,
      project:point => ({ x:point.x / 1000, y:point.y / 1000, behind:false }),
      width:1000,
      height:800,
    });
    expect(cue.markup).toContain("target-diamond");
    expect(cue.readout).toContain("LASE");
    expect(cue.readout).toContain("LOCK");
  });
});
