import { Path } from "../landforms";
import { Course, offsetLine, type Pose, type Track } from "./track";

export type ShipKind = "container" | "tanker" | "ferry" | "coaster" | "fishing" | "sail";

/** A solid block of the hull: centre along the keel, bottom and top, width and length. */
export type Block = readonly [along: number, y0: number, y1: number, width: number, length: number];

export interface Hull {
  length: number;
  beam: number;
  draught: number;
  speed: number;
  blocks: readonly Block[];
}

export const HULLS: Record<ShipKind, Hull> = {
  container: {
    length: 186, beam: 30, draught: 10, speed: 9,
    blocks: [[0, -10, 11, 30, 176], [90, -6, 13, 18, 10], [-74, 11, 36, 28, 14], [-80, 36, 44, 7, 6], [10, 11, 25, 28, 124]],
  },
  tanker: {
    length: 214, beam: 34, draught: 12, speed: 7.5,
    blocks: [[0, -12, 9, 34, 206], [103, -8, 11, 20, 10], [-88, 9, 31, 30, 18], [-97, 31, 40, 8, 6]],
  },
  ferry: {
    length: 96, beam: 18, draught: 4.5, speed: 8,
    blocks: [[0, -4.5, 6, 18, 96], [0, 6, 14, 16, 56], [0, 14, 19, 8, 14]],
  },
  coaster: {
    length: 78, beam: 13, draught: 4.5, speed: 5,
    blocks: [[0, -4.5, 5, 13, 74], [36, -3, 6.5, 7, 6], [-30, 5, 13, 11, 10], [6, 5, 7.5, 11, 44]],
  },
  fishing: {
    length: 18, beam: 5.5, draught: 2, speed: 3.5,
    blocks: [[0, -2, 2.2, 5.5, 17], [3, 2.2, 5, 3.4, 4], [-3, 2.2, 9, .4, .4]],
  },
  sail: {
    length: 12, beam: 3.8, draught: 1.8, speed: 3,
    blocks: [[0, -1.8, 1.2, 3.8, 11.5], [.5, 1.2, 15, .3, .3]],
  },
};

type Point = readonly [x: number, z: number];

export interface Ship {
  name: string;
  kind: ShipKind;
  track: Track;
  /** Seconds added to sim time before the track is read. */
  offset: number;
  /** Where the ship lies alongside, in shallow water by design. */
  berths?: readonly Point[];
}

function closed(points: readonly Point[], speed: number, radius: number, stops: Record<number, number> = {}) {
  const [x0, z0] = points[0]!;
  const course = new Course(x0, z0, 0, stops[0] ? 0 : speed);
  if (stops[0]) course.wait(stops[0]);
  points.slice(1).forEach(([x, z], i) => {
    const stop = stops[i + 1];
    course.to(x, z, 0, stop ? 0 : speed, stop ? 0 : radius);
    if (stop) course.wait(stop);
  });
  course.to(x0, z0, 0, stops[0] ? 0 : speed, stops[0] ? 0 : radius);
  return course.build(2, true);
}

const side = (points: readonly Point[], i: number, by: number): Point => {
  const p = points[i]!, a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  return [p[0] - dz / l * by, p[1] + dx / l * by];
};

/** In along a lane and out on its other side. A ship can lie at anchor at the
 * inner end, facing out, before it sails again. */
function lane(points: readonly Point[], spacing: number, speed: number, radius: number, anchor = 0) {
  const n = points.length;
  const inbound = points.map((_, i) => side(points, i, spacing / 2));
  const outbound = [...points].reverse().map((_, i, rev) => side(rev, i, spacing / 2));
  const [x0, z0] = inbound[0]!;
  const course = new Course(x0, z0, 0, speed);
  inbound.slice(1, n - 1).forEach(([x, z]) => course.to(x, z, 0, speed, radius));
  const end = inbound[n - 1]!, turn = outbound[0]!;
  course.to(end[0], end[1], 0, anchor ? 3 : speed, radius);
  course.to(turn[0], turn[1], 0, anchor ? 3 : speed, radius);
  if (anchor) {
    const next = outbound[1]!;
    const l = Math.hypot(next[0] - turn[0], next[1] - turn[1]);
    course.to(turn[0] + (next[0] - turn[0]) * 700 / l, turn[1] + (next[1] - turn[1]) * 700 / l, 0, 0).wait(anchor);
  }
  outbound.slice(1).forEach(([x, z]) => course.to(x, z, 0, speed, radius));
  course.to(x0, z0, 0, speed, radius);
  return course.build(2, true);
}

/** A double-ended ferry runs to and fro without turning round. */
function shuttle(a: Point, b: Point, speed: number, dwell: number) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  const at = (d: number): [number, number] => [a[0] + dx * d / l, a[1] + dz * d / l];
  const course = new Course(a[0], a[1], 0, 0).wait(dwell).mark("a");
  course.to(...at(300), 0, speed).to(...at(l - 360), 0, speed).to(b[0], b[1], 0, 0).wait(dwell).mark("b");
  course.to(...at(l - 300), 0, speed).to(...at(360), 0, speed).to(a[0], a[1], 0, 0);
  return course.build(1, true, { ends: 2 });
}

/** Up a fjord on one side and back down the other. */
function fjordRun(control: Point[], from: number, to: number, speed: number) {
  const path = new Path(control, 0, 150);
  const centre: Point[] = [];
  for (let i = 0; i < path.x.length; i++) {
    const s = path.start[i]!;
    if (s >= from && s <= path.length - to) centre.push([path.x[i]!, path.z[i]!]);
  }
  const up = offsetLine(centre, 80);
  const down = offsetLine([...centre].reverse(), 80);
  return closed([...up, ...down], speed, 60);
}

const EAST_LANE: Point[] = [
  [95000, -13000], [60000, -13500], [40000, -12500], [34000, -12500], [31000, -17500], [26500, -21500], [24000, -26500], [21000, -30500], [19000, -32800],
];
const WEST_LANE: Point[] = [
  [-95000, 2500], [-60000, 2500], [-38000, 1000], [-35000, -6000], [-35500, -14000], [-34500, -18800],
];
const HOLLIN: Point[] = [[-21800, -33400], [-19200, -33100], [-17000, -31900], [-14600, -32500], [-12300, -31600], [-10300, -31000]];
const SKARN: Point[] = [[12400, -34200], [9800, -33600], [7600, -34400], [5200, -33300], [2900, -33800], [900, -32700]];
export const FERRY_BERTHS: readonly Point[] = [[-6538, -12937], [-2882, -6903]];

const ring = (x: number, z: number, rx: number, rz: number, turn = 0, n = 7): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + i / n * Math.PI * 2;
    const wobble = 1 + .18 * Math.sin(i * 2.7);
    return [x + Math.sin(a) * rx * wobble, z + Math.cos(a) * rz * wobble] as Point;
  });

function ships(): Ship[] {
  const east = lane(EAST_LANE, 1400, HULLS.container.speed, 2500, 1500);
  const tanker = lane(EAST_LANE.map(([x, z]) => [x + 600, z + 600] as Point), 1200, HULLS.tanker.speed, 2500, 2400);
  const west = lane(WEST_LANE, 1500, HULLS.container.speed, 2500, 1800);
  const ferry = shuttle(FERRY_BERTHS[0]!, FERRY_BERTHS[1]!, HULLS.ferry.speed, 150);
  const loch = closed([
    [22850, 18300], [23300, 19600], [25000, 19700], [27500, 21500], [29000, 24300], [30500, 24800], [31400, 22500],
    [30800, 18900], [28500, 17200], [28000, 14500], [26600, 14600], [26000, 16500], [24000, 16900], [23200, 17300],
  ], HULLS.coaster.speed, 400, { 0: 600 });
  const hollin = fjordRun(HOLLIN, 900, 2700, HULLS.fishing.speed);
  const skarn = fjordRun(SKARN, 900, 2700, HULLS.fishing.speed);
  const fishing = (x: number, z: number, rx: number, rz: number, turn: number) =>
    closed(ring(x, z, rx, rz, turn), HULLS.fishing.speed, 120);
  const sail = (points: Point[]) => closed(points, HULLS.sail.speed, 40);
  const tack = (x: number, z: number, length: number, width: number, yaw: number): Point[] => {
    const along = [Math.sin(yaw), Math.cos(yaw)] as const, across = [Math.cos(yaw), -Math.sin(yaw)] as const;
    const p = (s: number, t: number): Point => [x + along[0] * s + across[0] * t, z + along[1] * s + across[1] * t];
    return [p(-length, 0), p(-length * .5, width), p(0, -width), p(length * .5, width), p(length, 0), p(0, width * 1.6)];
  };
  return [
    { name: "east-1", kind: "container", track: east, offset: 2800 },
    { name: "east-2", kind: "container", track: east, offset: 2800 + east.duration / 2 },
    { name: "tanker", kind: "tanker", track: tanker, offset: tanker.duration * .3 },
    { name: "west", kind: "container", track: west, offset: 5200 },
    { name: "ferry", kind: "ferry", track: ferry, offset: 40, berths: FERRY_BERTHS },
    { name: "loch", kind: "coaster", track: loch, offset: 300, berths: [[22850, 18300]] },
    { name: "hollin-1", kind: "fishing", track: hollin, offset: 0 },
    { name: "hollin-2", kind: "fishing", track: hollin, offset: hollin.duration * .45 },
    { name: "skarn", kind: "fishing", track: skarn, offset: skarn.duration * .2 },
    { name: "skerry", kind: "fishing", track: fishing(-10600, -15200, 650, 900, .4), offset: 0 },
    { name: "bay", kind: "fishing", track: fishing(-2600, -18800, 900, 700, 1.1), offset: 200 },
    { name: "teeth", kind: "fishing", track: fishing(30600, -10600, 700, 900, 2), offset: 500 },
    { name: "gull", kind: "fishing", track: fishing(28300, -20800, 800, 700, .2), offset: 900 },
    { name: "calder", kind: "fishing", track: fishing(-32500, -6500, 700, 1000, 1.5), offset: 300 },
    { name: "loch-fishing", kind: "fishing", track: fishing(29700, 21800, 500, 700, .7), offset: 100 },
    { name: "sail-1", kind: "sail", track: sail(tack(28800, 20000, 1100, 260, .5)), offset: 0 },
    { name: "sail-2", kind: "sail", track: sail(tack(27600, 16200, 700, 200, 2.2)), offset: 400 },
    { name: "sail-3", kind: "sail", track: sail(tack(30300, 24200, 900, 220, -.4)), offset: 900 },
  ];
}

let built: Ship[] | undefined;
export function fleet() {
  return built ??= ships();
}

export function shipPose(ship: Ship, time: number, out: Pose) {
  return ship.track.at(time + ship.offset, out);
}
