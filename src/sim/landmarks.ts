import { fieldElevation, groundAt } from "./airfield";
import { DAM } from "./landforms";
import { LANDMARKS, type Airbase, type Landmark } from "./world";

export type Point3 = { x: number; y: number; z: number };

/** Lowest ground under a square footprint, so nothing floats on a slope. */
export function footing(x: number, z: number, r: number) {
  return Math.min(groundAt(x, z), groundAt(x - r, z - r), groundAt(x + r, z - r), groundAt(x - r, z + r), groundAt(x + r, z + r));
}

export interface Building { x: number; z: number; w: number; d: number; base: number; tall: number; tint: number }

const TOWN_TINTS = [0xb9b2a5, 0xa68f7a, 0xd8d2c4, 0x8f8c86, 0xc7b79c, 0x9a7f6b];

/** The town's blocks, from a fixed seed: the same houses for the scenery and the collision. */
export function townBuildings(mark: Landmark): Building[] {
  let seed = 0x2f6e2b1;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4_294_967_296;
  };
  const half = (mark.size ?? 1200) / 2;
  const out: Building[] = [];
  for (let gx = -half; gx <= half; gx += 70) for (let gz = -half; gz <= half; gz += 70) {
    const r = Math.hypot(gx, gz) / half;
    if (r > 1 || random() < .25 + .3 * r) continue;
    for (let k = 0; k < 2; k++) {
      const x = mark.x + gx + (random() - .5) * 26, z = mark.z + gz + (random() - .5) * 26;
      const w = 14 + random() * 22, d = 12 + random() * 20;
      const base = footing(x, z, Math.max(w, d) / 2);
      const top = groundAt(x, z);
      if (base < 2 || top - base > 9) continue;
      const tall = 6 + random() * 10 + (1 - r) * (1 - r) * random() * 48;
      const tint = TOWN_TINTS[Math.floor(random() * TOWN_TINTS.length)]!;
      out.push({ x, z, w, d, base, tall, tint });
    }
  }
  return out;
}

export const TURBINE = { hub: 81, tower: 80, blade: 34 } as const;

/** Turbine feet, in three staggered rows, wherever the ground is dry. */
export function turbines(mark: Landmark): Point3[] {
  const yaw = (mark.heading ?? 0) * Math.PI / 180;
  const along = { x: Math.sin(yaw), z: -Math.cos(yaw) }, across = { x: Math.cos(yaw), z: Math.sin(yaw) };
  const size = mark.size ?? 2400;
  const at: Point3[] = [];
  for (let row = -1; row <= 1; row++) for (let i = 0; i < 5; i++) {
    const s = (i - 2) * size / 5 + row * 140, t = row * 520;
    const x = mark.x + along.x * s + across.x * t, z = mark.z + along.z * s + across.z * t;
    const y = footing(x, z, 5);
    if (y > 3) at.push({ x, y, z });
  }
  return at;
}

export interface Bridge {
  /** Unit vector along the deck. */
  across: { x: number; z: number };
  deck: number;
  /** Distance of each end from the centre, toward -across and +across. */
  a: number;
  b: number;
  arch: boolean;
  /** Pier centres with the ground or seabed under them. */
  piers: { x: number; z: number; ground: number }[];
  /** The arch rib, end to end. */
  rib: Point3[];
  /** Hangers from the rib up to the deck. */
  hangers: [Point3, Point3][];
}

/** A deck at a fixed height between the two points where the ground reaches it. */
export function bridgeLayout(centre: Landmark): Bridge {
  const h = (centre.heading ?? 0) * Math.PI / 180, deck = centre.deck ?? 40;
  const across = { x: Math.sin(h), z: -Math.cos(h) };
  const arch = deck - fieldElevation(centre.x, centre.z) > 250;
  const reach = (sign: number) => {
    for (let d = 20; d < 4000; d += 10) {
      const x = centre.x + across.x * d * sign, z = centre.z + across.z * d * sign;
      if (fieldElevation(x, z) >= deck - 1) return d + 25;
    }
    return 4000;
  };
  const a = reach(-1), b = reach(1);
  const point = (d: number, y: number) => ({ x: centre.x + across.x * d, y, z: centre.z + across.z * d });
  const piers: Bridge["piers"] = [], rib: Point3[] = [], hangers: Bridge["hangers"] = [];
  if (arch) {
    const span = a + b, depth = .3 * span;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, d = -.85 * a + .85 * span * t;
      const p = point(d, deck - 4 - depth * (2 * t - 1) ** 2);
      rib.push(p);
      if (i % 2 === 0 && i > 2 && i < 22) hangers.push([p, point(d, deck - 1)]);
    }
  } else {
    for (let d = -a + 60; d < b - 30; d += 80) {
      const p = point(d, 0);
      piers.push({ x: p.x, z: p.z, ground: Math.max(fieldElevation(p.x, p.z), -10) });
    }
  }
  return { across, deck, a, b, arch, piers, rib, hangers };
}

export const BRIDGE = { width: 14, thickness: 2.2, rail: 6.6, pier: { w: 6, d: 9 }, rib: { w: 5, h: 3.4 }, hanger: 1.2 } as const;

export const BRIDGES = LANDMARKS.filter(mark => mark.kind === "bridge").map(mark => ({ mark, layout: bridgeLayout(mark) }));

/** Where each building stands at an outstation, in base coordinates. */
export function baseLayout(base: Airbase) {
  const { apron } = base;
  const civil = base.kind === "civil";
  const first = civil ? apron.v1 + 70 : (apron.v0 + apron.v1) / 2 - (base.hangars - 1) * 45;
  const hangars = Array.from({ length: base.hangars }, (_, i) => ({ u: apron.u1 + 30, v: first + i * 90 }));
  const tower = base.tower ? { u: apron.u1 + 25, v: apron.v0 - 45 } : undefined;
  const terminal = civil ? { u: apron.u1 + 35, v: (apron.v0 + apron.v1) / 2, length: apron.v1 - apron.v0 - 120 } : undefined;
  return { hangars, tower, terminal };
}

/** The concrete that stands above the terrain wedge of the dam: the crest
 * block with its road and parapets, the spillway piers under a hoist deck, and
 * the intake tower in the lake. Heights are absolute; `x` is east of the dam column. */
export const DAM_WORKS = (() => {
  const mid = -9450, bay = 26;
  const piers = Array.from({ length: 6 }, (_, i) => mid + (i - 2.5) * bay);
  const road = DAM.crest + 2, crest = { x0: -8, x1: 19, bottom: DAM.crest - 14 };
  // Run the crest into each valley wall until the hill covers all of it.
  const buried = (z: number) => [crest.x0, 0, crest.x1].every(dx => groundAt(DAM.x + dx, z) > road + 1.5);
  const into = (from: number, sign: number) => {
    let z = from;
    while (!buried(z)) z += sign;
    return z;
  };
  return {
    road, crest,
    parapet: 1.2,
    ends: [into(DAM.z0, -1), into(DAM.z1, 1)] as const,
    spillway: { z0: piers[0]! - 2, z1: piers.at(-1)! + 2, piers, pier: { x0: -11, x1: 24, w: 4 }, deck: { x0: 1, x1: 15, top: DAM.crest + 12 } },
    intake: { x: 66, z: -8930, r: 7, top: DAM.crest + 14, house: 5 },
  };
})();
