import type { Loadout } from "./types";

// The slots are a game inventory shared by every aircraft. No aircraft
// performance tables or flight-control logic depend on these choices.
export const PAYLOADS = {
  empty: { name: "Empty", code: "—", quantity: 0 },
  rockets: { name: "R4 · Rocket pod", code: "R4", quantity: 4 },
  bomb: { name: "M84 · Bomb", code: "M84", quantity: 1 },
  beacon: { name: "G12 · Marker", code: "G12", quantity: 2 },
} as const;

export type Payload = keyof typeof PAYLOADS;
export type StoreIndex = 0 | 1 | 2;
export type StoreChoice = StoreIndex | "next";
export interface MissionLoadout {
  left: Payload;
  right: Payload;
  /** Omit for the aircraft's usual starting fraction. */
  fuel?: number;
}

export const DEFAULT_MISSION: MissionLoadout = { left: "rockets", right: "bomb" };

function payload(value: unknown, fallback: Payload): Payload {
  return typeof value === "string" && Object.hasOwn(PAYLOADS, value) ? value as Payload : fallback;
}

export function readMissionLoadout(raw: unknown): MissionLoadout {
  const value = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const fuel = typeof value.fuel === "string" ? Number(value.fuel) : Number.isInteger(value.fuel) ? Number(value.fuel) : NaN;
  return {
    left: payload(value.left, DEFAULT_MISSION.left),
    right: payload(value.right, DEFAULT_MISSION.right),
    ...(Number.isInteger(fuel) && fuel >= 20 && fuel <= 100 ? { fuel } : {}),
  };
}

export interface MissionStores {
  selected: StoreIndex;
  slots: [Payload, Payload];
  remaining: [number, number];
  triggerHeld: boolean;
  waitForRelease: boolean;
}

export function equip({ left, right }: MissionLoadout): MissionStores {
  return {
    selected: 0,
    slots: [left, right],
    remaining: [PAYLOADS[left].quantity, PAYLOADS[right].quantity],
    triggerHeld: false,
    waitForRelease: false,
  };
}

export function currentStore(stores: MissionStores) {
  const index = stores.selected - 1;
  return index < 0 ? "gun" : stores.slots[index]!;
}

export function selectionLabel(stores: MissionStores) {
  const item = currentStore(stores);
  return item === "gun" ? "GUN" : PAYLOADS[item].code;
}

export function selectStore(stores: MissionStores, choice: StoreChoice) {
  const previous = stores.selected;
  const loaded = (index: StoreIndex) => !index || stores.remaining[index - 1]! > 0;
  if (choice === "next") {
    do {
      stores.selected = ((stores.selected + 1) % 3) as StoreIndex;
    } while (!loaded(stores.selected));
  } else if (loaded(choice)) {
    stores.selected = choice;
  } else {
    return false;
  }
  if (stores.selected !== previous && stores.triggerHeld) stores.waitForRelease = true;
  return true;
}

// Decide what to dispatch once per tick. Selection never depends on a
// marker, map, camera, altitude or flight phase. A held input stays owned by
// its original item until release, including after the last item is used.
export function pollTrigger(stores: MissionStores, held: boolean) {
  const fresh = held && !stores.triggerHeld;
  stores.triggerHeld = held;
  if (!held) stores.waitForRelease = false;
  if (!held || stores.waitForRelease) return;
  const kind = currentStore(stores);
  if (kind === "gun") return {kind} as const;
  const index = stores.selected - 1;
  if (!fresh || kind === "empty" || !stores.remaining[index]) return;
  stores.remaining[index] = stores.remaining[index]! - 1;
  if (!stores.remaining[index]) selectStore(stores,0);
  return {kind, index} as const;
}

export function airStores(loadout?: Loadout) {
  return loadout === "fox2" ? 2 : loadout === "single" ? 1 : 0;
}
