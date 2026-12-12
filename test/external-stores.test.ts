import { describe, expect, it } from "vitest";
import { carriedStores, totalFuelKg } from "../src/sim/external-stores";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { SORTIE_HZ } from "../src/sim/runway";
import { STORES } from "../src/sim/weapons/catalog";
import { tankFuelKg } from "../src/sim/weapons/inventory";
import type { ControlInput } from "../src/sim/types";

const cruise: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 1, fire: false };
const switches = { gear: false, brake: false };

function airborne(preset: string) {
  const state = createFreeFlight("f16c", [], { preset }, "airborne");
  state.sortie.phase = "flight";
  return state;
}

describe("external tanks", () => {
  it("fill each tank with its usable fuel", () => {
    const state = airborne("strike");
    const jet = state.aircraft[0]!;
    const tanks = carriedStores(state, jet)!.filter((entry) => STORES[entry.store].kind === "tank");
    expect(tanks.map((entry) => entry.fuelKg)).toEqual([1_120, 1_120]);
    expect(totalFuelKg(state, jet)).toBeCloseTo(jet.engine.fuelKg + 2_240, 9);
  });

  it("burn first and then leave the internal fuel to the engine", () => {
    const state = airborne("strike");
    const jet = state.aircraft[0]!;
    const inventory = state.sortie.stores.inventory;
    const internal = jet.engine.fuelKg;
    const total = totalFuelKg(state, jet);
    for (let i = 0; i < 5 * SORTIE_HZ; i++) stepSortie(state, cruise, switches);
    expect(jet.engine.fuelKg).toBe(internal);
    expect(tankFuelKg(inventory)).toBeLessThan(2_240);
    expect(totalFuelKg(state, jet)).toBeLessThan(total);
    for (const entry of inventory) if (entry.fuelKg) entry.fuelKg = 1;
    for (let i = 0; i < 5 * SORTIE_HZ; i++) stepSortie(state, cruise, switches);
    expect(tankFuelKg(inventory)).toBe(0);
    expect(jet.engine.fuelKg).toBeLessThan(internal - 1);
  });

  it("are part of a duel jet's fuel and reach the agents' telemetry", () => {
    const sim = new DogfightSimulation({ ...neutralMerge, weapons: "full" });
    const jet = sim.state.aircraft[0]!;
    const internal = jet.engine.fuelKg;
    expect(tankFuelKg(jet.stores.inventory)).toBe(2_240);
    for (let i = 0; i < 2 * SORTIE_HZ; i++) sim.step();
    expect(jet.engine.fuelKg).toBe(internal);
    expect(sim.summary().aircraft[0]!.fuelRemainingKg).toBeGreaterThan(internal + 2_000);
  });
});
