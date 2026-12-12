import { AIRFRAMES } from "../sim/airframes";
import { airStores, PAYLOADS } from "../sim/loadout";
import { LOADOUTS, runwayMode, type Setup } from "./setup";

const sides = ["left", "right"] as const;

export function loadoutLabels(setup: Setup) {
  if (runwayMode(setup.mode)) {
    return sides.map(side => {
      const store = PAYLOADS[setup.mission[side]];
      return store.quantity ? store.code + " ×" + store.quantity : "Empty";
    });
  }
  const count = setup.mode === "quick" ? 0 : airStores(setup.weapons);
  return sides.map((_, i) => i < count ? "A/A ×1" : "Empty");
}

export function fuelPercent(setup: Setup) {
  return setup.mission.fuel ?? Math.round(AIRFRAMES[setup.aircraft].mass.startFuelFraction * 100);
}

export function loadoutSummary(setup: Setup) {
  if (!runwayMode(setup.mode)) {
    const choice = setup.mode === "quick" ? "guns" : setup.weapons;
    return LOADOUTS.find(item => item.value === choice)!.label;
  }
  return loadoutLabels(setup).join(" · ") + " · " + fuelPercent(setup) + "% fuel";
}
