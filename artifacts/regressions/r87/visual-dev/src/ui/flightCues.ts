import { remaining, type MissionStores } from "../sim/loadout";
import { STORES } from "../sim/weapons/catalog";
import type { AircraftState } from "../sim/types";
import { keyLabel } from "./input/bindings";
import type { PilotInput } from "./input/pilot-input";

/** HUD line for ground weapon `index` (from 1): name and what is left. */
export function missionStation(stores: MissionStores, index: number) {
  const id = stores.groups[index - 1];
  if (!id) return "";
  const entry = STORES[id];
  const name = entry.kind === "rockets" ? entry.rocket.name : entry.name;
  return name.toUpperCase() + " " + remaining(stores, index) + (entry.kind === "bomb" ? " " + stores.mode.toUpperCase() : "");
}

export function airPrimary(own: AircraftState, pilot?: PilotInput) {
  return own.stores.missiles > 0 && pilot?.airPrimary === "missile" ? "missile" : "gun";
}

export function airAction(pilot: PilotInput | undefined, quick: boolean) {
  if (!pilot?.settings.showHints) return "";
  if (pilot.scheme === "touch") return quick ? "" : "FIRE";
  if (pilot.scheme === "gamepad") return quick ? "LB" : "RB";
  return keyLabel(quick ? pilot.settings.bindings.secondary : pilot.settings.bindings.primary).toUpperCase();
}
