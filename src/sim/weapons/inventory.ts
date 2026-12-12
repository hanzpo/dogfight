import type { AirframeId } from "../airframes";
import type { StoresState } from "../types";
import { STORES, type MissileStore, type StoreId } from "./catalog";
import { stationOrder, validLoad, type StationLoads } from "./loadouts";

export interface StationStore {
  station: string;
  store: StoreId;
  count: number;
  remaining: number;
  /** Fuel left in a tank on this station. */
  fuelKg?: number;
  jettisoned?: boolean;
  /** Its release circuit is shot away: the store hangs on but cannot be fired or dropped. */
  failed?: boolean;
}

export function loadInventory(airframe: AirframeId, load: StationLoads): StationStore[] {
  const valid = validLoad(airframe, load);
  return stationOrder(airframe)
    .filter((station) => valid[station])
    .map((station) => {
      const { store, count } = valid[station]!;
      const entry = STORES[store];
      return { station, store, count, remaining: count, ...(entry.kind === "tank" ? { fuelKg: entry.fuelKg * count } : {}) };
    });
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
  for (const entry of inventory) {
    if (entry.remaining > 0 && !entry.failed && isMissile(entry.store) && !types.includes(entry.store)) types.push(entry.store);
  }
  return types;
}

/** How many of these can still be fired or released. */
export function remainingOf(inventory: readonly StationStore[], id: StoreId): number {
  return inventory.reduce((sum, entry) => sum + (entry.store === id && !entry.failed ? entry.remaining : 0), 0);
}

/** How many of these hang on stations that can no longer release them. */
export function failedOf(inventory: readonly StationStore[], id: StoreId): number {
  return inventory.reduce((sum, entry) => sum + (entry.store === id && entry.failed ? entry.remaining : 0), 0);
}

/** A wing hit cuts the release circuits to the weapons on that wing; its tanks still feed. */
export function failWing(inventory: readonly StationStore[], side: "left" | "right") {
  let failed = false;
  for (const entry of inventory) {
    if (!entry.station.startsWith(side === "left" ? "l" : "r") || entry.failed || STORES[entry.store].kind === "tank") continue;
    entry.failed = true;
    failed = true;
  }
  return failed;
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
    if (entry.store !== id || entry.remaining <= 0 || entry.failed) continue;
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

export function tankFuelKg(inventory: readonly StationStore[] | undefined): number {
  return inventory?.reduce((sum, entry) => sum + (entry.fuelKg ?? 0), 0) ?? 0;
}

/** Takes up to `kg` from the tanks, evenly, and returns what it got. */
export function drawTankFuel(inventory: readonly StationStore[], kg: number): number {
  const total = tankFuelKg(inventory);
  const drawn = Math.min(kg, total);
  if (!(drawn > 0)) return 0;
  for (const entry of inventory) if (entry.fuelKg) entry.fuelKg = Math.max(0, entry.fuelKg - (drawn * entry.fuelKg) / total);
  return drawn;
}

const hanging = (entry: StationStore) =>
  !entry.jettisoned && !entry.failed && (STORES[entry.store].kind === "rockets" || entry.remaining > 0);

/** Drops the tanks, or when none are left the bombs and rocket pods. Missiles stay. */
export function jettison(inventory: readonly StationStore[]): "tanks" | "ground" | undefined {
  const tanks = inventory.filter((entry) => hanging(entry) && STORES[entry.store].kind === "tank");
  const drop = tanks.length ? tanks : inventory.filter((entry) => hanging(entry) && STORES[entry.store].kind !== "missile");
  for (const entry of drop) {
    entry.remaining = 0;
    entry.jettisoned = true;
    if (entry.fuelKg !== undefined) entry.fuelKg = 0;
  }
  return drop.length ? (tanks.length ? "tanks" : "ground") : undefined;
}
