import { airStore, currentStore, remaining, type MissionStores } from "../sim/loadout";
import { STORES } from "../sim/weapons/catalog";
import { failedOf } from "../sim/weapons/inventory";
import type { AircraftState, MatchState } from "../sim/types";
import { keyLabel } from "./input/bindings";
import type { PilotInput } from "./input/pilot-input";

/** HUD line for ground weapon `index` (from 1): name and what is left. */
export function missionStation(stores: MissionStores, index: number) {
  const id = index <= stores.groups.length ? stores.groups[index - 1] : stores.air[index - stores.groups.length - 1];
  if (!id) return "";
  const entry = STORES[id];
  const name = entry.kind === "rockets" ? entry.rocket.name : entry.name;
  const left = remaining(stores, index);
  if (!left && failedOf(stores.inventory, id)) return name.toUpperCase() + " FAIL";
  return name.toUpperCase() + " " + left + (entry.kind === "bomb" ? " " + stores.mode.toUpperCase() : "");
}

/** Seconds the HUD says it has lost its weapon symbology, after the hit that did it. */
const HUD_NOTICE_S = 5;

export function hudNotice(own: AircraftState, time: number) {
  const failed = own.damage.hudFailedAt;
  return failed !== undefined && time - failed < HUD_NOTICE_S;
}

/** Fuel is going overboard faster than a trickle, and there is fuel left to lose. */
export function leaking(own: AircraftState, fuelKg: number) {
  return own.alive && own.damage.fuelLeakKgS > 0.01 && fuelKg > 0;
}

export function airPrimary(own: AircraftState, pilot?: PilotInput) {
  if (pilot?.airPrimary === "safe") return "safe";
  return own.stores.missiles > 0 && pilot?.airPrimary === "missile" ? "missile" : "gun";
}

/** The mission's weapon selector, when this jet is the one flying the mission. */
export function missionStores(state: MatchState, own: AircraftState) {
  return state.sortie && own.id === state.aircraft[0]?.id ? state.sortie.stores : undefined;
}

/** What the trigger fires now: the mission selector in a sortie, the duel's primary otherwise. */
export function selectedWeapon(state: MatchState, own: AircraftState, pilot?: PilotInput): "gun" | "missile" | "ground" | "safe" {
  const stores = missionStores(state, own);
  if (!stores) return airPrimary(own, pilot);
  if (stores.safe) return "safe";
  if (currentStore(stores) === "gun") return "gun";
  return airStore(stores) ? "missile" : "ground";
}

/** Beyond this a patrol is not yet a bandit on the HUD. */
const SORTIE_BANDIT_RANGE_M = 20_000;

/** The enemy the cues are about: whatever the seeker or radar holds, otherwise the nearest one alive. */
export function primaryBandit(state: MatchState, own: AircraftState): AircraftState | undefined {
  const held = own.seeker.targetId ?? own.radar?.targetId;
  let nearest: AircraftState | undefined;
  let best = state.sortie ? SORTIE_BANDIT_RANGE_M : Infinity;
  for (const other of state.aircraft) {
    if (!other.alive || other.id === own.id || other.team === own.team) continue;
    if (other.id === held) return other;
    const range = other.position.distanceTo(own.position);
    if (range < best) {
      best = range;
      nearest = other;
    }
  }
  return nearest;
}

export function airAction(pilot: PilotInput | undefined, quick: boolean) {
  if (!pilot?.settings.showHints) return "";
  if (pilot.scheme === "touch") return quick ? "" : "FIRE";
  if (pilot.scheme === "gamepad") return quick ? "" : "RB";
  return quick ? "" : keyLabel(pilot.settings.bindings.primary).toUpperCase();
}
