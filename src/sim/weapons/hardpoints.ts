import type { AirframeId, BodyPoint } from "../airframes";
import { HARDPOINT_POSITIONS } from "./hardpoint-positions";
import { STORES, type StoreId } from "./catalog";

export type PylonId =
  | "f16-wing" | "f16-centre"
  | "fa18-wing" | "fa18-centre"
  | "f15-wing" | "f15-centre"
  | "mig29-wing" | "mig29-centre"
  | "su27-wing" | "su27-tunnel"
  | "m2000-wing" | "m2000-centre"
  | "f5-wing" | "f5-centre"
  | "jas39-wing" | "jas39-centre"
  | "j10-outer" | "j10-wing" | "j10-centre";

/** Missile rails and ejectors. Each holds one missile. */
export type LauncherId =
  | "lau129" | "lau7" | "lau127" | "lau114" | "lau116" | "lau106"
  | "apu60" | "p72" | "apu470" | "aku470"
  | "lm2000" | "lm530"
  | "jas-rail"
  | "pl8-rail" | "pl12-rail";

/** Racks that hold several bombs or that hold one bomb under a pylon. */
export type RackId = "ter" | "mer" | "ver" | "mbd3" | "single";

export type MountKind = "wingtip" | "wing" | "fuselage" | "centreline";

export interface Hardpoint {
  id: string;
  /** Station number as painted on the aircraft. */
  label: string;
  kind: MountKind;
  /** A pylon hangs from this point, or the launcher when there is no pylon. */
  pylon?: PylonId;
  /** Which launcher carries each missile here. */
  launchers?: Partial<Record<StoreId, LauncherId>>;
  /** Stores carried here, with the most that fit at once. */
  accepts: Partial<Record<StoreId, number>>;
  /** The station on the other side, which takes the same load in a symmetric loadout. */
  mirror?: string;
  /** A launcher on the shoulder of another station's pylon, which must be fitted with it. */
  host?: string;
  /** A rail on the end of the wing carries its missile outboard, level with the wing, and not below. */
  outboard?: boolean;
  /** A launcher on a lower fuselage corner, turned outward by this much so the missile's fins clear the skin. */
  cantDeg?: number;
}

type Layout = readonly Hardpoint[];

const pair = (left: Omit<Hardpoint, "mirror">, right: Omit<Hardpoint, "mirror">): Hardpoint[] => [
  { ...left, mirror: right.id },
  { ...right, mirror: left.id },
];

function both(ids: readonly [string, string], labels: readonly [string, string], spec: Omit<Hardpoint, "id" | "label" | "mirror">): Hardpoint[] {
  return pair({ ...spec, id: ids[0], label: labels[0] }, { ...spec, id: ids[1], label: labels[1] });
}

const F16: Layout = [
  ...both(["l1", "r9"], ["1", "9"], { kind: "wingtip", outboard: true, launchers: { aim9m: "lau129", aim120c: "lau129" }, accepts: { aim9m: 1, aim120c: 1 } }),
  ...both(["l2", "r8"], ["2", "8"], { kind: "wing", pylon: "f16-wing", launchers: { aim9m: "lau129", aim120c: "lau129" }, accepts: { aim9m: 1, aim120c: 1 } }),
  ...both(["l3", "r7"], ["3", "7"], {
    kind: "wing", pylon: "f16-wing", launchers: { aim9m: "lau129", aim120c: "lau129" },
    accepts: { aim9m: 1, aim120c: 1, mk82: 3, mk82se: 3, mk84: 1, gbu12: 1, agm65d: 1, lau68: 1 },
  }),
  ...both(["l4", "r6"], ["4", "6"], { kind: "wing", pylon: "f16-wing", accepts: { tank370: 1, mk82: 1, mk82se: 1, mk84: 1, gbu12: 1 } }),
  { id: "c5", label: "5", kind: "centreline", pylon: "f16-centre", accepts: { tank300: 1 } },
];

const FA18: Layout = [
  ...both(["l1", "r9"], ["1", "9"], { kind: "wingtip", outboard: true, launchers: { aim9m: "lau7" }, accepts: { aim9m: 1 } }),
  ...both(["l2", "r8"], ["2", "8"], {
    kind: "wing", pylon: "fa18-wing", launchers: { aim9m: "lau127", aim120c: "lau127", aim7m: "lau116" },
    accepts: { aim9m: 1, aim120c: 1, aim7m: 1, mk82: 2, mk82se: 2, mk84: 1, gbu12: 1, agm65d: 1, lau61: 1 },
  }),
  ...both(["l3", "r7"], ["3", "7"], {
    kind: "wing", pylon: "fa18-wing", launchers: { aim7m: "lau116", aim120c: "lau127", aim9m: "lau127" },
    accepts: { aim7m: 1, aim120c: 1, aim9m: 1, tank330: 1, mk82: 2, mk82se: 2, mk84: 1, gbu12: 1, agm65d: 1, lau61: 1 },
  }),
  ...both(["l4", "r6"], ["4", "6"], { kind: "fuselage", cantDeg: 45, launchers: { aim7m: "lau116", aim120c: "lau116" }, accepts: { aim7m: 1, aim120c: 1 } }),
  { id: "c5", label: "5", kind: "centreline", pylon: "fa18-centre", accepts: { tank330: 1, mk82: 1, mk84: 1 } },
];

const F15: Layout = [
  ...pair(
    { id: "l2a", label: "2A", kind: "wing", host: "l2", launchers: { aim9m: "lau114", aim120c: "lau114" }, accepts: { aim9m: 1, aim120c: 1 } },
    { id: "r8b", label: "8B", kind: "wing", host: "r8", launchers: { aim9m: "lau114", aim120c: "lau114" }, accepts: { aim9m: 1, aim120c: 1 } },
  ),
  ...pair(
    { id: "l2b", label: "2B", kind: "wing", host: "l2", launchers: { aim9m: "lau114", aim120c: "lau114" }, accepts: { aim9m: 1, aim120c: 1 } },
    { id: "r8a", label: "8A", kind: "wing", host: "r8", launchers: { aim9m: "lau114", aim120c: "lau114" }, accepts: { aim9m: 1, aim120c: 1 } },
  ),
  ...both(["l2", "r8"], ["2", "8"], { kind: "wing", pylon: "f15-wing", accepts: { tank610: 1 } }),
  ...both(["l3", "r7"], ["3", "7"], { kind: "fuselage", cantDeg: 45, launchers: { aim7m: "lau106", aim120c: "lau106" }, accepts: { aim7m: 1, aim120c: 1 } }),
  ...both(["l4", "r6"], ["4", "6"], { kind: "fuselage", cantDeg: 45, launchers: { aim7m: "lau106", aim120c: "lau106" }, accepts: { aim7m: 1, aim120c: 1 } }),
  { id: "c5", label: "5", kind: "centreline", pylon: "f15-centre", accepts: { tank610: 1 } },
];

const MIG29: Layout = [
  ...both(["l1", "r6"], ["1", "6"], { kind: "wing", pylon: "mig29-wing", launchers: { r60m: "apu60", r73: "p72" }, accepts: { r60m: 1, r73: 1 } }),
  ...both(["l2", "r5"], ["2", "5"], {
    kind: "wing", pylon: "mig29-wing", launchers: { r60m: "apu60", r73: "p72" },
    accepts: { r60m: 1, r73: 1, fab250: 1, fab500: 1, kab500l: 1, kh29t: 1, b8m1: 1 },
  }),
  ...both(["l3", "r4"], ["3", "4"], {
    kind: "wing", pylon: "mig29-wing", launchers: { r27r: "apu470", r73: "p72", r60m: "apu60" },
    accepts: { r27r: 1, r73: 1, r60m: 1, fab250: 1, fab500: 1, kab500l: 1, kh29t: 1, b8m1: 1 },
  }),
  { id: "c7", label: "7", kind: "centreline", pylon: "mig29-centre", accepts: { ptb1150: 1 } },
];

const SU27: Layout = [
  ...both(["l1", "r10"], ["1", "10"], { kind: "wingtip", launchers: { r73: "p72" }, accepts: { r73: 1 } }),
  ...both(["l2", "r9"], ["2", "9"], { kind: "wing", pylon: "su27-wing", launchers: { r73: "p72" }, accepts: { r73: 1 } }),
  ...both(["l3", "r8"], ["3", "8"], {
    kind: "wing", pylon: "su27-wing", launchers: { r27r: "apu470", r27er: "apu470" },
    accepts: { r27r: 1, r27er: 1, fab250: 4, fab500: 1, kab500l: 1, kh29t: 1, b8m1: 1 },
  }),
  ...both(["l4", "r7"], ["4", "7"], { kind: "fuselage", launchers: { r27r: "aku470", r27er: "aku470" }, accepts: { r27r: 1, r27er: 1 } }),
  ...both(["c5", "c6"], ["5", "6"], {
    kind: "centreline", pylon: "su27-tunnel", launchers: { r27r: "aku470", r27er: "aku470" },
    accepts: { r27r: 1, r27er: 1, fab250: 4, fab500: 1, kab500l: 1 },
  }),
];

const M2000: Layout = [
  ...both(["l1", "r9"], ["1", "9"], { kind: "wing", pylon: "m2000-wing", launchers: { magic2: "lm2000" }, accepts: { magic2: 1 } }),
  ...both(["l2", "r8"], ["2", "8"], {
    kind: "wing", pylon: "m2000-wing", launchers: { super530d: "lm530" },
    accepts: { super530d: 1, rpl522: 1, sampt25: 1, mk82: 1, gbu12: 1, as30l: 1 },
  }),
  ...both(["l3", "r7"], ["3", "7"], { kind: "fuselage", accepts: { sampt25: 1, mk82: 1, gbu12: 1 } }),
  ...both(["l4", "r6"], ["4", "6"], { kind: "fuselage", accepts: { sampt25: 1, mk82: 1, gbu12: 1 } }),
  { id: "c5", label: "5", kind: "centreline", pylon: "m2000-centre", accepts: { rpl522: 1, sampt25: 1, mk82: 1, gbu12: 1, as30l: 1 } },
];

const F5: Layout = [
  ...both(["l1", "r7"], ["1", "7"], { kind: "wingtip", outboard: true, launchers: { aim9p: "lau7" }, accepts: { aim9p: 1 } }),
  ...both(["l2", "r6"], ["2", "6"], { kind: "wing", pylon: "f5-wing", accepts: { mk82: 1, mk82se: 1, gbu12: 1, lau68: 1 } }),
  ...both(["l3", "r5"], ["3", "5"], { kind: "wing", pylon: "f5-wing", accepts: { tank275: 1, mk82: 1, mk82se: 1, mk84: 1, gbu12: 1, lau68: 1 } }),
  { id: "c4", label: "4", kind: "centreline", pylon: "f5-centre", accepts: { tank275: 1, mk82: 1, mk82se: 1, gbu12: 1 } },
];

const JAS39: Layout = [
  ...both(["l1", "r8"], ["1", "8"], { kind: "wingtip", outboard: true, launchers: { irist: "jas-rail", aim9m: "jas-rail" }, accepts: { irist: 1, aim9m: 1 } }),
  ...both(["l2", "r7"], ["2", "7"], {
    kind: "wing", pylon: "jas39-wing", launchers: { irist: "jas-rail", aim9m: "jas-rail", aim120c: "jas-rail" },
    accepts: { irist: 1, aim9m: 1, aim120c: 1, mk82: 1, gbu12: 1, agm65d: 1, lau68: 1 },
  }),
  ...both(["l3", "r6"], ["3", "6"], {
    kind: "wing", pylon: "jas39-wing", launchers: { aim120c: "jas-rail" },
    accepts: { aim120c: 1, mk82: 1, mk84: 1, tank1100: 1, gbu12: 1, lau68: 1 },
  }),
  { id: "c4", label: "4", kind: "centreline", pylon: "jas39-centre", accepts: { tank1100: 1, mk82: 1 } },
];

const J10: Layout = [
  ...both(["l1", "r11"], ["1", "11"], { kind: "wing", pylon: "j10-outer", launchers: { pl8: "pl8-rail" }, accepts: { pl8: 1 } }),
  ...both(["l2", "r10"], ["2", "10"], {
    kind: "wing", pylon: "j10-wing", launchers: { pl8: "pl8-rail", pl11: "pl12-rail", pl12: "pl12-rail" },
    accepts: { pl8: 1, pl11: 1, pl12: 1, b250_3: 1, ls500j: 1, kd88: 1, hf7: 1 },
  }),
  ...both(["l3", "r9"], ["3", "9"], { kind: "wing", pylon: "j10-wing", launchers: { pl12: "pl12-rail" }, accepts: { tank1600: 1, b250_3: 1, pl12: 1, ls500j: 1, hf7: 1 } }),
  ...both(["l4", "r8"], ["4", "8"], { kind: "fuselage", accepts: { b250_3: 1 } }),
  ...both(["l5", "r7"], ["5", "7"], { kind: "fuselage", accepts: { b250_3: 1 } }),
  { id: "c6", label: "6", kind: "centreline", pylon: "j10-centre", accepts: { tank800: 1, b250_3: 1 } },
];

export const HARDPOINTS: Record<AirframeId, Layout> = {
  f16c: F16,
  fa18c: FA18,
  f15c: F15,
  mig29a: MIG29,
  su27s: SU27,
  m2000c: M2000,
  f5e: F5,
  jas39c: JAS39,
  j10a: J10,
};

export function hardpoints(id: AirframeId): Layout {
  return HARDPOINTS[id];
}

export function hardpoint(id: AirframeId, station: string): Hardpoint | undefined {
  return HARDPOINTS[id].find((entry) => entry.id === station);
}

/** Where the station meets the airframe, on the model: right, up, nose. */
export function hardpointPosition(id: AirframeId, station: string): BodyPoint {
  return HARDPOINT_POSITIONS[id][station] ?? [0, 0, 0];
}

export interface Carriage {
  pylon?: PylonId;
  launcher?: LauncherId;
  rack?: RackId;
  count: number;
}

/** What hangs between the airframe and the store. */
export function carriage(airframe: AirframeId, station: string, storeId: StoreId, count: number): Carriage {
  const point = hardpoint(airframe, station);
  const entry = STORES[storeId];
  const base = point?.pylon ? { pylon: point.pylon } : {};
  if (entry.kind === "missile") {
    const launcher = point?.launchers?.[storeId];
    return { ...base, ...(launcher ? { launcher } : {}), count: 1 };
  }
  if (entry.kind === "bomb" && count > 1) {
    const rack: RackId = entry.origin === "ru" ? "mbd3" : airframe === "fa18c" ? "ver" : count > 3 ? "mer" : "ter";
    return { ...base, rack, count };
  }
  if (entry.kind === "bomb" && !point?.pylon) return { rack: "single", count: 1 };
  return { ...base, count: 1 };
}
