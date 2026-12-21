import type { AirframeId } from "../airframes";
import type { StoresState } from "../types";
import { STORES, type MissileStore, type StoreId } from "./catalog";
import { stationOrder, validLoad, type StationLoads } from "./loadouts";

export interface StationStore {
  station: string;
  store: StoreId;
  count: number;
  remaining: number;
}

export function loadInventory(airframe: AirframeId, load: StationLoads): StationStore[] {
  const valid = validLoad(airframe, load);
  return stationOrder(airframe)
    .filter((station) => valid[station])
    .map((station) => ({ station, store: valid[station]!.store, count: valid[station]!.count, remaining: valid[station]!.count }));
}

export function isMissile(id: StoreId): boolean {
  return STORES[id].kind === "missile";
}

export function missileStore(id: StoreId | undefined): MissileStore | undefined {
  const entry = id ? STORES[id] : undefined;
  return entry?.kind === "missile" ? entry : undefined;
}

/** Missile types still on the jet, in the order they were loaded. */
export function missileTypes(inventory: readonly StationStore[]): StoreId[] {
  const types: StoreId[] = [];
  for (const entry of inventory) if (entry.remaining > 0 && isMissile(entry.store) && !types.includes(entry.store)) types.push(entry.store);
  return types;
}

export function remainingOf(inventory: readonly StationStore[], id: StoreId): number {
  return inventory.reduce((sum, entry) => sum + (entry.store === id ? entry.remaining : 0), 0);
}

/** Keeps the count the rest of the game reads in step with the selected missile. */
export function syncMissiles(stores: StoresState) {
  const inventory = stores.inventory;
  if (!inventory) return;
  if (!stores.selected || !remainingOf(inventory, stores.selected)) stores.selected = missileTypes(inventory)[0] ?? stores.selected;
  stores.missiles = stores.selected ? remainingOf(inventory, stores.selected) : 0;
}

export function selectMissileType(stores: StoresState, index: number | undefined) {
  const types = missileTypes(stores.inventory ?? []);
  if (index !== undefined && types.length) stores.selected = types[Math.min(Math.max(index, 0), types.length - 1)];
  syncMissiles(stores);
}

/** The next store of this type to go, alternating sides: the station holding the most goes first. */
export function nextOf(inventory: readonly StationStore[], id: StoreId): StationStore | undefined {
  let best: StationStore | undefined;
  for (const entry of inventory) {
    if (entry.store !== id || entry.remaining <= 0) continue;
    if (!best || entry.remaining > best.remaining) best = entry;
  }
  return best;
}

export interface Taken {
  entry: StationStore;
  /** Which slot on the rack it came from. */
  index: number;
}

export function take(inventory: readonly StationStore[], id: StoreId): Taken | undefined {
  const entry = nextOf(inventory, id);
  if (!entry) return undefined;
  entry.remaining -= 1;
  return { entry, index: entry.count - entry.remaining - 1 };
}

/** Which slots on each station still hold a store, for the model. */
export function loadedSlots(inventory: readonly StationStore[]): Record<string, boolean[]> {
  const slots: Record<string, boolean[]> = {};
  for (const entry of inventory) {
    slots[entry.station] = Array.from({ length: entry.count }, (_, i) => i >= entry.count - entry.remaining);
  }
  return slots;
}

export function copyInventory(inventory: readonly StationStore[] | undefined): StationStore[] | undefined {
  return inventory?.map((entry) => ({ ...entry }));
}
