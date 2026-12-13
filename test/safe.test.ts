import { expect, it } from "vitest";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { equip, pollTrigger, selectStore, selectionLabel } from "../src/sim/loadout";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";

it("puts a safe position at the end of the mission selector and kills the trigger there", () => {
  const stores = equip("f16c", { preset: "clean", loads: { f16c: { l1: { store: "aim9m", count: 1 } } } });
  const seen: string[] = [];
  for (let i = 0; i < 4; i++) { selectStore(stores, "next"); seen.push(selectionLabel(stores)); }
  expect(seen).toEqual(["AIM-9M", "SAFE", "GUN", "AIM-9M"]);
  selectStore(stores, "safe");
  expect(pollTrigger(stores, true)).toBeUndefined();
  selectStore(stores, 0);
  expect(stores.safe).toBe(false);
  expect(pollTrigger(stores, true)).toBeUndefined();
  pollTrigger(stores, false);
  expect(pollTrigger(stores, true)).toEqual({ kind: "gun" });
});

it("fires nothing in a flight while safe", () => {
  const state = createFreeFlight("f16c", [], { preset: "clean", loads: { f16c: { l1: { store: "aim9m", count: 1 } } } }, "airborne");
  const held = { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: true, missile: true };
  stepSortie(state, held, { gear: false, brake: false, selection: "safe" });
  for (let i = 0; i < 120; i++) stepSortie(state, held, { gear: false, brake: false });
  expect(state.projectiles).toHaveLength(0);
  expect(state.missiles).toHaveLength(0);
  expect(state.aircraft[0]!.ammo).toBe(511);
});

it("cycles the duel selector through safe", () => {
  const input = new PilotInput({ ...DEFAULT_SETTINGS });
  const dt = 1 / 120;
  const order: string[] = [];
  for (let i = 0; i < 4; i++) {
    input.queueStore("next");
    input.sample(dt, 2, 1);
    order.push(input.airPrimary);
  }
  expect(order).toEqual(["missile", "safe", "gun", "missile"]);
  input.queueStore("safe");
  input.setKey("Space", true);
  expect(input.sample(dt, 2, 1)).toMatchObject({ fire: false, missile: false });
});
