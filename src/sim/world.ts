import { radians } from "../math";

export type BaseKind = "main" | "civil" | "coastal" | "mountain" | "island" | "highway" | "lakebed" | "remote";
export type Side = "blue" | "red" | "neutral";
export type BaseSides = Readonly<Record<string, Side>>;

export interface Rect { u0: number; u1: number; v0: number; v1: number }

/** Base-local frame: `u` is lateral, positive toward the apron. `v` runs along
 * the runway in the landing direction, so an arrival flies toward +v. */
export interface Airbase {
  id: string;
  name: string;
  kind: BaseKind;
  x: number;
  z: number;
  height: number;
  /** Compass heading of the landing direction. */
  headingDeg: number;
  halfLength: number;
  halfWidth: number;
  /** Lateral offset of the parallel taxiway centreline. 0 when aircraft backtrack. */
  taxiway: number;
  apron: Rect;
  /** Parking spot on the apron, nose toward +v. */
  ramp: { u: number; v: number };
  hangars: number;
  tower: boolean;
  /** Graded ground: lateral extent each side, half length, blend distance. */
  pad: { left: number; right: number; length: number; blend: number; round?: boolean };
  /** A straight road that the strip is part of, metres beyond each end. */
  road?: number;
  /** Sim yaw of +v and its sine and cosine. */
  yaw: number;
  sin: number;
  cos: number;
}

export const BASE = { x: -4100, z: 1800, height: 120, halfLength: 1450, halfWidth: 38 } as const;

type Plan = Pick<Airbase, "id" | "name" | "kind" | "x" | "z" | "height" | "headingDeg" | "halfLength" | "halfWidth"> &
  Partial<Omit<Airbase, "yaw" | "sin" | "cos" | "pad">> & { blend?: number; round?: boolean };

function airbase(plan: Plan): Airbase {
  const { halfWidth: w, halfLength: l } = plan;
  const taxiway = plan.taxiway ?? 0;
  const lane = taxiway || w;
  const apron = plan.apron ?? { u0: lane + 12, u1: lane + 140, v0: -190, v1: 190 };
  const ramp = plan.ramp ?? { u: (apron.u0 + apron.u1) / 2, v: (apron.v0 + apron.v1) / 2 };
  const reach = plan.hangars || plan.tower ? apron.u1 + 75 : apron.u1;
  const yaw = Math.PI - radians(plan.headingDeg);
  return {
    taxiway, apron, ramp, hangars: 0, tower: false, ...plan,
    pad: plan.round
      ? { left: 1100, right: 1100, length: l + 900, blend: plan.blend ?? 720, round: true }
      : { left: w + 380, right: reach + 380, length: l + 420, blend: plan.blend ?? 720 },
    yaw, sin: Math.sin(yaw), cos: Math.cos(yaw),
  };
}

const MAIN: Airbase = {
  ...airbase({
    id: "corran", name: "Corran", kind: "main", ...BASE, headingDeg: 180, taxiway: 162,
    apron: { u0: 115, u1: 260, v0: -520, v1: 520 }, ramp: { u: 186, v: 266 }, hangars: 7, tower: true,
  }),
  pad: { left: 550, right: 550, length: BASE.halfLength + 340, blend: 720 },
};

export const AIRBASES: readonly Airbase[] = [
  MAIN,
  airbase({
    id: "ellis", name: "Port Ellis", kind: "civil", x: 16900, z: 17200, height: 66, headingDeg: 340,
    halfLength: 1700, halfWidth: 30, taxiway: 150, apron: { u0: 162, u1: 400, v0: -480, v1: 360 },
    hangars: 3, tower: true,
  }),
  airbase({
    id: "gull", name: "Gull Point", kind: "coastal", x: 24300, z: -15200, height: 230, headingDeg: 172,
    halfLength: 1200, halfWidth: 25, taxiway: 115, hangars: 4, tower: true,
  }),
  airbase({
    id: "skerry", name: "Skerry", kind: "island", x: -7600, z: -14800, height: 42, headingDeg: 174,
    halfLength: 850, halfWidth: 20, hangars: 2, blend: 620,
  }),
  airbase({
    id: "ossa", name: "Ossa Flats", kind: "lakebed", x: -20300, z: 16600, height: 385, headingDeg: 160,
    halfLength: 1800, halfWidth: 45, hangars: 2, blend: 1700, round: true,
  }),
  airbase({
    id: "varda", name: "Varda", kind: "mountain", x: -14600, z: 29400, height: 410, headingDeg: 92,
    halfLength: 750, halfWidth: 18, hangars: 1, blend: 560,
    apron: { u0: 30, u1: 120, v0: 380, v1: 640 },
  }),
  airbase({
    id: "kell", name: "Kell Road", kind: "highway", x: -21000, z: -23600, height: 95, headingDeg: 268,
    halfLength: 800, halfWidth: 13, road: 7000, apron: { u0: 15, u1: 75, v0: -160, v1: 160 }, hangars: 0,
  }),
  airbase({
    id: "tarn", name: "Tarn", kind: "remote", x: -5200, z: -26300, height: 380, headingDeg: 40,
    halfLength: 600, halfWidth: 15, apron: { u0: 20, u1: 95, v0: 340, v1: 560 }, hangars: 1,
  }),
];

export function baseById(id: string | undefined): Airbase {
  return AIRBASES.find(b => b.id === id) ?? MAIN;
}

export { MAIN as MAIN_BASE };

export function sideOf(sides: BaseSides | undefined, base: Airbase): Side {
  return sides?.[base.id] ?? "neutral";
}

/** Sides as the pilot sees them: their own side drawn as blue. */
export function ownSides(sides: BaseSides | undefined, own: Side | undefined): BaseSides | undefined {
  if (!sides || own !== "red") return sides;
  const swap: Record<Side, Side> = { blue: "red", red: "blue", neutral: "neutral" };
  return Object.fromEntries(Object.entries(sides).map(([id, side]) => [id, swap[side]]));
}

/** Two-digit runway numbers, landing direction first. */
export function designators(base: Airbase): [string, string] {
  const number = (deg: number) => {
    const n = Math.round(((deg % 360) + 360) % 360 / 10) || 36;
    return String(n).padStart(2, "0");
  };
  return [number(base.headingDeg), number(base.headingDeg + 180)];
}

export function toLocal(base: Airbase, x: number, z: number) {
  const dx = x - base.x, dz = z - base.z;
  return { u: dx * base.cos - dz * base.sin, v: dx * base.sin + dz * base.cos };
}

export function toWorld(base: Airbase, u: number, v: number) {
  return { x: base.x + u * base.cos + v * base.sin, z: base.z - u * base.sin + v * base.cos };
}

/** The circle that bounds free flight and missions, centred on the map. */
export const WORLD = { x: 0, z: 0, radius: 38_000 } as const;

export interface Landmark {
  kind: "town" | "bridge" | "lighthouse" | "mast" | "windfarm" | "platform" | "ship" | "dam";
  name?: string;
  x: number;
  z: number;
  /** Heading in degrees, for bridges, ships and rows. */
  heading?: number;
  /** Span or extent in metres. */
  size?: number;
  /** Deck height for bridges. */
  deck?: number;
}

export const LANDMARKS: readonly Landmark[] = [
  { kind: "town", name: "Ellis", x: 21300, z: 18900, size: 1500 },
  { kind: "bridge", name: "Ashwater bridge", x: 9920, z: -9342, heading: 35, deck: 70 },
  { kind: "bridge", name: "Redwall bridge", x: 13600, z: 29600, heading: 134, deck: 640 },
  { kind: "lighthouse", name: "Gull Point light", x: 26200, z: -18150 },
  { kind: "lighthouse", x: -8650, z: -16150 },
  { kind: "mast", x: -7000, z: -30300 },
  { kind: "mast", x: 19600, z: 1300 },
  { kind: "mast", x: -2200, z: 21000 },
  { kind: "windfarm", name: "Wind farm", x: -25500, z: -26500, heading: 20, size: 3200 },
  { kind: "platform", name: "Platform", x: -16500, z: -9000 },
  { kind: "ship", x: -12000, z: -5500, heading: 70 },
  { kind: "ship", x: -21000, z: -14000, heading: 300 },
  { kind: "ship", x: 1500, z: -13500, heading: 200 },
  { kind: "ship", x: 31000, z: -9000, heading: 10 },
  { kind: "ship", x: 26500, z: 21500, heading: 120 },
];
