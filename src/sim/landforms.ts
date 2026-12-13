import { noise } from "./noise";
import { terrainElevation, TERRAIN_EXTENT_M, TERRAIN_GRID_STEP_M } from "./terrain";
import { AIRBASES, toWorld, type Airbase } from "./world";

type Point = readonly [x:number, z:number];

const ramp = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

/** The nearest grid vertex. Sea stacks and the dam stand on mesh vertices. */
export function gridLine(value: number) {
  const half = TERRAIN_EXTENT_M / 2;
  return Math.round((value + half) / TERRAIN_GRID_STEP_M) * TERRAIN_GRID_STEP_M - half;
}

/** A smoothed centreline with arc length, for valleys, fjords and canyons. */
export class Path {
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly start: Float64Array;
  readonly length: number;
  readonly box: [x0:number, z0:number, x1:number, z1:number];
  along = 0;

  constructor(control: readonly Point[], reach: number, spacing = 120) {
    const xs: number[] = [], zs: number[] = [];
    for (let i = 0; i + 1 < control.length; i++) {
      const a = control[Math.max(0, i - 1)]!, b = control[i]!, c = control[i + 1]!, d = control[Math.min(control.length - 1, i + 2)]!;
      const steps = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / spacing));
      for (let j = 0; j < steps; j++) {
        const t = j / steps, t2 = t * t, t3 = t2 * t;
        const f = (p: number, q: number, r: number, s: number) =>
          .5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t2 + (3 * q - p - 3 * r + s) * t3);
        xs.push(f(a[0], b[0], c[0], d[0]));
        zs.push(f(a[1], b[1], c[1], d[1]));
      }
    }
    xs.push(control.at(-1)![0]);
    zs.push(control.at(-1)![1]);
    this.x = Float64Array.from(xs);
    this.z = Float64Array.from(zs);
    this.start = new Float64Array(xs.length);
    for (let i = 1; i < xs.length; i++) this.start[i] = this.start[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!);
    this.length = this.start[xs.length - 1]!;
    this.box = [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach];
  }

  /** Distance to the centreline, or Infinity outside the reach. Sets `along`. */
  distance(px: number, pz: number) {
    const [x0, z0, x1, z1] = this.box;
    if (px < x0 || px > x1 || pz < z0 || pz > z1) return Infinity;
    let best = Infinity;
    const xs = this.x, zs = this.z;
    for (let i = 1; i < xs.length; i++) {
      const ax = xs[i - 1]!, az = zs[i - 1]!;
      const dx = xs[i]! - ax, dz = zs[i]! - az;
      const span = this.start[i]! - this.start[i - 1]!;
      let t = ((px - ax) * dx + (pz - az) * dz) / (span * span);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - ax - t * dx, ez = pz - az - t * dz;
      const d = ex * ex + ez * ez;
      if (d < best) {
        best = d;
        this.along = this.start[i - 1]! + t * span;
      }
    }
    return Math.sqrt(best);
  }
}

export type FeatureKind = "volcano" | "fjord" | "canyon" | "plateau" | "mesa" | "river" | "reservoir" | "dam" | "stacks" | "valley" | "grade";

export interface Feature {
  id: string;
  name?: string;
  kind: FeatureKind;
  /** World bounds of everything the feature changes. */
  box: readonly [x0:number, z0:number, x1:number, z1:number];
  /** A base that sits inside this feature by design. */
  host?: string;
  /** Where the map puts the name. */
  label?: Point;
  shape(h: number, x: number, z: number): number;
}

function boxAround(x: number, z: number, r: number): Feature["box"] {
  return [x - r, z - r, x + r, z + r];
}

function volcano(id: string, name: string, cx: number, cz: number, radius: number, rim: number, crater: number, floor: number): Feature {
  return {
    id, name, kind: "volcano", box: boxAround(cx, cz, radius), label: [cx, cz + crater + 900],
    shape(h, x, z) {
      const r = Math.hypot(x - cx, z - cz);
      if (r >= radius) return h;
      const gully = (noise(x / 620 + 31.7, z / 620 - 8.3) - .5) * 150 * Math.min(1, r / (crater * 2));
      const cone = r > crater
        ? -420 + (rim + 420) * Math.pow((radius - r) / (radius - crater), 1.7) + gully
        : floor + (rim - floor) * Math.pow(r / crater, 2.4);
      return Math.max(h, cone);
    },
  };
}

function fjord(id: string, name: string, points: Point[], width: number, uplift: number): Feature {
  const path = new Path(points, width + 2600);
  const [x0, z0, x1, z1] = path.box;
  return {
    id, name, kind: "fjord", box: path.box, label: points[Math.floor(points.length / 2)],
    shape(h, x, z) {
      if (x < x0 || x > x1 || z < z0 || z > z1) return h;
      const d = path.distance(x, z);
      const s = path.along;
      const head = ramp((s - (path.length - 1800)) / 1800);
      const half = width * (1 - .55 * head);
      const raised = h + uplift * (1 - ramp((d - half) / 2400)) * ramp(s / 1500 + .25);
      const floor = -85 + 110 * head;
      const carved = floor + 1500 * ramp((d - half) / 650);
      return Math.min(raised, carved);
    },
  };
}

function plateau(id: string, name: string, cx: number, cz: number, rx: number, rz: number, top: number, cliff: number): Feature {
  return {
    id, name, kind: "plateau", box: [cx - rx - cliff - 700, cz - rz - cliff - 700, cx + rx + cliff + 700, cz + rz + cliff + 700], label: [cx, cz - rz * .6],
    shape(h, x, z) {
      const u = (x - cx) / rx, v = (z - cz) / rz;
      const e = Math.sqrt(u * u + v * v);
      const edge = (e - 1) * Math.min(rx, rz) + (noise(x / 1400 + 3.1, z / 1400 + 7.7) - .5) * 1300;
      if (edge > cliff) return h;
      const level = top + (noise(x / 900 - 4.2, z / 900 + 1.3) - .5) * 150 + (noise(x / 2600 + 6.6, z / 2600 - 2.9) - .5) * 260;
      const mask = 1 - ramp(edge / cliff);
      return h + (Math.max(h, level) - h) * mask;
    },
  };
}

function mesa(id: string, cx: number, cz: number, radius: number, top: number, name?: string): Feature {
  const skirt = 380;
  return {
    id, name, kind: "mesa", box: boxAround(cx, cz, radius * 1.25 + skirt), label: name ? [cx, cz] : undefined,
    shape(h, x, z) {
      const dx = x - cx, dz = z - cz;
      const r = Math.hypot(dx, dz);
      const edge = radius * (1 + .22 * (noise(dx / 700 + 9.4, dz / 700 - 2.2) - .5) * 2);
      if (r > edge + skirt) return h;
      const level = r <= edge ? top : top - (top - h) * ramp((r - edge) / skirt);
      return Math.max(h, level);
    },
  };
}

/** A carved channel whose floor follows the arc length. `profile(d, s)` is
 * the carved height at distance d from the centreline. */
function carve(id: string, kind: FeatureKind, points: Point[], reach: number,
  profile: (d: number, s: number, length: number) => number, extra: Partial<Feature> = {},
  limit?: (x: number, z: number) => boolean): Feature {
  const path = new Path(points, reach);
  return {
    id, kind, box: path.box, ...extra,
    shape(h, x, z) {
      if (limit && !limit(x, z)) return h;
      const d = path.distance(x, z);
      if (d >= reach) return h;
      return Math.min(h, profile(d, path.along, path.length));
    },
  };
}

function stacks(id: string, name: string, points: readonly [x:number, z:number, top:number][]): Feature {
  const snapped = points.map(([x, z, top]) => [gridLine(x), gridLine(z), top] as const);
  const xs = snapped.map(p => p[0]), zs = snapped.map(p => p[1]);
  return {
    id, name, kind: "stacks",
    box: [Math.min(...xs) - 300, Math.min(...zs) - 300, Math.max(...xs) + 300, Math.max(...zs) + 300],
    label: [xs[0]!, zs[0]! - 700],
    shape(h, x, z) {
      for (const [sx, sz, top] of snapped) {
        const d = Math.hypot(x - sx, z - sz);
        if (d < 200) h = Math.max(h, top * (1 - ramp(d / 200)) + h * ramp(d / 200));
      }
      return h;
    },
  };
}

// The dam stands on one column of mesh vertices. Its downstream face is
// the row of triangles to the west, which the wall mesh follows exactly.
export const DAM = {
  x: gridLine(13950), z0: gridLine(-10600), z1: gridLine(-8300), crest: 336, level: 324, surface: 333,
} as const;

export const RESERVOIR_POINTS: Point[] = [
  [DAM.x + 120, -9420], [15000, -9150], [16200, -9800], [17300, -10350], [18600, -9800], [19900, -10450], [20900, -11300],
];

/** The reservoir surface, with the dam column as its western shore. */
export const LAKE = { x0: DAM.x, x1: 22000, z0: -12300, z1: -7900 } as const;

export function lakeLevel(x: number, z: number) {
  return x >= LAKE.x0 && x <= LAKE.x1 && z >= LAKE.z0 && z <= LAKE.z1 ? DAM.surface : 0;
}

const RIVER_POINTS: Point[] = [
  [5200, -11400], [7400, -10700], [8800, -10300], [10200, -9200], [11600, -9500], [12700, -9900], [DAM.x - 40, -9450],
];

const CANYON_POINTS: Point[] = [
  [5200, 31400], [7400, 32300], [9300, 31200], [10800, 31900], [12600, 31100], [13600, 29600],
  [15000, 28700], [16600, 27600], [17600, 26200], [18300, 24600], [18900, 23600],
];

const river = carve("ashwater", "river", RIVER_POINTS, 2200, (d, s, length) => {
  const rise = 14 * s / length;
  d -= (noise(s / 900 + 4.4, 7.1) - .5) * 260;
  if (d < 170) return -9;
  if (d < 330) return -9 + (rise + 15) * ramp((d - 170) / 160);
  if (d < 1050) return 6 + rise + .02 * (d - 330);
  return 20 + rise + 1400 * ramp((d - 1050) / 1150);
}, { name: "Ashwater", label: [9400, -9100] }, x => x < DAM.x - 131);

const reservoir = carve("ashwater-lake", "reservoir", RESERVOIR_POINTS, 1900, (d, s) => {
  const half = 560 + 260 * Math.sin(s / 900);
  if (d < half) return DAM.level - 30;
  return DAM.level - 30 + 1300 * ramp((d - half) / 1300);
}, { name: "Ashwater Lake", label: [17300, -11200] }, x => x > DAM.x + 131);

const dam: Feature = {
  id: "ashwater-dam", name: "Ashwater Dam", kind: "dam",
  box: [DAM.x - 140, DAM.z0 - 10, DAM.x + 140, DAM.z1 + 10], label: [DAM.x - 400, DAM.z1 + 700],
  shape(h, x, z) {
    if (Math.abs(x - DAM.x) > 131 || z < DAM.z0 - 1 || z > DAM.z1 + 1) return h;
    return DAM.crest;
  },
};

const canyon = carve("redwall", "canyon", CANYON_POINTS, 2400, (d, s, length) => {
  const t = s / length;
  const floor = 360 * Math.pow(1 - t, 1.25) - 12;
  const gate = Math.exp(-(((s - .52 * length) / 420) ** 2));
  const half = 430 - 280 * gate + 90 * Math.sin(s / 700);
  if (d < half) return floor;
  return floor + 1600 * ramp((d - half) / (560 - 200 * gate));
}, { name: "Redwall Canyon", label: [11200, 32700] });

export const CANYON_GATE = { s: .52 } as const;

/** A straight road graded to an even fall, with the strip level in the middle. */
function highway(base: Airbase): Feature {
  const run = base.halfLength + base.road!;
  const a = toWorld(base, 0, -run), b = toWorld(base, 0, run);
  const ends = [a, b].map(p => terrainElevation(p.x, p.z));
  const flat = base.halfLength + 300;
  const pad = 640;
  return {
    id: base.id + "-road", kind: "grade", host: base.id,
    box: [Math.min(a.x, b.x) - pad, Math.min(a.z, b.z) - pad, Math.max(a.x, b.x) + pad, Math.max(a.z, b.z) + pad],
    shape(h, x, z) {
      const dx = x - base.x, dz = z - base.z;
      const u = dx * base.cos - dz * base.sin, v = dx * base.sin + dz * base.cos;
      const d = Math.max(Math.abs(u) - 160, Math.abs(v) - run - 300, 0);
      if (d >= pad) return h;
      const t = Math.min(1, Math.max(0, (Math.abs(v) - flat) / (run - flat)));
      const level = base.height + (ends[v < 0 ? 0 : 1]! - base.height) * t;
      return level + (h - level) * ramp(d / pad);
    },
  };
}

/** An approach valley cut along the final, rising gently away from the threshold. */
function approach(base: Airbase, length: number, half: number): Feature {
  const start = toWorld(base, 0, -base.halfLength - 150), end = toWorld(base, 0, -base.halfLength - length);
  const feature = carve(base.id + "-valley", "valley", [[start.x, start.z], [end.x, end.z]], half + 900, (d, s) => {
    const floor = base.height + .02 * s;
    return floor + 1600 * ramp((d - half) / 900);
  });
  return { ...feature, host: base.id };
}

export const FEATURES: readonly Feature[] = [
  volcano("calder", "Mount Calder", -26500, -7200, 6600, 1180, 760, 860),
  fjord("hollin", "Hollin Fjord", [
    [-21800, -33400], [-19200, -33100], [-17000, -31900], [-14600, -32500], [-12300, -31600], [-10300, -31000],
  ], 420, 420),
  fjord("skarn", "Skarn Fjord", [
    [12400, -34200], [9800, -33600], [7600, -34400], [5200, -33300], [2900, -33800], [900, -32700],
  ], 440, 620),
  plateau("tablelands", "Tablelands", 11200, 31200, 6800, 4300, 680, 420),
  canyon,
  mesa("mesa-north", -24400, 12700, 950, 720, "Sentinel Mesa"),
  mesa("mesa-west", -24800, 15900, 800, 650),
  mesa("mesa-east", -16300, 15300, 700, 720),
  mesa("mesa-south", -23400, 19700, 900, 780),
  mesa("mesa-butte", -17100, 18700, 560, 690),
  river, reservoir, dam,
  stacks("teeth", "The Teeth", [
    [27950, -12100, 135], [28480, -11580, 170], [28740, -12630, 110], [29270, -11320, 90], [28200, -10800, 120],
  ]),
  ...AIRBASES.filter(b => b.road).map(highway),
  ...AIRBASES.filter(b => b.kind === "mountain").map(b => approach(b, 7800, 360)),
];

/** Shape the open terrain. Bases grade their own pads on top of this. */
export function landform(h: number, x: number, z: number) {
  for (const f of FEATURES) {
    const b = f.box;
    if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    h = f.shape(h, x, z);
  }
  return h;
}
