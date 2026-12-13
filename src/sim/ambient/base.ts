import { TOWER } from "../airfield";
import { DAM } from "../landforms";
import { baseLayout, footing, townBuildings } from "../landmarks";
import { AIRBASES, LANDMARKS, MAIN_BASE, baseById, toWorld, type Airbase } from "../world";
import { Course, type Pose, type Track } from "./track";

export type ServiceKind = "fuel" | "tug" | "van";

export interface ServiceVehicle {
  kind: ServiceKind;
  base: Airbase;
  track: Track;
  offset: number;
}

/** A rectangle of two lanes on an apron, `u` across and `v` along the runway, with a pause at each end. */
function apronLap(base: Airbase, u: number, width: number, v0: number, v1: number, speed: number, pause: number) {
  const at = (uu: number, vv: number) => toWorld(base, uu, vv);
  const a = at(u, v0), b = at(u, v1), c = at(u + width, v1), d = at(u + width, v0);
  const y = base.height;
  const course = new Course(a.x, a.z, y, speed);
  course.to(b.x, b.z, y, 0, 0, true).wait(pause);
  course.to(c.x, c.z, y, 3, width / 2, true);
  course.to(d.x, d.z, y, 0, 0, true).wait(pause);
  course.to(a.x, a.z, y, 3, width / 2, true);
  return course.build(.5, true);
}

function vehicles(): ServiceVehicle[] {
  const corran = MAIN_BASE, ellis = baseById("ellis"), gull = baseById("gull"), skerry = baseById("skerry"), ossa = baseById("ossa");
  return [
    { kind: "fuel", base: corran, track: apronLap(corran, 128, 12, -470, 470, 7, 50), offset: 0 },
    { kind: "tug", base: corran, track: apronLap(corran, 182, 12, -480, -330, 4, 70), offset: 30 },
    { kind: "tug", base: ellis, track: apronLap(ellis, 205, 12, -300, 200, 5, 60), offset: 0 },
    { kind: "fuel", base: ellis, track: apronLap(ellis, 229, 12, -280, 180, 6, 90), offset: 80 },
    { kind: "van", base: gull, track: apronLap(gull, 236, 12, -170, 170, 6, 80), offset: 20 },
    { kind: "van", base: skerry, track: apronLap(skerry, 142, 12, -170, 90, 5, 90), offset: 50 },
    { kind: "fuel", base: ossa, track: apronLap(ossa, 170, 12, -170, 170, 6, 80), offset: 10 },
  ];
}

let service: ServiceVehicle[] | undefined;
export function serviceVehicles() {
  return service ??= vehicles();
}

export function servicePose(vehicle: ServiceVehicle, time: number, delay: number, out: Pose) {
  return vehicle.track.at(time - delay + vehicle.offset, out);
}

export type ParkedKind = "turboprop" | "light";

export interface Parked {
  kind: ParkedKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

function parked(): Parked[] {
  const at = (id: string, kind: ParkedKind, u: number, v: number, turn: number): Parked => {
    const base = baseById(id);
    const p = toWorld(base, u, v);
    return { kind, x: p.x, y: base.height, z: p.z, yaw: base.yaw + turn };
  };
  const nose = (base: string) => Math.atan2(Math.cos(baseById(base).yaw), -Math.sin(baseById(base).yaw)) - baseById(base).yaw;
  return [
    at("ellis", "turboprop", 364, -240, nose("ellis")),
    at("ellis", "light", 368, 322, nose("ellis") + Math.PI),
    at("ellis", "light", 368, 342, nose("ellis") + Math.PI),
    at("skerry", "light", 58, -150, Math.PI / 2),
    at("skerry", "light", 58, -172, Math.PI / 2),
    at("gull", "light", 150, -165, Math.PI / 2),
    at("varda", "light", 52, 612, Math.PI / 2),
    at("tarn", "light", 40, 530, Math.PI / 2),
  ];
}

let parkedList: Parked[] | undefined;
export function parkedAircraft() {
  return parkedList ??= parked();
}

/** The wind the windsocks and smoke follow: a light breeze toward +x and +z, as the clouds drift. */
export const BREEZE = { x: 11 / Math.hypot(11, 5), z: 5 / Math.hypot(11, 5), speed: 6 } as const;

/** Beside the landing threshold, on the side away from the apron. */
export function windsocks() {
  return AIRBASES.map(base => {
    const p = toWorld(base, -(base.halfWidth + 55), -base.halfLength + 260);
    return { x: p.x, y: base.height, z: p.z };
  });
}

/** Rotating beacons on the control towers. */
export function beacons() {
  return AIRBASES.flatMap(base => {
    if (base === MAIN_BASE) {
      const p = toWorld(base, TOWER.x, TOWER.z);
      return [{ x: p.x, y: base.height + 38.7, z: p.z }];
    }
    const tower = baseLayout(base).tower;
    if (!tower) return [];
    const p = toWorld(base, tower.u, tower.v);
    return [{ x: p.x, y: base.height + 38.7, z: p.z }];
  });
}

export function lighthouseLamps() {
  return LANDMARKS.filter(mark => mark.kind === "lighthouse").map(mark => ({ x: mark.x, y: footing(mark.x, mark.z, 6) + 31.5, z: mark.z }));
}

/** Chimneys on the three tallest blocks of Ellis. */
export function chimneys() {
  const town = LANDMARKS.find(mark => mark.kind === "town")!;
  return townBuildings(town).sort((a, b) => b.tall - a.tall).slice(0, 3).map(b => ({
    x: b.x + b.w * .25, y: b.base + b.tall + .8, z: b.z - b.d * .25,
  }));
}

export interface Flock {
  x: number;
  z: number;
  y: number;
  radius: number;
  count: number;
}

/** Gulls over cliffs, stacks, lakes and harbours. */
export const FLOCKS: readonly Flock[] = [
  { x: 26300, z: -18300, y: 70, radius: 260, count: 18 },
  { x: -8500, z: -16300, y: 55, radius: 220, count: 14 },
  { x: 28500, z: -11700, y: 140, radius: 320, count: 22 },
  { x: 17300, z: -10600, y: DAM.surface + 35, radius: 360, count: 16 },
  { x: 23300, z: 18600, y: 35, radius: 240, count: 16 },
  { x: -17200, z: -32300, y: 70, radius: 300, count: 14 },
  { x: -6900, z: -2900, y: 40, radius: 260, count: 12 },
];

/** Where one bird of a flock is: the flock drifts on a slow loop, each bird wheels about it. */
export function birdAt(flock: Flock, index: number, time: number, out: Pose) {
  const seed = index * 2.399 + flock.x * 1e-3;
  const drift = time * .021 + flock.z * 1e-3;
  const cx = flock.x + Math.sin(drift) * flock.radius * .7;
  const cz = flock.z + Math.sin(drift * 1.7 + 1.1) * flock.radius * .5;
  const r = 30 + (index * 37 % 70);
  const rate = (.16 + (index % 5) * .018) * (index % 3 === 0 ? -1 : 1);
  const a = time * rate + seed;
  out.x = cx + Math.sin(a) * r;
  out.z = cz + Math.cos(a) * r * .8;
  out.y = flock.y + Math.sin(time * .3 + seed) * 12 + (index % 4) * 4;
  out.yaw = a + (rate > 0 ? Math.PI / 2 : -Math.PI / 2);
  out.roll = rate > 0 ? .35 : -.35;
  out.pitch = Math.cos(time * .3 + seed) * .15;
  out.speed = Math.abs(rate) * r;
  return out;
}
