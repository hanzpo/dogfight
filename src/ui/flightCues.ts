import { PAYLOADS, type MissionStores } from "../sim/loadout";
import type { AircraftState } from "../sim/types";
import { keyLabel } from "./input/bindings";
import type { PilotInput } from "./input/pilot-input";

export function missionStation(stores: MissionStores, index: 0 | 1) {
  const label = index === 0 ? "L" : "R";
  const item = stores.slots[index];
  return item === "empty" ? label + " -" : label + " " + PAYLOADS[item].code + " " + stores.remaining[index];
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
