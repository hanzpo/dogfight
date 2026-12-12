import type { AircraftState, MatchState } from "./types";
import { drawTankFuel, jettison, tankFuelKg, type StationStore } from "./weapons/inventory";

/** What hangs on the jet: the mission load for the sortie's own jet, the duel load otherwise. */
export function carriedStores(state: Pick<MatchState, "sortie" | "aircraft">, jet: AircraftState): StationStore[] | undefined {
  return state.sortie && jet.id === state.aircraft[0]?.id ? state.sortie.stores.inventory : jet.stores.inventory;
}

export function totalFuelKg(state: Pick<MatchState, "sortie" | "aircraft">, jet: AircraftState): number {
  return jet.engine.fuelKg + tankFuelKg(carriedStores(state, jet));
}

/** External tanks feed the internal ones, so the engine burns their fuel first. */
export function feedFromTanks(jet: AircraftState, inventory: readonly StationStore[] | undefined, internalBeforeKg: number) {
  const used = internalBeforeKg - jet.engine.fuelKg;
  if (inventory && used > 0) jet.engine.fuelKg += drawTankFuel(inventory, used);
}

/** Jettisons on the press of the switch, not while it is held. */
export function pollJettison(state: MatchState, jet: AircraftState, inventory: readonly StationStore[] | undefined, pressed: boolean) {
  const fresh = pressed && !jet.stores.jettisonHeld;
  jet.stores.jettisonHeld = pressed;
  const dropped = fresh && inventory ? jettison(inventory) : undefined;
  if (dropped) state.events.push({ time: state.time, type: "jettison", actorId: jet.id, detail: dropped });
  return dropped;
}
