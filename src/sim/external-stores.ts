import type { AircraftState, MatchState } from "./types";
import { drawTankFuel, tankFuelKg, type StationStore } from "./weapons/inventory";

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
