import type { AirframeId } from "./airframes";
import type { Loadout } from "./types";
import { STORES, type StoreId } from "./weapons/catalog";
import { copyInventory, loadInventory, remainingOf, type StationStore } from "./weapons/inventory";
import { preset } from "./weapons/loadouts";

export interface MissionLoadout {
  /** A ground-attack preset of the chosen aircraft, by id. */
  preset: string;
  /** Omit for the aircraft's usual starting fraction. */
  fuel?: number;
}

export const DEFAULT_MISSION: MissionLoadout = { preset: "strike" };

export function readMissionLoadout(raw: unknown): MissionLoadout {
  const value = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const fuel = typeof value.fuel === "string" ? Number(value.fuel) : Number.isInteger(value.fuel) ? Number(value.fuel) : NaN;
  const name = typeof value.preset === "string" && /^[a-z0-9]{1,16}$/.test(value.preset) ? value.preset : DEFAULT_MISSION.preset;
  return {
    preset: name,
    ...(Number.isInteger(fuel) && fuel >= 20 && fuel <= 100 ? { fuel } : {}),
  };
}

export type AimMode = "ccip" | "ccrp";
/** 0 is the gun; 1 and up pick the ground weapons in load order. */
export type StoreIndex = number;
export type StoreChoice = StoreIndex | "next";

export interface MissionStores {
  inventory: StationStore[];
  /** Ground weapons on the jet, in load order. */
  groups: StoreId[];
  selected: StoreIndex;
  mode: AimMode;
  /** CCRP target, on the ground. */
  designation?: [number, number, number];
  /** Seconds to the next rocket in a ripple. */
  rippleS: number;
  triggerHeld: boolean;
  waitForRelease: boolean;
}

export function groundWeapon(id: StoreId) {
  const kind = STORES[id].kind;
  return kind === "bomb" || kind === "rockets";
}

export function equip(airframe: AirframeId, loadout: MissionLoadout = DEFAULT_MISSION): MissionStores {
  const inventory = loadInventory(airframe, preset(airframe, loadout.preset, "ground").load);
  for (const entry of inventory) {
    const item = STORES[entry.store];
    if (item.kind === "rockets") entry.remaining = item.rounds * entry.count;
  }
  const groups: StoreId[] = [];
  for (const entry of inventory) if (groundWeapon(entry.store) && !groups.includes(entry.store)) groups.push(entry.store);
  return { inventory, groups, selected: 0, mode: "ccip", rippleS: 0, triggerHeld: false, waitForRelease: false };
}

export function copyStores(stores: MissionStores): MissionStores {
  return {
    ...stores,
    inventory: copyInventory(stores.inventory)!,
    groups: [...stores.groups],
    ...(stores.designation ? { designation: [...stores.designation] as [number, number, number] } : {}),
  };
}

export function currentStore(stores: MissionStores): StoreId | "gun" {
  return stores.selected > 0 ? stores.groups[stores.selected - 1] ?? "gun" : "gun";
}

export function remaining(stores: MissionStores, index: StoreIndex): number {
  const id = stores.groups[index - 1];
  return id ? remainingOf(stores.inventory, id) : 0;
}

export function selectionLabel(stores: MissionStores) {
  const item = currentStore(stores);
  return item === "gun" ? "GUN" : STORES[item].name.toUpperCase();
}

export function selectStore(stores: MissionStores, choice: StoreChoice) {
  const previous = stores.selected;
  const count = stores.groups.length + 1;
  const loaded = (index: number) => index === 0 || (index < count && remaining(stores, index) > 0);
  if (choice === "next") {
    do {
      stores.selected = (stores.selected + 1) % count;
    } while (!loaded(stores.selected));
  } else if (loaded(choice)) {
    stores.selected = choice;
  } else {
    return false;
  }
  if (stores.selected !== previous) {
    stores.designation = undefined;
    if (stores.triggerHeld) stores.waitForRelease = true;
  }
  return true;
}

export function toggleMode(stores: MissionStores) {
  stores.mode = stores.mode === "ccip" ? "ccrp" : "ccip";
  stores.designation = undefined;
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
  if (!held || stores.waitForRelease) return undefined;
  const kind = currentStore(stores);
  if (kind === "gun") return { kind };
  if (!remaining(stores, stores.selected)) return undefined;
  return { kind: "store", store: kind, fresh };
}

export function airStores(loadout?: Loadout) {
  return loadout === "fox2" ? 2 : loadout === "single" ? 1 : loadout === "full" ? 4 : 0;
}
