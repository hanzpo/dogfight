import * as T from "three";
import { fieldElevation } from "../sim/airfield";
import { DAM_WORKS } from "../sim/landmarks";
import { DAM } from "../sim/landforms";
import { TERRAIN_GRID_STEP_M as STEP } from "../sim/terrain";
import { Kit } from "./kit";

type V = [x: number, y: number, z: number];

const LIFT = .8;
const CONCRETE = [0x9c988e, 0x949086] as const;
const JOINT = 0x76736b;
const CHUTE = [0xaeaaa0, 0x9f9b92] as const;
const ABUTMENT = 0x8b877d;
const ROAD = 0x4a4c4e;
const STEEL = 0x56636b;

/** The terrain's own two triangles in each grid cell, with its diagonal. */
function cell(x0: number, z0: number): V[][] {
  const x1 = x0 + STEP, z1 = z0 + STEP;
  const v = (x: number, z: number): V => [x, fieldElevation(x, z), z];
  return [[v(x0, z0), v(x0, z1), v(x1, z0)], [v(x1, z1), v(x1, z0), v(x0, z1)]];
}

/** Keep the part of a convex polygon with `axis` between lo and hi. Clipped
 * pieces stay in the plane of the face they came from. */
function clip(poly: V[], axis: 0 | 1 | 2, lo: number, hi: number): V[] {
  const cut = (input: V[], keep: (p: V) => number) => {
    const out: V[] = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i]!, b = input[(i + 1) % input.length]!;
      const da = keep(a), db = keep(b);
      if (da >= 0) out.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      }
    }
    return out;
  };
  return cut(cut(poly, p => p[axis] - lo), p => hi - p[axis]);
}

function fill(kit: Kit, poly: V[], tint: number, lift = LIFT) {
  if (poly.length < 3) return;
  const points: number[] = [];
  for (let i = 1; i + 1 < poly.length; i++) {
    for (const p of [poly[0]!, poly[i]!, poly[i + 1]!]) points.push(p[0], p[1] + lift, p[2]);
  }
  kit.triangles(points, tint);
}

/** Where the plane z = c crosses a face triangle, top end first. */
function crossing(tri: V[], c: number): [V, V] | undefined {
  const hits: V[] = [];
  for (let i = 0; i < 3; i++) {
    const a = tri[i]!, b = tri[(i + 1) % 3]!;
    if ((a[2] - c) * (b[2] - c) > 0 || a[2] === b[2]) continue;
    const t = (c - a[2]) / (b[2] - a[2]);
    hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, c]);
  }
  if (hits.length < 2) return;
  return hits[0]![1] > hits[1]![1] ? [hits[0]!, hits[1]!] : [hits[1]!, hits[0]!];
}

/** Bands across the face in z: monoliths with joints between them, and the spillway chute. */
function bands() {
  const { spillway } = DAM_WORKS;
  const out: { z0: number; z1: number; tint: number; chute?: boolean }[] = [];
  const width = STEP / 5, joint = 1.4;
  let k = 0;
  for (let z = DAM.z0; z < DAM.z1 - 1; z += width, k++) {
    const end = Math.min(z + width, DAM.z1);
    const parts: [number, number][] = [];
    if (end <= spillway.z0 || z >= spillway.z1) parts.push([z, end]);
    else {
      if (z < spillway.z0) parts.push([z, spillway.z0]);
      if (end > spillway.z1) parts.push([spillway.z1, end]);
    }
    for (const [a, b] of parts) {
      const first = a === DAM.z0 || a === spillway.z1 ? a : a + joint;
      if (first > a) out.push({ z0: a, z1: first, tint: JOINT });
      out.push({ z0: first, z1: b, tint: CONCRETE[k % 2]! });
    }
  }
  out.push({ z0: spillway.z0, z1: spillway.z1, tint: CHUTE[0], chute: true });
  return out;
}

/** The downstream face, drawn on the terrain triangles of the dam wedge. */
export function damFace(): V[][] {
  const faces: V[][] = [];
  for (let z = DAM.z0; z < DAM.z1 - 1; z += STEP) faces.push(...cell(DAM.x - STEP, z));
  return faces;
}

function face(kit: Kit) {
  const faces = damFace();
  for (const band of bands()) {
    for (const tri of faces) {
      const piece = clip(tri, 2, band.z0, band.z1);
      if (!band.chute) {
        fill(kit, piece, band.tint);
        continue;
      }
      for (let y = 0, i = 0; y < DAM.crest; y += 7, i++) fill(kit, clip(piece, 1, y, y + 7), CHUTE[i % 2]!);
    }
  }
  const { spillway } = DAM_WORKS;
  for (const c of [spillway.z0 + .8, spillway.z1 - .8]) {
    for (const tri of faces) {
      const line = crossing(tri, c);
      if (!line) continue;
      const [top, bottom] = line;
      kit.beam(new T.Vector3(top[0], top[1] + 3.2, c), new T.Vector3(bottom[0], bottom[1] + 3.2, c), 1.6, 6, CONCRETE[0]);
    }
  }
  // Where the wedge meets the valley walls, the concrete laps onto the hillside.
  const reach = 34;
  for (const [x, z, lo, hi] of [
    [DAM.x - STEP, DAM.z0 - STEP, DAM.z0 - reach, DAM.z0], [DAM.x - STEP, DAM.z1, DAM.z1, DAM.z1 + reach],
    [DAM.x, DAM.z0 - STEP, DAM.z0 - reach, DAM.z0], [DAM.x, DAM.z1, DAM.z1, DAM.z1 + reach],
    [DAM.x, DAM.z0, DAM.z0, DAM.z0 + reach], [DAM.x, DAM.z1 - STEP, DAM.z1 - reach, DAM.z1],
  ] as const) {
    for (const tri of cell(x, z)) {
      const piece = clip(clip(tri, 2, lo, hi), 1, -Infinity, DAM_WORKS.road + 30);
      fill(kit, x === DAM.x ? clip(piece, 0, DAM.x, DAM.x + 60) : piece, ABUTMENT);
    }
  }
}

function crest(kit: Kit) {
  const { crest, road, parapet, spillway, intake, ends: [z0, z1] } = DAM_WORKS;
  const mid = (z0 + z1) / 2, length = z1 - z0;
  const at = (x0: number, x1: number, y0: number, y1: number, za: number, zb: number, tint: number) =>
    kit.box(DAM.x + (x0 + x1) / 2, (y0 + y1) / 2, (za + zb) / 2, x1 - x0, y1 - y0, zb - za, tint);
  at(crest.x0, crest.x1, crest.bottom, road, z0, z1, CONCRETE[0]);
  at(crest.x0 + 2.5, crest.x1 - 5.5, road, road + .12, z0, z1, ROAD);
  kit.box(DAM.x + (crest.x0 + crest.x1) / 2 - 1.5, road + .14, mid, .25, .05, length, 0xe8e2c8);
  for (const x of [crest.x0, crest.x1 - .5]) at(x, x + .5, road, road + parapet, z0, z1, 0xd3cfc4);
  for (let z = DAM.z0 + 40; z < DAM.z1; z += 90) {
    if (z > spillway.z0 - 6 && z < spillway.z1 + 6) continue;
    at(crest.x1 - 1.4, crest.x1 - 1.1, road, road + 7, z - .15, z + .15, 0x6b6d6e);
    at(crest.x1 - 2.6, crest.x1 - 1.1, road + 6.8, road + 7.1, z - .3, z + .3, 0x6b6d6e);
  }
  const { pier, deck, piers } = spillway;
  for (const z of piers) {
    at(pier.x0, pier.x1, crest.bottom, deck.top, z - pier.w / 2, z + pier.w / 2, CONCRETE[0]);
    at(pier.x1, pier.x1 + 1.5, crest.bottom, DAM.surface + 2, z - pier.w / 4, z + pier.w / 4, CONCRETE[1]);
  }
  at(deck.x0, deck.x1, deck.top - 2, deck.top, spillway.z0, spillway.z1, CONCRETE[1]);
  for (let i = 0; i + 1 < piers.length; i++) {
    const a = piers[i]! + pier.w / 2, b = piers[i + 1]! - pier.w / 2;
    at(crest.x1 + .2, crest.x1 + 1.4, DAM.surface - 4, road - 1, a + .2, b - .2, STEEL);
    at(deck.x0 + 2, deck.x1 - 2, deck.top, deck.top + 2.6, (a + b) / 2 - 2, (a + b) / 2 + 2, 0xc0bcb2);
  }
  const x = DAM.x + intake.x, foot = DAM.level - 30;
  kit.cylinder(x, (foot + intake.top) / 2, intake.z, intake.r, intake.r, intake.top - foot, CONCRETE[0], 8);
  kit.box(x, intake.top + intake.house / 2, intake.z, 9, intake.house, 9, 0xd3cfc4);
  kit.box(x, intake.top + intake.house + .25, intake.z, 10, .5, 10, 0x5d5a55);
  const from = new T.Vector3(DAM.x + crest.x1, road, intake.z), to = new T.Vector3(x - intake.r, road, intake.z);
  kit.beam(from, to, 3, 1.6, 0x8a8a84);
  for (const side of [-1.4, 1.4]) {
    kit.beam(from.clone().setY(road + 1.4).setZ(intake.z + side), to.clone().setY(road + 1.4).setZ(intake.z + side), .15, 1.2, 0xc9c6bd);
  }
}

/** The stilling basin at the foot of the chute, with white water leaving it. */
function basin(kit: Kit) {
  const { spillway } = DAM_WORKS;
  const foot = DAM.x - STEP;
  const width = spillway.z1 - spillway.z0, mid = (spillway.z0 + spillway.z1) / 2;
  kit.box(foot - 30, -4.5, mid, 72, 10, width + 6, ABUTMENT);
  kit.box(foot - 64, 2.1, mid, 4, 1.8, width + 6, CONCRETE[1]);
  for (const [dx, dz, w, d] of [[-74, -24, 14, 30], [-78, 10, 12, 44], [-92, -4, 10, 22]] as const) {
    kit.box(foot + dx, .45, mid + dz, w, .3, d, 0xc9dadb);
  }
}

export function dam(kit: Kit) {
  face(kit);
  crest(kit);
  basin(kit);
}

/** The dam alone, for checks against the collision. */
export function damGeometry() {
  const kit = new Kit();
  dam(kit);
  return kit.finish();
}
