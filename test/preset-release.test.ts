import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { remaining } from "../src/sim/loadout";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { STORES } from "../src/sim/weapons/catalog";
import { presets } from "../src/sim/weapons/loadouts";

const level = { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: false };
const switches = { gear: false, brake: false };

describe("ground presets", () => {
  it.each(AIRFRAME_IDS.flatMap((id) => presets(id, "ground").filter((preset) => preset.id !== "clean").map((preset) => [id, preset.id] as const)))(
    "%s %s releases every bomb and rocket and flies on", (id, presetId) => {
      const state = createFreeFlight(id, [], { preset: presetId }, "airborne");
      const stores = state.sortie.stores;
      expect(stores.groups.length).toBeGreaterThan(0);
      let released = 0;
      for (let index = 1; index <= stores.groups.length; index++) {
        const store = stores.groups[index - 1]!;
        const total = remaining(stores, index);
        const spec = STORES[store];
        expect(total, store).toBe(stores.inventory.filter((entry) => entry.store === store)
          .reduce((sum, entry) => sum + (spec.kind === "rockets" ? spec.rounds * entry.count : entry.count), 0));
        stepSortie(state, level, { ...switches, selection: index });
        for (let step = 0; step < 4_000 && remaining(stores, index) > 0; step++) {
          stepSortie(state, { ...level, fire: spec.kind === "rockets" || step % 2 === 0 }, switches);
        }
        expect(remaining(stores, index), store).toBe(0);
        released += total;
      }
      expect(released).toBeGreaterThan(0);
      expect(state.aircraft[0]!.alive).toBe(true);
      expect(state.aircraft[0]!.damage.hitsTaken).toBe(0);
    });
});
