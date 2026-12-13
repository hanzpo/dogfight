import type { MissileId } from "../airframes";

export type Guidance = "ir" | "sarh" | "arh";
export type Origin = "us" | "ru" | "fr" | "eu" | "cn";

interface Body {
  name: string;
  origin: Origin;
  massKg: number;
  lengthM: number;
  diameterM: number;
  spanM: number;
}

export interface MissileStore extends Body {
  kind: "missile";
  missile: MissileId;
  guidance: Guidance;
}

export interface BombStore extends Body {
  kind: "bomb";
  dragCoefficient: number;
  /** A tail that opens after release and slows the bomb so a low pass clears the blast. */
  retarder?: { dragCoefficient: number; areaM2: number; openS: number };
  explosiveKg: number;
  lethalRadiusM: number;
  armingS: number;
}

export interface GuidedStore extends Body {
  kind: "guided";
  guidance: "laser" | "tv" | "ir";
  dragCoefficient: number;
  explosiveKg: number;
  lethalRadiusM: number;
  armingS: number;
  maxFlightS: number;
  powered?: { propellantKg: number; thrustN: number; burnS: number };
}

export interface RocketPodStore extends Body {
  kind: "rockets";
  rounds: number;
  rippleS: number;
  rocket: {
    name: string;
    massKg: number;
    propellantKg: number;
    thrustN: number;
    burnS: number;
    diameterM: number;
    dragCoefficient: number;
    lethalRadiusM: number;
  };
}

export interface TankStore extends Body {
  kind: "tank";
  /** Usable fuel when full, at 0.8 kg/L. `massKg` is the full tank. */
  fuelKg: number;
}

export type Store = MissileStore | BombStore | GuidedStore | RocketPodStore | TankStore;

const missile = (body: Body, id: MissileId, guidance: Guidance): MissileStore => ({ ...body, kind: "missile", missile: id, guidance });

const HYDRA = {
  name: "Hydra 70",
  massKg: 10.4,
  propellantKg: 2.6,
  thrustN: 5_900,
  burnS: 1.1,
  diameterM: 0.07,
  dragCoefficient: 0.42,
  lethalRadiusM: 10,
};

const TYPE90 = {
  name: "Type 90-1",
  massKg: 14.6,
  propellantKg: 4.4,
  thrustN: 9_400,
  burnS: 0.9,
  diameterM: 0.09,
  dragCoefficient: 0.42,
  lethalRadiusM: 14,
};

const S8 = {
  name: "S-8",
  massKg: 11.3,
  propellantKg: 3.6,
  thrustN: 7_800,
  burnS: 0.75,
  diameterM: 0.08,
  dragCoefficient: 0.42,
  lethalRadiusM: 12,
};

export const STORES = {
  aim9m: missile({ name: "AIM-9M", origin: "us", massKg: 86, lengthM: 2.85, diameterM: 0.127, spanM: 0.64 }, "aim9m", "ir"),
  aim9p: missile({ name: "AIM-9P", origin: "us", massKg: 82, lengthM: 3.07, diameterM: 0.127, spanM: 0.56 }, "aim9p", "ir"),
  irist: missile({ name: "IRIS-T", origin: "eu", massKg: 87, lengthM: 2.94, diameterM: 0.127, spanM: 0.45 }, "irist", "ir"),
  r60m: missile({ name: "R-60M", origin: "ru", massKg: 44, lengthM: 2.14, diameterM: 0.12, spanM: 0.39 }, "r60m", "ir"),
  r73: missile({ name: "R-73", origin: "ru", massKg: 105, lengthM: 2.9, diameterM: 0.17, spanM: 0.51 }, "r73", "ir"),
  magic2: missile({ name: "Magic II", origin: "fr", massKg: 89, lengthM: 2.75, diameterM: 0.157, spanM: 0.66 }, "magic2", "ir"),
  aim7m: missile({ name: "AIM-7M", origin: "us", massKg: 231, lengthM: 3.66, diameterM: 0.203, spanM: 1.02 }, "aim7m", "sarh"),
  r27r: missile({ name: "R-27R", origin: "ru", massKg: 253, lengthM: 4.08, diameterM: 0.23, spanM: 0.77 }, "r27r", "sarh"),
  r27er: missile({ name: "R-27ER", origin: "ru", massKg: 350, lengthM: 4.78, diameterM: 0.26, spanM: 0.8 }, "r27er", "sarh"),
  super530d: missile({ name: "Super 530D", origin: "fr", massKg: 270, lengthM: 3.8, diameterM: 0.263, spanM: 0.62 }, "super530d", "sarh"),
  aim120c: missile({ name: "AIM-120C", origin: "us", massKg: 161, lengthM: 3.66, diameterM: 0.178, spanM: 0.45 }, "aim120c", "arh"),
  pl8: missile({ name: "PL-8", origin: "cn", massKg: 115, lengthM: 2.95, diameterM: 0.16, spanM: 0.8 }, "magic2", "ir"),
  pl11: missile({ name: "PL-11", origin: "cn", massKg: 220, lengthM: 3.7, diameterM: 0.203, spanM: 1.0 }, "aim7m", "sarh"),
  pl12: missile({ name: "PL-12", origin: "cn", massKg: 180, lengthM: 3.85, diameterM: 0.203, spanM: 0.67 }, "aim120c", "arh"),

  mk82: {
    kind: "bomb", name: "Mk 82", origin: "us", massKg: 241, lengthM: 2.21, diameterM: 0.273, spanM: 0.38,
    dragCoefficient: 0.24, explosiveKg: 87, lethalRadiusM: 30, armingS: 2.5,
  },
  mk82se: {
    kind: "bomb", name: "Mk 82 Snakeye", origin: "us", massKg: 252, lengthM: 2.29, diameterM: 0.273, spanM: 0.38,
    dragCoefficient: 0.24, retarder: { dragCoefficient: 1.2, areaM2: 0.55, openS: 0.4 }, explosiveKg: 87, lethalRadiusM: 30, armingS: 1.2,
  },
  mk84: {
    kind: "bomb", name: "Mk 84", origin: "us", massKg: 907, lengthM: 3.84, diameterM: 0.457, spanM: 0.64,
    dragCoefficient: 0.22, explosiveKg: 429, lethalRadiusM: 60, armingS: 4,
  },
  fab250: {
    kind: "bomb", name: "FAB-250 M-62", origin: "ru", massKg: 227, lengthM: 1.96, diameterM: 0.325, spanM: 0.41,
    dragCoefficient: 0.27, explosiveKg: 100, lethalRadiusM: 30, armingS: 2.5,
  },
  fab500: {
    kind: "bomb", name: "FAB-500 M-62", origin: "ru", massKg: 500, lengthM: 2.47, diameterM: 0.4, spanM: 0.48,
    dragCoefficient: 0.27, explosiveKg: 200, lethalRadiusM: 45, armingS: 3,
  },
  sampt25: {
    kind: "bomb", name: "SAMP T25", origin: "fr", massKg: 250, lengthM: 2.37, diameterM: 0.288, spanM: 0.4,
    dragCoefficient: 0.25, explosiveKg: 85, lethalRadiusM: 30, armingS: 2.5,
  },
  b250_3: {
    kind: "bomb", name: "250-3", origin: "cn", massKg: 250, lengthM: 2.2, diameterM: 0.28, spanM: 0.4,
    dragCoefficient: 0.24, explosiveKg: 87, lethalRadiusM: 30, armingS: 2.5,
  },
  gbu12: {
    kind: "guided", guidance: "laser", name: "GBU-12", origin: "us", massKg: 277, lengthM: 3.27, diameterM: 0.273, spanM: 1.37,
    dragCoefficient: 0.28, explosiveKg: 87, lethalRadiusM: 35, armingS: 2, maxFlightS: 90,
  },
  kab500l: {
    kind: "guided", guidance: "laser", name: "KAB-500L", origin: "ru", massKg: 534, lengthM: 3.68, diameterM: 0.4, spanM: 0.85,
    dragCoefficient: 0.27, explosiveKg: 200, lethalRadiusM: 45, armingS: 2.5, maxFlightS: 90,
  },
  ls500j: {
    kind: "guided", guidance: "laser", name: "LS-500J", origin: "cn", massKg: 500, lengthM: 3.5, diameterM: 0.377, spanM: 0.9,
    dragCoefficient: 0.27, explosiveKg: 200, lethalRadiusM: 45, armingS: 2.5, maxFlightS: 90,
  },
  agm65d: {
    kind: "guided", guidance: "ir", name: "AGM-65D", origin: "us", massKg: 220, lengthM: 2.49, diameterM: 0.305, spanM: 0.72,
    dragCoefficient: 0.3, explosiveKg: 57, lethalRadiusM: 25, armingS: 1.2, maxFlightS: 50,
    powered: { propellantKg: 40, thrustN: 4500, burnS: 3.5 },
  },
  kh29t: {
    kind: "guided", guidance: "tv", name: "Kh-29T", origin: "ru", massKg: 680, lengthM: 3.9, diameterM: 0.38, spanM: 1.1,
    dragCoefficient: 0.3, explosiveKg: 317, lethalRadiusM: 55, armingS: 1.5, maxFlightS: 60,
    powered: { propellantKg: 150, thrustN: 12_000, burnS: 4 },
  },
  as30l: {
    kind: "guided", guidance: "laser", name: "AS-30L", origin: "fr", massKg: 520, lengthM: 3.65, diameterM: 0.342, spanM: 1,
    dragCoefficient: 0.29, explosiveKg: 240, lethalRadiusM: 45, armingS: 1.5, maxFlightS: 60,
    powered: { propellantKg: 110, thrustN: 10_000, burnS: 4 },
  },
  kd88: {
    kind: "guided", guidance: "tv", name: "KD-88", origin: "cn", massKg: 670, lengthM: 5.6, diameterM: 0.38, spanM: 1.2,
    dragCoefficient: 0.28, explosiveKg: 165, lethalRadiusM: 45, armingS: 1.5, maxFlightS: 75,
    powered: { propellantKg: 160, thrustN: 8_000, burnS: 6 },
  },

  lau68: {
    kind: "rockets", name: "LAU-68", origin: "us", massKg: 109, lengthM: 2.41, diameterM: 0.25, spanM: 0.25,
    rounds: 7, rippleS: 0.06, rocket: HYDRA,
  },
  lau61: {
    kind: "rockets", name: "LAU-61", origin: "us", massKg: 247, lengthM: 2.21, diameterM: 0.4, spanM: 0.4,
    rounds: 19, rippleS: 0.04, rocket: HYDRA,
  },
  b8m1: {
    kind: "rockets", name: "B-8M1", origin: "ru", massKg: 364, lengthM: 2.75, diameterM: 0.52, spanM: 0.52,
    rounds: 20, rippleS: 0.04, rocket: S8,
  },
  hf7: {
    kind: "rockets", name: "HF-7D", origin: "cn", massKg: 168, lengthM: 2.05, diameterM: 0.36, spanM: 0.36,
    rounds: 7, rippleS: 0.06, rocket: TYPE90,
  },

  tank300: { kind: "tank", name: "300 gal tank", origin: "us", massKg: 1_028, lengthM: 4.6, diameterM: 0.67, spanM: 0.95, fuelKg: 908 },
  tank370: { kind: "tank", name: "370 gal tank", origin: "us", massKg: 1_250, lengthM: 5.0, diameterM: 0.71, spanM: 1.05, fuelKg: 1_120 },
  tank330: { kind: "tank", name: "330 gal tank", origin: "us", massKg: 1_109, lengthM: 4.95, diameterM: 0.68, spanM: 0.86, fuelKg: 999 },
  tank610: { kind: "tank", name: "610 gal tank", origin: "us", massKg: 2_067, lengthM: 7.3, diameterM: 0.81, spanM: 0.81, fuelKg: 1_847 },
  tank275: { kind: "tank", name: "275 gal tank", origin: "us", massKg: 933, lengthM: 4.85, diameterM: 0.61, spanM: 0.75, fuelKg: 833 },
  ptb1150: { kind: "tank", name: "PTB-1150", origin: "ru", massKg: 1_070, lengthM: 5.43, diameterM: 0.72, spanM: 0.72, fuelKg: 920 },
  rpl522: { kind: "tank", name: "RPL-522", origin: "fr", massKg: 1_230, lengthM: 5.75, diameterM: 0.73, spanM: 0.9, fuelKg: 1_040 },
  tank1100: { kind: "tank", name: "1,100 L tank", origin: "eu", massKg: 980, lengthM: 4.6, diameterM: 0.65, spanM: 0.65, fuelKg: 880 },
  tank1600: { kind: "tank", name: "1,600 L tank", origin: "cn", massKg: 1_450, lengthM: 5.8, diameterM: 0.8, spanM: 0.8, fuelKg: 1_280 },
  tank800: { kind: "tank", name: "800 L tank", origin: "cn", massKg: 730, lengthM: 4.3, diameterM: 0.65, spanM: 0.65, fuelKg: 640 },
} as const satisfies Record<string, Store>;

export type StoreId = keyof typeof STORES;

export function store(id: StoreId): Store {
  return STORES[id];
}

export function isStoreId(value: unknown): value is StoreId {
  return typeof value === "string" && Object.hasOwn(STORES, value);
}

export function storeOf(missileId: MissileId): MissileStore | undefined {
  return Object.values(STORES).find((entry): entry is MissileStore => entry.kind === "missile" && entry.missile === missileId);
}
