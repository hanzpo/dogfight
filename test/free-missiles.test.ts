import { expect, it } from "vitest";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { airStart } from "../src/sim/flight-start";
import { airStore, selectionLabel } from "../src/sim/loadout";

const armed = <T extends { sortie: { stores: { safe?: boolean } } }>(state: T) => { state.sortie.stores.safe = false; return state; };

it("offers and fires carried missiles in free flight with nothing to shoot at", () => {
  const state = armed(createFreeFlight("f16c", [], { preset: "clean", loads: { f16c: { l1: { store: "aim120c", count: 1 }, r9: { store: "aim9m", count: 1 } } } }));
  airStart(state, "airborne");
  expect(state.sortie.stores.air).toEqual(["aim120c", "aim9m"]);
  const idle = { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: false };
  stepSortie(state, idle, { gear: false, brake: false, selection: "next" });
  expect(airStore(state.sortie.stores)).toBe("aim120c");
  expect(selectionLabel(state.sortie.stores)).toContain("AIM-120");
  for (let i = 0; i < 240; i++) stepSortie(state, { ...idle, fire: i < 30 }, { gear: false, brake: false });
  expect(state.aircraft[0]!.alive).toBe(true);
  expect(state.sortie.stores.inventory.find(entry => entry.store === "aim120c")!.remaining).toBe(0);
});
