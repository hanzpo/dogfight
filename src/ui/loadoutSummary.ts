import { AIRFRAMES, isCombatAirframeId } from "../sim/airframes";
import { airStores, missionLoad } from "../sim/loadout";
import { describeLoad, duelLoad, preset } from "../sim/weapons/loadouts";
import { LOADOUTS, runwayMode, type Setup } from "./setup";

export function loadoutTitle(setup: Setup) {
  return isCombatAirframeId(setup.aircraft) ? "Loadout" : "Fuel";
}

export function loadoutLabels(setup: Setup) {
  if (!isCombatAirframeId(setup.aircraft)) return [];
  if (runwayMode(setup.mode)) return [describeLoad(missionLoad(setup.aircraft, setup.mission)) || "Gun only"];
  const count = setup.mode === "quick" ? 0 : airStores(setup.weapons);
  return count ? [describeLoad(duelLoad(setup.aircraft, setup.weapons))] : ["Gun only"];
}

export function fuelPercent(setup: Setup) {
  return setup.mission.fuel ?? Math.round(AIRFRAMES[setup.aircraft].mass.startFuelFraction * 100);
}

export function loadoutSummary(setup: Setup) {
  if (!isCombatAirframeId(setup.aircraft)) return fuelPercent(setup) + "%";
  if (!runwayMode(setup.mode)) {
    const choice = setup.mode === "quick" ? "guns" : setup.weapons;
    return LOADOUTS.find(item => item.value === choice)!.label;
  }
  const name = setup.mission.loads?.[setup.aircraft] ? "Custom" : preset(setup.aircraft, setup.mission.preset, "ground").name;
  return name + " · " + fuelPercent(setup) + "% fuel";
}
