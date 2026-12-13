import { roadNetwork, roadX } from "../roads";
import { SCENARIOS } from "../scenarios";
import { baseById, toWorld } from "../world";
import { Course, offsetLine, type Pose, type Track } from "./track";

export type CarKind = "car" | "van" | "truck" | "bus";

export const CAR_SIZE: Record<CarKind, { length: number; width: number; height: number }> = {
  car: { length: 4.5, width: 1.8, height: 1.5 },
  van: { length: 5.4, width: 2, height: 2.3 },
  truck: { length: 12, width: 2.5, height: 3.6 },
  bus: { length: 12, width: 2.5, height: 3.2 },
};

export interface Car {
  kind: CarKind;
  track: Track;
  offset: number;
  tint: number;
}

type Point = [x: number, z: number];

export const LANE = 2.6;
const KINDS: CarKind[] = ["car", "car", "van", "car", "truck", "car", "car", "bus", "car", "van", "car", "truck"];
const TINTS = [0xb8bcc0, 0x2a2d31, 0x8a1f1c, 0xe8e6e0, 0x1f3f6b, 0x5b6b4a, 0xc9a43a, 0x6d6f72, 0x9a3b1d, 0xdedbd2];

/** Where the mission column and the scenario units drive or stand. */
function reserved(): Point[][] {
  const column: Point[] = [];
  for (let z = -4300; z <= -700; z += 50) column.push([roadX(z), z]);
  const lines: Point[][] = [column];
  for (const scenario of SCENARIOS) {
    for (const group of scenario.ground ?? []) lines.push(group.units.map(u => [u.x, u.z]));
    for (const c of scenario.columns ?? []) {
      const n = Math.ceil(Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]) / 50);
      lines.push(Array.from({ length: n + 1 }, (_, i) => [c.from[0] + (c.to[0] - c.from[0]) * i / n, c.from[1] + (c.to[1] - c.from[1]) * i / n]));
    }
  }
  return lines;
}

const CLEAR = 350;

export function nearReserved(x: number, z: number, lines = reserved(), clear = CLEAR) {
  return lines.some(line => line.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < clear * clear));
}

/** Split a road into the stretches clear of every reserved place. */
function stretches(points: readonly Point[], lines: Point[][]) {
  const out: Point[][] = [];
  let run: Point[] = [];
  for (const p of points) {
    if (nearReserved(p[0], p[1], lines)) {
      if (run.length) out.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length) out.push(run);
  return out.filter(r => {
    let length = 0;
    for (let i = 1; i < r.length; i++) length += Math.hypot(r[i]![0] - r[i - 1]![0], r[i]![1] - r[i - 1]![1]);
    return length > 900;
  });
}

/** Out along one lane, a slow turn at the end of the stretch, back along the other. */
function circuit(points: readonly Point[], speed: number) {
  const dense: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const q = dense.at(-1);
    if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) continue;
    dense.push([p[0], p[1]]);
  }
  const out = offsetLine(dense, LANE);
  const back = offsetLine([...dense].reverse(), LANE);
  const loop = [...out, ...back];
  const course = new Course(loop[0]![0], loop[0]![1], 0, 3);
  loop.slice(1).forEach(([x, z], i) => {
    const turning = i === out.length - 2 || i === out.length - 1 || i === loop.length - 2;
    course.to(x, z, 0, turning ? 3 : speed, 4);
  });
  course.to(loop[0]![0], loop[0]![1], 0, 3, 4);
  return course.build(1, true, { terrain: 0 });
}

function highway(id: string, from: number, to: number) {
  const base = baseById(id);
  const points: Point[] = [];
  for (let v = from; v <= to; v += 100) {
    const p = toWorld(base, 0, v);
    points.push([p.x, p.z]);
  }
  return points;
}

function cars(): Car[] {
  const lines = reserved();
  const kell = baseById("kell");
  const roads: Point[][] = [
    ...roadNetwork().paths.flatMap(path => stretches(path.points as Point[], lines)),
    highway("kell", kell.halfLength + 130, kell.halfLength + kell.road! - 80),
  ];
  const list: Car[] = [];
  let n = 0;
  roads.forEach((road, r) => {
    const speed = 15 + (r * 7) % 8;
    const track = circuit(road, speed);
    const count = Math.max(1, Math.round(track.duration * speed / 1100));
    for (let i = 0; i < count; i++) {
      list.push({
        kind: KINDS[n % KINDS.length]!, tint: TINTS[(n * 7) % TINTS.length]!, track,
        offset: track.duration * (i + .37 * ((r * 3 + i) % 3) / 3) / count,
      });
      n++;
    }
  });
  return list;
}

let built: Car[] | undefined;
export function roadTraffic() {
  return built ??= cars();
}

export function carPose(car: Car, time: number, out: Pose) {
  return car.track.at(time + car.offset, out);
}
