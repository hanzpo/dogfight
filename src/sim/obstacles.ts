import { Quaternion, Vector3 } from "three";
import { airframe } from "./airframes";
import { BASE, HANGAR, TOWER } from "./airfield";
import { bodyAxes } from "./flight-model";
import { contactProbes } from "./landing-gear";
import {
  baseLayout, BRIDGE, BRIDGES, DAM_WORKS, footing, townBuildings, TURBINE, turbines, type Point3,
} from "./landmarks";
import { DAM } from "./landforms";
import { AIRBASES, LANDMARKS, MAIN_BASE, type Airbase, type Landmark } from "./world";
import type { AircraftState } from "./types";

/** A box on any three axes, or an upright cylinder. Each has a world bound. */
export type Solid = { name: string; bound: [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number] } & (
  | { kind: "box"; c: [number, number, number]; axes: [number, number, number][]; half: [number, number, number] }
  | { kind: "cylinder"; x: number; z: number; r: number; y0: number; y1: number }
);

function box(name: string, c: [number, number, number], half: [number, number, number], axes: [number, number, number][]): Solid {
  const extent = [0, 1, 2].map(k => axes.reduce((sum, axis, i) => sum + Math.abs(axis[k]!) * half[i]!, 0));
  return {
    name, kind: "box", c, half, axes,
    bound: [c[0] - extent[0]!, c[1] - extent[1]!, c[2] - extent[2]!, c[0] + extent[0]!, c[1] + extent[1]!, c[2] + extent[2]!],
  };
}

/** An upright box turned about the vertical as three.js turns it: width on local x, depth on local z. */
export function upright(name: string, x: number, y0: number, y1: number, z: number, w: number, d: number, yaw = 0): Solid {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return box(name, [x, (y0 + y1) / 2, z], [w / 2, (y1 - y0) / 2, d / 2], [[c, 0, -s], [0, 1, 0], [s, 0, c]]);
}

function cylinder(name: string, x: number, z: number, r: number, y0: number, y1: number): Solid {
  return { name, kind: "cylinder", x, z, r, y0, y1, bound: [x - r, y0, z - r, x + r, y1, z + r] };
}

/** A slab from a to b, `w` wide and `h` deep, level across its width. */
function beam(name: string, a: Point3, b: Point3, w: number, h: number): Solid {
  const d = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
  const length = d.length();
  d.normalize();
  const side = Math.abs(d.y) > .999 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0).cross(d).normalize();
  const up = d.clone().cross(side);
  return box(name, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], [w / 2, h / 2, length / 2],
    [side.toArray(), up.toArray(), d.toArray()]);
}

/** Map a box in a base's frame (u across, v along the runway) to the world. */
function onBase(base: Airbase) {
  return (name: string, u: number, y0: number, y1: number, v: number, w: number, d: number) => {
    const x = base.x + u * base.cos + v * base.sin, z = base.z - u * base.sin + v * base.cos;
    return upright(name, x, base.height + y0, base.height + y1, z, w, d, base.yaw);
  };
}

type Place = ReturnType<typeof onBase>;

// Each end of the roof falls from the ridge to the eaves; three steps follow it.
function hangar(place: Place, u: number, v: number, open: boolean) {
  const at = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    place("hangar", u + (x0 + x1) / 2, y0, y1, v + (z0 + z1) / 2, x1 - x0, z1 - z0);
  const roof = [at(-27.3, 26.8, 12.3, 14.6, -19, 19), at(-27.3, 26.8, 14.6, 15.8, -9.5, 9.5), at(-27.3, 26.8, 15.8, 16.9, -3, 3)];
  if (!open) return [at(-27.3, 26.8, 0, 12.3, -39, 39), ...roof];
  return [
    ...roof,
    at(-27.3, 26.8, 11.7, 12.3, -39, 39),
    at(25.4, 26.8, 0, 11.7, -39, 39),
    at(-27.3, 26.8, 0, 11.7, 37.4, 39), at(-27.3, 26.8, 0, 11.7, -39, -37.4),
    at(-27.3, -25, 0, 11.7, 14.8, 37.4), at(-27.3, -25, 0, 11.7, -37.4, -14.8),
    at(-27.3, -25, 10.2, 11.7, -14.8, 14.8),
  ];
}

function tower(place: Place, base: Airbase, u: number, v: number) {
  const centre = (du: number, dv: number) => ({
    x: base.x + (u + du) * base.cos + (v + dv) * base.sin, z: base.z - (u + du) * base.sin + (v + dv) * base.cos,
  });
  const cab = centre(0, 0), mast = centre(1.1, -.9);
  return [
    place("tower", u, 0, 29.3, v, 11.6, 11.6),
    place("tower", u + 13.04, 0, 4.8, v + 3.4, 15.2, 24.6),
    cylinder("tower", cab.x, cab.z, 8.8, base.height + 29.3, base.height + 38.7),
    cylinder("tower", mast.x, mast.z, .4, base.height + 38.7, base.height + 44.4),
  ];
}

function baseSolids(base: Airbase): Solid[] {
  const place = onBase(base);
  if (base === MAIN_BASE) {
    const solids: Solid[] = [];
    for (let i = -3; i <= 3; i++) solids.push(...hangar(place, HANGAR.x, i * HANGAR.pitch, HANGAR.open.includes(i)));
    solids.push(...tower(place, base, TOWER.x, TOWER.z));
    return solids;
  }
  const { hangars, tower: control, terminal } = baseLayout(base);
  const solids = hangars.flatMap(h => hangar(place, h.u, h.v, false));
  if (control) solids.push(...tower(place, base, control.u, control.v));
  if (terminal) {
    solids.push(place("terminal", terminal.u, 0, 16.8, terminal.v, 50, terminal.length + 2));
    const { apron } = base;
    for (let v = apron.v0 + 120; v < apron.v1 - 40; v += 120) solids.push(place("jet bridge", apron.u1 - 8, 3, 7, v, 22, 4));
  }
  return solids;
}

function bridgeSolids(mark: Landmark, layout: (typeof BRIDGES)[number]["layout"]): Solid[] {
  const { across, deck, a, b } = layout;
  const end = (d: number, y: number) => ({ x: mark.x + across.x * d, y, z: mark.z + across.z * d });
  const top = deck + 2.15, bottom = deck - BRIDGE.thickness / 2;
  const solids = [beam("bridge deck", end(-a, (top + bottom) / 2), end(b, (top + bottom) / 2), BRIDGE.width, top - bottom)];
  const yaw = Math.atan2(across.x, across.z);
  for (const p of layout.piers) solids.push(upright("bridge pier", p.x, p.ground - 8, deck - 1, p.z, BRIDGE.pier.w, BRIDGE.pier.d, yaw));
  for (let i = 1; i < layout.rib.length; i++) solids.push(beam("bridge arch", layout.rib[i - 1]!, layout.rib[i]!, BRIDGE.rib.w, BRIDGE.rib.h));
  for (const [p, q] of layout.hangers) solids.push(beam("bridge arch", p, q, BRIDGE.hanger, BRIDGE.hanger));
  return solids;
}

function shipSolids(mark: Landmark): Solid[] {
  const h = (mark.heading ?? 0) * Math.PI / 180, theta = Math.PI - h;
  const part = (along: number, y0: number, y1: number, w: number, d: number) =>
    upright("ship", mark.x + Math.sin(h) * along, y0, y1, mark.z - Math.cos(h) * along, w, d, theta);
  return [
    part(0, -2.5, 7.1, 20, 130), part(70, -1.5, 6.5, 12, 12), part(-50, 7, 19, 18, 14), part(-58, 18, 26, 5, 5),
    part(4, 7, 13, 16, 77),
  ];
}

function platformSolids({ x, z }: Landmark): Solid[] {
  return [
    ...[[-18, -18], [18, -18], [-18, 18], [18, 18]].map(([dx, dz]) => cylinder("platform", x + dx!, z + dz!, 2.6, -12, 28)),
    upright("platform", x, 28, 32, z, 56, 56),
    upright("platform", x - 8, 32, 44, z - 6, 30, 26),
    upright("platform", x + 14, 32, 40, z + 14, 18, 18),
    upright("platform", x + 18, 42.5, 43.5, z - 18, 20, 20),
    upright("platform", x - 16, 41, 71, z + 14, 6, 6),
    beam("platform", { x: x + 26, y: 34, z: z + 26 }, { x: x + 70, y: 58, z: z + 70 }, 1.4, 1.4),
  ];
}

function landmarkSolids(mark: Landmark): Solid[] {
  switch (mark.kind) {
    case "town":
      return townBuildings(mark).map(b => upright("building", b.x, b.base - 3, b.base + b.tall + .8, b.z, b.w, b.d));
    case "lighthouse": {
      const y = footing(mark.x, mark.z, 6);
      return [cylinder("lighthouse", mark.x, mark.z, 4.2, y - 1, y + 34.3), upright("lighthouse", mark.x + 6, y, y + 5, mark.z, 7, 9)];
    }
    case "mast": {
      const y = footing(mark.x, mark.z, 4);
      return [upright("mast", mark.x, y, y + 160, mark.z, 2.4, 2.4), upright("mast", mark.x + 7, y, y + 4, mark.z + 4, 8, 6)];
    }
    case "windfarm": {
      const yaw = (mark.heading ?? 0) * Math.PI / 180;
      return turbines(mark).flatMap(p => [
        cylinder("wind turbine", p.x, p.z, 2.4, p.y, p.y + TURBINE.tower),
        upright("wind turbine", p.x, p.y + TURBINE.hub - 1.5, p.y + TURBINE.hub + 1.5, p.z, 3, 9, yaw),
      ]);
    }
    case "platform": return platformSolids(mark);
    case "ship": return shipSolids(mark);
    default: return [];
  }
}

function damSolids(): Solid[] {
  const { crest, road, parapet, spillway, intake, ends: [z0, z1] } = DAM_WORKS;
  const span = (z0: number, z1: number, x0: number, x1: number, y0: number, y1: number) =>
    upright("dam", DAM.x + (x0 + x1) / 2, y0, y1, (z0 + z1) / 2, x1 - x0, z1 - z0);
  const x = DAM.x + intake.x;
  const { pier, deck } = spillway;
  return [
    span(z0, z1, crest.x0, crest.x1, crest.bottom, road),
    span(z0, z1, crest.x0, crest.x0 + .5, road, road + parapet),
    span(z0, z1, crest.x1 - .5, crest.x1, road, road + parapet),
    ...spillway.piers.map(z => span(z - pier.w / 2, z + pier.w / 2, pier.x0, pier.x1, crest.bottom, deck.top)),
    span(spillway.z0, spillway.z1, deck.x0, deck.x1, deck.top - 2, deck.top),
    cylinder("dam", x, intake.z, intake.r * Math.cos(Math.PI / 8), DAM.level - 30, intake.top),
    upright("dam", x, intake.top, intake.top + intake.house + .5, intake.z, 10, 10),
    beam("dam", { x: DAM.x + crest.x1, y: road, z: intake.z }, { x: x - intake.r, y: road, z: intake.z }, 3, 1.6),
  ];
}

const CELL = 256;
const key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;

class Index {
  readonly solids: Solid[];
  private readonly cells = new Map<number, number[]>();
  private stamp = 0;
  private readonly seen: Uint32Array;

  constructor(solids: Solid[]) {
    this.solids = solids;
    this.seen = new Uint32Array(solids.length);
    solids.forEach((solid, n) => {
      const [x0, , z0, x1, , z1] = solid.bound;
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
        for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
          const list = this.cells.get(key(i, j));
          if (list) list.push(n);
          else this.cells.set(key(i, j), [n]);
        }
      }
    });
  }

  /** Every solid whose bound meets the box. Empty almost everywhere. */
  near(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]) {
    out.length = 0;
    this.stamp++;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const list = this.cells.get(key(i, j));
        if (!list) continue;
        for (const n of list) {
          if (this.seen[n] === this.stamp) continue;
          this.seen[n] = this.stamp;
          const b = this.solids[n]!.bound;
          if (b[0] <= x1 && b[3] >= x0 && b[1] <= y1 && b[4] >= y0 && b[2] <= z1 && b[5] >= z0) out.push(this.solids[n]!);
        }
      }
    }
    return out;
  }
}

let index: Index | undefined;

/** Everything solid that stands on the map, built once on first use. */
export function obstacles() {
  index ??= new Index([
    ...AIRBASES.flatMap(baseSolids),
    ...LANDMARKS.filter(mark => mark.kind !== "bridge").flatMap(landmarkSolids),
    ...BRIDGES.flatMap(({ mark, layout }) => bridgeSolids(mark, layout)),
    ...damSolids(),
  ]);
  return index;
}

/** Fraction along a to b where the segment first enters the solid, or Infinity. */
export function solidEntry(solid: Solid, a: Vector3, b: Vector3) {
  let t0 = 0, t1 = 1;
  const slab = (p: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-12) return p >= lo && p <= hi;
    let u = (lo - p) / d, v = (hi - p) / d;
    if (u > v) [u, v] = [v, u];
    if (u > t0) t0 = u;
    if (v < t1) t1 = v;
    return t0 <= t1;
  };
  if (solid.kind === "cylinder") {
    if (!slab(a.y, b.y - a.y, solid.y0, solid.y1)) return Infinity;
    const px = a.x - solid.x, pz = a.z - solid.z, dx = b.x - a.x, dz = b.z - a.z;
    const qa = dx * dx + dz * dz, qb = px * dx + pz * dz, qc = px * px + pz * pz - solid.r * solid.r;
    if (qa < 1e-12) return qc <= 0 ? t0 : Infinity;
    const disc = qb * qb - qa * qc;
    if (disc < 0) return Infinity;
    const root = Math.sqrt(disc);
    t0 = Math.max(t0, (-qb - root) / qa);
    t1 = Math.min(t1, (-qb + root) / qa);
    return t0 <= t1 ? t0 : Infinity;
  }
  const px = a.x - solid.c[0], py = a.y - solid.c[1], pz = a.z - solid.c[2];
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  for (let i = 0; i < 3; i++) {
    const [ux, uy, uz] = solid.axes[i]!, h = solid.half[i]!;
    if (!slab(px * ux + py * uy + pz * uz, dx * ux + dy * uy + dz * uz, -h, h)) return Infinity;
  }
  return t0;
}

const nearby: Solid[] = [];
const from = new Vector3(), to = new Vector3();

/** The first solid any part of the airframe runs into over one step, from the
 * pose it had to the pose it has. Points halfway to each extremity catch
 * a mast between the wingtip and the fuselage. */
export function structureStrike(jet: AircraftState, position: Vector3, orientation: Quaternion): Solid | undefined {
  const frame = airframe(jet.airframe);
  const reach = frame.geometry.lengthM / 2 + frame.geometry.wingSpanM / 2;
  const a = position, b = jet.position;
  const solids = obstacles().near(
    Math.min(a.x, b.x) - reach, Math.min(a.y, b.y) - reach, Math.min(a.z, b.z) - reach,
    Math.max(a.x, b.x) + reach, Math.max(a.y, b.y) + reach, Math.max(a.z, b.z) + reach, nearby,
  );
  if (!solids.length) return;
  return sweepAirframe(jet, a, orientation, b, jet.orientation, solids);
}

/** The endpoints can also be expressed in the moving frame of a structure. */
export function sweepAirframe(
  jet: AircraftState, a: Vector3, start: Quaternion, b: Vector3, end: Quaternion, solids: readonly Solid[],
) {
  const before = bodyAxes(start), after = bodyAxes(end);
  const probes = contactProbes(airframe(jet.airframe), jet.damage);
  let best = Infinity, hit: Solid | undefined;
  const test = (right: number, up: number, forward: number) => {
    from.copy(a).addScaledVector(before.right, right).addScaledVector(before.up, up).addScaledVector(before.nose, forward);
    to.copy(b).addScaledVector(after.right, right).addScaledVector(after.up, up).addScaledVector(after.nose, forward);
    for (const solid of solids) {
      const t = solidEntry(solid, from, to);
      if (t < best) {
        best = t;
        hit = solid;
      }
    }
  };
  test(0, 0, 0);
  for (const [right, up, forward] of probes) {
    test(right, up, forward);
    test(right / 2, up / 2, forward / 2);
  }
  return hit;
}
