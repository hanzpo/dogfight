import { AIRFRAME_IDS, type AirframeId } from "./airframes";
import type { AircraftState, Loadout } from "./types";
import { isStoreId, STORES, type StoreId } from "./weapons/catalog";
import { copyInventory, isMissile, loadInventory, remainingOf, syncMissiles, type StationStore } from "./weapons/inventory";
import { preset, validLoad, type StationLoad, type StationLoads } from "./weapons/loadouts";

export interface MissionLoadout {
  /** A ground-attack preset of the chosen aircraft, by id. */
  preset: string;
  /** Omit for the aircraft's usual starting fraction. */
  fuel?: number;
  /** Station by station loads that replace the preset, per aircraft. */
  loads?: Partial<Record<AirframeId, StationLoads>>;
}

export const DEFAULT_MISSION: MissionLoadout = { preset: "strike" };

function readLoad(id: AirframeId, raw: unknown): StationLoads | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const load: Record<string, StationLoad> = {};
  for (const [station, entry] of Object.entries(raw as Record<string, unknown>)) {
    const value = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    if (isStoreId(value.store) && Number.isInteger(value.count)) load[station] = { store: value.store, count: value.count as number };
  }
  return validLoad(id, load);
}

export function readMissionLoadout(raw: unknown): MissionLoadout {
  const value = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const fuel = typeof value.fuel === "string" ? Number(value.fuel) : Number.isInteger(value.fuel) ? Number(value.fuel) : NaN;
  const name = typeof value.preset === "string" && /^[a-z0-9]{1,16}$/.test(value.preset) ? value.preset : DEFAULT_MISSION.preset;
  const saved = value.loads && typeof value.loads === "object" ? value.loads as Record<string, unknown> : {};
  const loads: Partial<Record<AirframeId, StationLoads>> = {};
  for (const id of AIRFRAME_IDS) {
    const load = Object.hasOwn(saved, id) ? readLoad(id, saved[id]) : undefined;
    if (load) loads[id] = load;
  }
  return {
    preset: name,
    ...(Number.isInteger(fuel) && fuel >= 20 && fuel <= 100 ? { fuel } : {}),
    ...(Object.keys(loads).length ? { loads } : {}),
  };
}

/** What the aircraft carries: its own station load when one was set, or the preset. */
export function missionLoad(id: AirframeId, mission: MissionLoadout = DEFAULT_MISSION): StationLoads {
  return mission.loads?.[id] ?? preset(id, mission.preset, "ground").load;
}

/** "l3-mk82-3.r7-mk82-3", for the address bar. */
export function encodeLoad(load: StationLoads): string {
  return Object.entries(load).map(([station, entry]) => `${station}-${entry.store}-${entry.count}`).join(".") || "none";
}

export function decodeLoad(id: AirframeId, text: string): StationLoads {
  const load: Record<string, StationLoad> = {};
  for (const part of text.split(".")) {
    const [station, store, count] = part.split("-");
    if (station && isStoreId(store) && /^[0-9]$/.test(count ?? "")) load[station] = { store, count: Number(count) };
  }
  return validLoad(id, load);
}

export type AimMode = "ccip" | "ccrp";
/** 0 is the gun; 1 and up pick the ground weapons in load order, then the air-to-air missiles. */
export type StoreIndex = number;
export type StoreChoice = StoreIndex | "next" | "safe";

export interface MissionStores {
  inventory: StationStore[];
  /** Ground weapons on the jet, in load order. */
  groups: StoreId[];
  /** Missile types the selector offers, in load order: only while there are enemy aircraft to shoot at. */
  air: StoreId[];
  selected: StoreIndex;
  /** The trigger is dead and the HUD shows no weapon cues. */
  safe?: boolean;
  mode: AimMode;
  /** CCRP target, on the ground. */
  designation?: [number, number, number];
  designationVehicle?: number;
  /** Seconds to the next rocket in a ripple. */
  rippleS: number;
  triggerHeld: boolean;
  waitForRelease: boolean;
}

export function groundWeapon(id: StoreId) {
  const kind = STORES[id].kind;
  return kind === "bomb" || kind === "guided" || kind === "rockets";
}

export function equip(airframe: AirframeId, loadout: MissionLoadout = DEFAULT_MISSION): MissionStores {
  const inventory = loadInventory(airframe, missionLoad(airframe, loadout));
  for (const entry of inventory) {
    const item = STORES[entry.store];
    if (item.kind === "rockets") entry.remaining = item.rounds * entry.count;
  }
  const groups: StoreId[] = [];
  for (const entry of inventory) if (groundWeapon(entry.store) && !groups.includes(entry.store)) groups.push(entry.store);
  const stores: MissionStores = {
    inventory, groups, air: [], selected: 0, mode: "ccip", rippleS: 0, triggerHeld: false, waitForRelease: false,
  };
  armAir(stores, true);
  return stores;
}

/** Offers the missiles on the selector, or takes them off it, keeping the selected weapon where it can. */
export function armAir(stores: MissionStores, on: boolean) {
  const current = currentStore(stores);
  stores.air = [];
  if (on) for (const entry of stores.inventory) if (isMissile(entry.store) && !stores.air.includes(entry.store)) stores.air.push(entry.store);
  const index = storeIndex(stores, current);
  stores.selected = index ?? 0;
}

function storeAt(stores: MissionStores, index: StoreIndex): StoreId | undefined {
  if (index <= 0) return undefined;
  return index <= stores.groups.length ? stores.groups[index - 1] : stores.air[index - stores.groups.length - 1];
}

function storeIndex(stores: MissionStores, id: StoreId | "gun"): StoreIndex | undefined {
  if (id === "gun") return 0;
  const ground = stores.groups.indexOf(id);
  if (ground >= 0) return ground + 1;
  const air = stores.air.indexOf(id);
  return air >= 0 ? stores.groups.length + air + 1 : undefined;
}

/** The selected air-to-air missile, when the selector is on one. */
export function airStore(stores: MissionStores): StoreId | undefined {
  const id = currentStore(stores);
  return !stores.safe && id !== "gun" && isMissile(id) ? id : undefined;
}

export function copyStores(stores: MissionStores): MissionStores {
  return {
    ...stores,
    inventory: copyInventory(stores.inventory)!,
    groups: [...stores.groups],
    air: [...stores.air],
    ...(stores.designation ? { designation: [...stores.designation] as [number, number, number] } : {}),
  };
}

export function currentStore(stores: MissionStores): StoreId | "gun" {
  return storeAt(stores, stores.selected) ?? "gun";
}

export function remaining(stores: MissionStores, index: StoreIndex): number {
  const id = storeAt(stores, index);
  return id ? remainingOf(stores.inventory, id) : 0;
}

/** Whether jettison would drop anything: tanks, bombs, rockets or pods. Missiles stay on. */
export function jettisonable(stores: MissionStores) {
  return stores.inventory.some(entry => !entry.jettisoned && !entry.failed && STORES[entry.store].kind !== "missile" &&
    (STORES[entry.store].kind === "rockets" || entry.remaining > 0));
}

export function selectionLabel(stores: MissionStores) {
  if (stores.safe) return "SAFE";
  const item = currentStore(stores);
  return item === "gun" ? "GUN" : STORES[item].name.toUpperCase();
}

export function selectStore(stores: MissionStores, choice: StoreChoice) {
  const previous = stores.selected;
  const wasSafe = !!stores.safe;
  const count = stores.groups.length + stores.air.length + 1;
  const loaded = (index: number) => index === 0 || (index < count && remaining(stores, index) > 0);
  if (choice === "safe") {
    stores.safe = true;
  } else if (choice === "next") {
    if (wasSafe) {
      stores.safe = false;
      stores.selected = 0;
    } else {
      do {
        stores.selected = (stores.selected + 1) % count;
      } while (!loaded(stores.selected));
      stores.safe = stores.selected === 0;
    }
  } else if (loaded(choice)) {
    stores.selected = choice;
    stores.safe = false;
  } else {
    return false;
  }
  if (stores.safe !== wasSafe && stores.triggerHeld) stores.waitForRelease = true;
  if (stores.selected !== previous) {
    stores.designation = undefined;
    stores.designationVehicle = undefined;
    if (stores.triggerHeld) stores.waitForRelease = true;
  }
  return true;
}

/** Fresh stores that keep the selector where it was: the same weapon, aiming mode and safety. */
export function restock(stores: MissionStores, fresh: MissionStores): MissionStores {
  fresh.mode = stores.mode;
  selectStore(fresh, stores.selected);
  if (stores.safe) fresh.safe = true;
  return fresh;
}

/** The jet's own stores are the mission's: one inventory, read by the missiles and the bombs alike. */
export function shareStores(jet: AircraftState, stores: MissionStores) {
  jet.stores.inventory = stores.inventory;
  syncMissiles(jet.stores);
}

export function toggleMode(stores: MissionStores) {
  stores.mode = stores.mode === "ccip" ? "ccrp" : "ccip";
  stores.designation = undefined;
  stores.designationVehicle = undefined;
}

export type TriggerCommand =
  | { kind: "gun" }
  | { kind: "store"; store: StoreId; fresh: boolean };

/**
 * What the trigger asks for this tick. A held trigger stays with the weapon
 * it started on until it is let go, so changing weapons with it held does
 * nothing until the next press.
 */
export function pollTrigger(stores: MissionStores, held: boolean): TriggerCommand | undefined {
  const fresh = held && !stores.triggerHeld;
  stores.triggerHeld = held;
  if (!held) stores.waitForRelease = false;
  if (!held || stores.waitForRelease || stores.safe) return undefined;
  const kind = currentStore(stores);
  if (kind === "gun") return { kind };
  if (!remaining(stores, stores.selected)) return undefined;
  return { kind: "store", store: kind, fresh };
}

export function carriesMissiles(loadout?: Loadout) {
  return !!loadout && loadout !== "guns";
}
