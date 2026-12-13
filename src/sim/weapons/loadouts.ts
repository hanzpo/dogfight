import type { AirframeId } from "../airframes";
import type { Loadout } from "../types";
import { STORES, type StoreId } from "./catalog";
import { hardpoint, hardpoints } from "./hardpoints";

export interface StationLoad {
  store: StoreId;
  count: number;
}

export type StationLoads = Readonly<Record<string, StationLoad>>;

export interface Preset {
  id: string;
  name: string;
  role: "air" | "ground";
  load: StationLoads;
}

const one = (store: StoreId): StationLoad => ({ store, count: 1 });
const many = (store: StoreId, count: number): StationLoad => ({ store, count });

function sym(...entries: Array<[string, string, StationLoad]>): Record<string, StationLoad> {
  const load: Record<string, StationLoad> = {};
  for (const [left, right, value] of entries) {
    load[left] = value;
    load[right] = value;
  }
  return load;
}

const CLEAN: Preset = { id: "clean", name: "Clean", role: "ground", load: {} };

const LISTED: Record<AirframeId, readonly Preset[]> = {
  f16c: [
    { id: "air", name: "Air superiority", role: "air", load: sym(["l1", "r9", one("aim120c")], ["l2", "r8", one("aim9m")], ["l3", "r7", one("aim120c")], ["l4", "r6", one("tank370")]) },
    { id: "fox2", name: "Sidewinders", role: "air", load: sym(["l1", "r9", one("aim9m")]) },
    { id: "strike", name: "Mk 82 strike", role: "ground", load: { ...sym(["l1", "r9", one("aim120c")], ["l2", "r8", one("aim9m")], ["l3", "r7", many("mk82", 3)], ["l4", "r6", one("tank370")]) } },
    { id: "heavy", name: "Mk 84", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l3", "r7", one("mk84")], ["l4", "r6", one("mk84")]), c5: one("tank300") } },
    { id: "cas", name: "Close support", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l3", "r7", one("lau68")], ["l4", "r6", one("mk82se")]), c5: one("tank300") } },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l3", "r7", one("agm65d")], ["l4", "r6", one("gbu12")]), c5: one("tank300") } },
    { id: "amraam", name: "AMRAAM six", role: "air", load: { ...sym(["l1", "r9", one("aim120c")], ["l2", "r8", one("aim120c")], ["l3", "r7", one("aim120c")]), c5: one("tank300") } },
    { id: "retard", name: "Snakeye", role: "ground", load: sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("aim9m")], ["l3", "r7", many("mk82se", 3)], ["l4", "r6", one("tank370")]) },
    { id: "rockets", name: "Rockets", role: "ground", load: sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("aim9m")], ["l3", "r7", one("lau68")], ["l4", "r6", one("tank370")]) },
  ],
  fa18c: [
    { id: "air", name: "Air superiority", role: "air", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("aim120c")], ["l3", "r7", one("aim120c")], ["l4", "r6", one("aim7m")]), c5: one("tank330") } },
    { id: "fox2", name: "Sidewinders", role: "air", load: sym(["l1", "r9", one("aim9m")]) },
    { id: "strike", name: "Mk 82 strike", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", many("mk82", 2)], ["l3", "r7", one("mk84")], ["l4", "r6", one("aim120c")]), c5: one("tank330") } },
    { id: "cas", name: "Close support", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("lau61")], ["l3", "r7", many("mk82se", 2)], ["l4", "r6", one("aim7m")]), c5: one("tank330") } },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("agm65d")], ["l3", "r7", one("gbu12")], ["l4", "r6", one("aim120c")]), c5: one("tank330") } },
    { id: "classic", name: "Sparrows", role: "air", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("aim7m")], ["l3", "r7", one("aim7m")], ["l4", "r6", one("aim7m")]), c5: one("tank330") } },
    { id: "heavy", name: "Mk 84", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("mk84")], ["l3", "r7", one("mk84")], ["l4", "r6", one("aim120c")]), c5: one("tank330") } },
    { id: "rockets", name: "Rockets", role: "ground", load: { ...sym(["l1", "r9", one("aim9m")], ["l2", "r8", one("lau61")], ["l3", "r7", one("lau61")], ["l4", "r6", one("aim7m")]), c5: one("tank330") } },
  ],
  f15c: [
    { id: "air", name: "Air superiority", role: "air", load: { ...sym(["l2a", "r8b", one("aim9m")], ["l2b", "r8a", one("aim120c")], ["l3", "r7", one("aim120c")], ["l4", "r6", one("aim120c")]), c5: one("tank610") } },
    { id: "classic", name: "Sparrows", role: "air", load: sym(["l2a", "r8b", one("aim9m")], ["l2b", "r8a", one("aim9m")], ["l3", "r7", one("aim7m")], ["l4", "r6", one("aim7m")], ["l2", "r8", one("tank610")]) },
    { id: "fox2", name: "Sidewinders", role: "air", load: sym(["l2a", "r8b", one("aim9m")]) },
    { id: "amraam", name: "AMRAAM eight", role: "air", load: { ...sym(["l2a", "r8b", one("aim120c")], ["l2b", "r8a", one("aim120c")], ["l3", "r7", one("aim120c")], ["l4", "r6", one("aim120c")]), c5: one("tank610") } },
    { id: "ferry", name: "Three tanks", role: "air", load: { ...sym(["l2a", "r8b", one("aim9m")], ["l2b", "r8a", one("aim9m")], ["l2", "r8", one("tank610")], ["l3", "r7", one("aim120c")], ["l4", "r6", one("aim120c")]), c5: one("tank610") } },
  ],
  mig29a: [
    { id: "air", name: "Air superiority", role: "air", load: { ...sym(["l1", "r6", one("r60m")], ["l2", "r5", one("r73")], ["l3", "r4", one("r27r")]), c7: one("ptb1150") } },
    { id: "fox2", name: "R-60M pair", role: "air", load: sym(["l1", "r6", one("r60m")]) },
    { id: "strike", name: "FAB-500", role: "ground", load: { ...sym(["l1", "r6", one("r73")], ["l2", "r5", one("fab500")], ["l3", "r4", one("fab500")]), c7: one("ptb1150") } },
    { id: "cas", name: "Rockets", role: "ground", load: { ...sym(["l1", "r6", one("r60m")], ["l2", "r5", one("b8m1")], ["l3", "r4", one("fab250")]), c7: one("ptb1150") } },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r6", one("r73")], ["l2", "r5", one("kh29t")], ["l3", "r4", one("kab500l")]), c7: one("ptb1150") } },
    { id: "r73", name: "R-73 four", role: "air", load: { ...sym(["l1", "r6", one("r73")], ["l2", "r5", one("r73")], ["l3", "r4", one("r27r")]), c7: one("ptb1150") } },
    { id: "light", name: "FAB-250", role: "ground", load: { ...sym(["l1", "r6", one("r60m")], ["l2", "r5", one("fab250")], ["l3", "r4", one("fab250")]), c7: one("ptb1150") } },
    { id: "rockets", name: "Rockets, four pods", role: "ground", load: { ...sym(["l1", "r6", one("r73")], ["l2", "r5", one("b8m1")], ["l3", "r4", one("b8m1")]), c7: one("ptb1150") } },
  ],
  su27s: [
    { id: "air", name: "Air superiority", role: "air", load: sym(["l1", "r10", one("r73")], ["l2", "r9", one("r73")], ["l3", "r8", one("r27er")], ["l4", "r7", one("r27er")], ["c5", "c6", one("r27r")]) },
    { id: "fox2", name: "R-73 pair", role: "air", load: sym(["l1", "r10", one("r73")]) },
    { id: "strike", name: "FAB-250", role: "ground", load: sym(["l1", "r10", one("r73")], ["l2", "r9", one("r73")], ["l3", "r8", one("fab500")], ["c5", "c6", many("fab250", 4)]) },
    { id: "cas", name: "Rockets", role: "ground", load: sym(["l1", "r10", one("r73")], ["l2", "r9", one("r73")], ["l3", "r8", one("b8m1")], ["l4", "r7", one("r27r")]) },
    { id: "guided", name: "Precision strike", role: "ground", load: sym(["l1", "r10", one("r73")], ["l2", "r9", one("r73")], ["l3", "r8", one("kh29t")], ["c5", "c6", one("kab500l")]) },
    { id: "classic", name: "R-27R", role: "air", load: sym(["l1", "r10", one("r73")], ["l2", "r9", one("r73")], ["l3", "r8", one("r27r")], ["l4", "r7", one("r27r")]) },
    { id: "heavy", name: "FAB-500", role: "ground", load: sym(["l1", "r10", one("r73")], ["l2", "r9", one("r73")], ["l3", "r8", one("fab500")], ["l4", "r7", one("r27r")], ["c5", "c6", one("fab500")]) },
    { id: "carpet", name: "FAB-250 sixteen", role: "ground", load: sym(["l1", "r10", one("r73")], ["l3", "r8", many("fab250", 4)], ["c5", "c6", many("fab250", 4)]) },
  ],
  m2000c: [
    { id: "air", name: "Air superiority", role: "air", load: { ...sym(["l1", "r9", one("magic2")], ["l2", "r8", one("super530d")]), c5: one("rpl522") } },
    { id: "fox2", name: "Magic pair", role: "air", load: sym(["l1", "r9", one("magic2")]) },
    { id: "strike", name: "SAMP strike", role: "ground", load: sym(["l1", "r9", one("magic2")], ["l2", "r8", one("rpl522")], ["l3", "r7", one("sampt25")], ["l4", "r6", one("sampt25")]) },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r9", one("magic2")], ["l2", "r8", one("as30l")], ["l3", "r7", one("gbu12")], ["l4", "r6", one("gbu12")]), c5: one("rpl522") } },
    { id: "ferry", name: "Three tanks", role: "air", load: { ...sym(["l1", "r9", one("magic2")], ["l2", "r8", one("rpl522")]), c5: one("rpl522") } },
    { id: "heavy", name: "SAMP heavy", role: "ground", load: { ...sym(["l1", "r9", one("magic2")], ["l2", "r8", one("sampt25")], ["l3", "r7", one("sampt25")], ["l4", "r6", one("sampt25")]), c5: one("rpl522") } },
    { id: "mk82", name: "Mk 82 strike", role: "ground", load: { ...sym(["l1", "r9", one("magic2")], ["l2", "r8", one("rpl522")], ["l3", "r7", one("mk82")], ["l4", "r6", one("mk82")]), c5: one("mk82") } },
  ],
  f5e: [
    { id: "air", name: "Sidewinders", role: "air", load: { ...sym(["l1", "r7", one("aim9p")]), c4: one("tank275") } },
    { id: "fox2", name: "Sidewinders, clean", role: "air", load: sym(["l1", "r7", one("aim9p")]) },
    { id: "strike", name: "Mk 82 strike", role: "ground", load: { ...sym(["l1", "r7", one("aim9p")], ["l2", "r6", one("mk82")], ["l3", "r5", one("mk82")]), c4: one("tank275") } },
    { id: "cas", name: "Close support", role: "ground", load: { ...sym(["l1", "r7", one("aim9p")], ["l2", "r6", one("lau68")], ["l3", "r5", one("mk82se")]), c4: one("tank275") } },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r7", one("aim9p")], ["l2", "r6", one("gbu12")], ["l3", "r5", one("gbu12")]), c4: one("tank275") } },
    { id: "heavy", name: "Mk 84", role: "ground", load: { ...sym(["l1", "r7", one("aim9p")], ["l3", "r5", one("mk84")]), c4: one("tank275") } },
    { id: "bombs", name: "Mk 82 five", role: "ground", load: { ...sym(["l1", "r7", one("aim9p")], ["l2", "r6", one("mk82")], ["l3", "r5", one("mk82")]), c4: one("mk82") } },
    { id: "rockets", name: "Rockets", role: "ground", load: { ...sym(["l1", "r7", one("aim9p")], ["l2", "r6", one("lau68")], ["l3", "r5", one("lau68")]), c4: one("tank275") } },
  ],
  jas39c: [
    { id: "air", name: "Air superiority", role: "air", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("aim120c")], ["l3", "r6", one("aim120c")]), c4: one("tank1100") } },
    { id: "fox2", name: "Sidewinders", role: "air", load: sym(["l1", "r8", one("aim9m")]) },
    { id: "strike", name: "Mk 82 strike", role: "ground", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("aim120c")], ["l3", "r6", one("mk82")]), c4: one("tank1100") } },
    { id: "cas", name: "Close support", role: "ground", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("lau68")], ["l3", "r6", one("mk82")]), c4: one("tank1100") } },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("agm65d")], ["l3", "r6", one("gbu12")]), c4: one("tank1100") } },
    { id: "irist", name: "IRIS-T four", role: "air", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("irist")], ["l3", "r6", one("aim120c")]), c4: one("tank1100") } },
    { id: "heavy", name: "Mk 84", role: "ground", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("aim120c")], ["l3", "r6", one("mk84")]), c4: one("tank1100") } },
    { id: "rockets", name: "Rockets", role: "ground", load: { ...sym(["l1", "r8", one("irist")], ["l2", "r7", one("lau68")], ["l3", "r6", one("lau68")]), c4: one("tank1100") } },
  ],
  j10a: [
    { id: "air", name: "Air superiority", role: "air", load: { ...sym(["l1", "r11", one("pl8")], ["l2", "r10", one("pl12")], ["l3", "r9", one("pl12")]), c6: one("tank800") } },
    { id: "classic", name: "PL-11", role: "air", load: { ...sym(["l1", "r11", one("pl8")], ["l2", "r10", one("pl11")], ["l3", "r9", one("tank1600")]), c6: one("tank800") } },
    { id: "fox2", name: "PL-8 pair", role: "air", load: sym(["l1", "r11", one("pl8")]) },
    { id: "strike", name: "250-3 strike", role: "ground", load: { ...sym(["l1", "r11", one("pl8")], ["l2", "r10", one("b250_3")], ["l3", "r9", one("tank1600")], ["l4", "r8", one("b250_3")], ["l5", "r7", one("b250_3")]), c6: one("tank800") } },
    { id: "cas", name: "Rockets", role: "ground", load: { ...sym(["l1", "r11", one("pl8")], ["l2", "r10", one("hf7")], ["l3", "r9", one("hf7")], ["l4", "r8", one("b250_3")]), c6: one("tank800") } },
    { id: "guided", name: "Precision strike", role: "ground", load: { ...sym(["l1", "r11", one("pl8")], ["l2", "r10", one("kd88")], ["l3", "r9", one("ls500j")]), c6: one("tank800") } },
    { id: "heavy", name: "250-3 heavy", role: "ground", load: { ...sym(["l1", "r11", one("pl8")], ["l2", "r10", one("b250_3")], ["l3", "r9", one("b250_3")], ["l4", "r8", one("b250_3")], ["l5", "r7", one("b250_3")]), c6: one("b250_3") } },
  ],
};

export const PRESETS = Object.fromEntries(
  Object.entries(LISTED).map(([id, list]) => [id, [...list, CLEAN]]),
) as unknown as Record<AirframeId, readonly Preset[]>;

export function presets(id: AirframeId, role?: Preset["role"]): readonly Preset[] {
  return role ? PRESETS[id].filter((preset) => preset.role === role) : PRESETS[id];
}

export function preset(id: AirframeId, presetId: string | undefined, role: Preset["role"]): Preset {
  return PRESETS[id].find((entry) => entry.id === presetId && entry.role === role) ?? presets(id, role)[0] ?? PRESETS[id][0]!;
}

/** Stations the airframe does not have, stores they do not take and counts beyond what fits are dropped. */
export function validLoad(id: AirframeId, load: StationLoads): StationLoads {
  const valid: Record<string, StationLoad> = {};
  for (const [station, entry] of Object.entries(load)) {
    const most = hardpoint(id, station)?.accepts[entry.store];
    if (most && entry.count >= 1) valid[station] = { store: entry.store, count: Math.min(entry.count, most) };
  }
  return valid;
}

/** Station order for firing: outboard first, alternating sides, as the stations are listed. */
export function stationOrder(id: AirframeId): string[] {
  const list = hardpoints(id);
  const left = list.filter((entry) => entry.mirror && list.indexOf(entry) < list.findIndex((other) => other.id === entry.mirror));
  const order: string[] = [];
  for (const entry of left) order.push(entry.id, entry.mirror!);
  for (const entry of list) if (!order.includes(entry.id)) order.push(entry.id);
  return order;
}

export function storeKind(id: StoreId) {
  return STORES[id].kind;
}

/** The load a duel starts with: none, one or two short-range missiles, or the full air-to-air preset. */
export function duelLoad(id: AirframeId, weapons: Loadout | undefined): StationLoads {
  switch (weapons) {
    case undefined:
    case "guns":
      return {};
    case "single":
      return Object.fromEntries(Object.entries(preset(id, "fox2", "air").load).slice(0, 1));
    case "fox2":
      return preset(id, "fox2", "air").load;
    case "full":
      return preset(id, "air", "air").load;
    default:
      return weapons satisfies never;
  }
}

/** "6× Mk 82 · 2× AIM-9M", heaviest weapons first and tanks last. */
export function describeLoad(load: StationLoads): string {
  const totals = new Map<StoreId, number>();
  for (const entry of Object.values(load)) totals.set(entry.store, (totals.get(entry.store) ?? 0) + entry.count);
  const rank = (id: StoreId) => ["bomb", "guided", "rockets", "missile", "tank"].indexOf(STORES[id].kind);
  return [...totals]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([id, count]) => `${count}× ${STORES[id].name}`)
    .join(" · ");
}
