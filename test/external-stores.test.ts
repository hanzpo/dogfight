import { describe, expect, it } from "vitest";
import { carriedStores, totalFuelKg } from "../src/sim/external-stores";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { SORTIE_HZ } from "../src/sim/runway";
import { STORES } from "../src/sim/weapons/catalog";
import { tankFuelKg, type StationStore } from "../src/sim/weapons/inventory";
import { clientMessage } from "../src/net/protocol";
import { PilotInput } from "../src/ui/input/pilot-input";
import { Group, type Object3D } from "three";
import { airframe } from "../src/sim/airframes";
import { mountStations, viewerStations, type StoreModels } from "../src/viewer/stores";
import type { ControlInput } from "../src/sim/types";

const cruise: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 1, fire: false };
const switches = { gear: false, brake: false };

function airborne(preset: string) {
  const state = createFreeFlight("f16c", [], { preset }, "airborne");
  state.sortie.phase = "flight";
  return state;
}

const kinds = (inventory: readonly StationStore[]) =>
  inventory.filter((entry) => entry.remaining > 0).map((entry) => STORES[entry.store].kind);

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

describe("jettison", () => {
  it("drops the tanks, then the bombs, and keeps the missiles", () => {
    const state = airborne("strike");
    const jet = state.aircraft[0]!;
    const inventory = state.sortie.stores.inventory;
    expect(new Set(kinds(inventory))).toEqual(new Set(["missile", "bomb", "tank"]));

    stepSortie(state, { ...cruise, jettison: true }, switches);
    expect(new Set(kinds(inventory))).toEqual(new Set(["missile", "bomb"]));
    expect(tankFuelKg(inventory)).toBe(0);
    expect(totalFuelKg(state, jet)).toBe(jet.engine.fuelKg);
    expect(state.events.filter((event) => event.type === "jettison").map((event) => event.detail)).toEqual(["tanks"]);

    for (let i = 0; i < SORTIE_HZ; i++) stepSortie(state, { ...cruise, jettison: true }, switches);
    expect(new Set(kinds(inventory))).toEqual(new Set(["missile", "bomb"]));

    stepSortie(state, cruise, switches);
    stepSortie(state, { ...cruise, jettison: true }, switches);
    expect(kinds(inventory).every((kind) => kind === "missile")).toBe(true);
    expect(kinds(inventory)).toHaveLength(4);

    stepSortie(state, cruise, switches);
    stepSortie(state, { ...cruise, jettison: true }, switches);
    expect(kinds(inventory)).toHaveLength(4);
    expect(state.events.filter((event) => event.type === "jettison")).toHaveLength(2);
  });

  it("lets jettisoned stores fall away on the model, and only those", () => {
    const state = airborne("strike");
    const inventory = state.sortie.stores.inventory;
    const models = { part: () => new Group(), version: 0 } as unknown as StoreModels;
    const update = mountStations(new Group(), airframe("f16c"), models);
    const dropped: Object3D[] = [];
    const onDrop = (store: Object3D) => dropped.push(store);
    update(viewerStations(inventory), undefined, onDrop);

    const bomb = inventory.find((entry) => STORES[entry.store].kind === "bomb")!;
    bomb.remaining -= 1;
    update(viewerStations(inventory), undefined, onDrop);
    expect(dropped).toHaveLength(0);

    stepSortie(state, { ...cruise, jettison: true }, switches);
    const tanks = inventory.filter((entry) => STORES[entry.store].kind === "tank");
    expect(viewerStations(inventory)!.filter((station) => station.dropped).map((station) => station.station))
      .toEqual(tanks.map((entry) => entry.station));
    update(viewerStations(inventory), undefined, onDrop);
    expect(dropped).toHaveLength(tanks.reduce((sum, entry) => sum + entry.count, 0));
    update(viewerStations(inventory), undefined, onDrop);
    expect(dropped).toHaveLength(tanks.reduce((sum, entry) => sum + entry.count, 0));
  });

  it("takes rocket pods off the model and stops them firing", () => {
    const state = airborne("cas");
    const inventory = state.sortie.stores.inventory;
    stepSortie(state, { ...cruise, jettison: true }, switches);
    stepSortie(state, cruise, switches);
    stepSortie(state, { ...cruise, jettison: true }, switches);
    const stations = viewerStations(inventory)!;
    for (const station of stations) {
      expect(station.loaded.some(Boolean), station.station).toBe(STORES[station.store].kind === "missile");
    }
    stepSortie(state, { ...cruise, fire: true }, { ...switches, selection: 1 });
    expect(state.sortie.items).toHaveLength(0);
  });

  it("works in a duel and leaves the air-to-air missiles", () => {
    const sim = new DogfightSimulation({ ...neutralMerge, weapons: "full" });
    const jet = sim.state.aircraft[0]!;
    const missiles = jet.stores.missiles;
    sim.setHumanControls(jet.id, { ...cruise, jettison: true });
    sim.step();
    expect(kinds(jet.stores.inventory!).includes("tank")).toBe(false);
    expect(tankFuelKg(jet.stores.inventory)).toBe(0);
    expect(jet.stores.missiles).toBe(missiles);
    expect(sim.summary().aircraft[0]!.fuelRemainingKg).toBe(jet.engine.fuelKg);
    sim.setHumanControls(jet.id, cruise);
    sim.step();
    sim.setHumanControls(jet.id, { ...cruise, jettison: true });
    sim.step();
    expect(jet.stores.missiles).toBe(missiles);
    expect(sim.state.aircraft[1]!.stores.inventory!.some((entry) => STORES[entry.store].kind === "tank" && entry.remaining)).toBe(true);
  });

  it("is on the J key, and the online input carries it", () => {
    const input = new PilotInput();
    input.setKey("KeyJ", true);
    expect(input.sample(1 / SORTIE_HZ).jettison).toBe(true);
    input.setKey("KeyJ", false);
    expect(input.sample(1 / SORTIE_HZ).jettison).toBeUndefined();
    const message = clientMessage.parse({ type: "input", tick: 1, controls: { ...cruise, jettison: true } });
    expect(message.type === "input" && message.controls.jettison).toBe(true);
  });
});
