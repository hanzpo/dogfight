import { Euler, Quaternion, Vector3 } from "three";
import { sweepAirframe, upright, type Solid } from "../obstacles";
import { SORTIE_HZ } from "../runway";
import { toLocal, type Airbase } from "../world";
import type { AircraftState, MatchState } from "../types";
import { parkedAircraft, servicePose, serviceVehicles, type ParkedKind } from "./base";
import { civilPose, civilTraffic, scheduled, type AmbientState, type CivilKind } from "./civil";
import { fleet, HULLS, shipPose, type ShipKind } from "./sea";
import { pose, type Pose } from "./track";

export type { AmbientState } from "./civil";

const DT = 1 / SORTIE_HZ;

export function createAmbient(): AmbientState {
  const civil = civilTraffic().length, service = serviceVehicles().length;
  return {
    delay: new Array<number>(civil).fill(0), around: new Array<number>(civil).fill(-1),
    branch: new Array<number>(civil).fill(0), low: new Array<number>(civil).fill(-1),
    service: new Array<number>(service).fill(0),
  };
}

type Box = readonly [x: number, y0: number, y1: number, z: number, w: number, d: number];

/** Solid blocks of each airframe about its wheels, nose along +z. */
export const AIRFRAME_BLOCKS: Record<CivilKind | ParkedKind, readonly Box[]> = {
  airliner: [[0, 1.2, 5.4, 1, 3.9, 37.5], [0, 2, 3, -1, 34, 5.5], [0, 5, 11.5, -16.5, .6, 5], [0, 5.6, 6.2, -16, 12, 3]],
  turboprop: [[0, .9, 3.9, 0, 2.8, 27], [0, 4, 4.6, 1, 27, 2.4], [0, 4, 9.5, -12, .5, 4], [0, 8.6, 9.2, -12.6, 8, 2]],
  light: [[0, .4, 2, 0, 1.2, 8], [0, 2.4, 2.7, .5, 11, 1.5], [0, 1.5, 3.2, -3.6, .2, 1.2], [0, 1.6, 1.8, -3.6, 3.4, .9]],
  helicopter: [[0, .3, 3.4, 0, 2.2, 6], [0, 1.6, 2.4, -6, .6, 7], [0, 3.7, 4.1, 0, 11.5, 11.5]],
};

const solids = (boxes: readonly Box[], name: string) => boxes.map(([x, y0, y1, z, w, d]) => upright(name, x, y0, y1, z, w, d));
const HULL_SOLIDS = Object.fromEntries(Object.entries(HULLS).map(([kind, hull]) => [
  kind, hull.blocks.map(([along, y0, y1, w, l]) => upright("ship", 0, y0, y1, along, w, l)),
])) as Record<ShipKind, Solid[]>;
const AIR_SOLIDS = Object.fromEntries(Object.entries(AIRFRAME_BLOCKS).map(([kind, boxes]) => [kind, solids(boxes, "aircraft")])) as
  Record<CivilKind | ParkedKind, Solid[]>;

const euler = new Euler();
export function orientation(p: Pose, out: Quaternion) {
  return out.setFromEuler(euler.set(-p.pitch, p.yaw, -p.roll, "YXZ"));
}

const before = pose(), after = pose();
const qa = new Quaternion(), qb = new Quaternion(), qja = new Quaternion(), qjb = new Quaternion();
const la = new Vector3(), lb = new Vector3();

/** The first solid hit, sweeping the airframe through the frame of a moving body. */
function sweep(jet: AircraftState, start: Vector3, startOrientation: Quaternion, p0: Pose, p1: Pose, list: readonly Solid[]) {
  orientation(p0, qa).invert();
  orientation(p1, qb).invert();
  la.set(start.x - p0.x, start.y - p0.y, start.z - p0.z).applyQuaternion(qa);
  lb.set(jet.position.x - p1.x, jet.position.y - p1.y, jet.position.z - p1.z).applyQuaternion(qb);
  qja.multiplyQuaternions(qa, startOrientation);
  qjb.multiplyQuaternions(qb, jet.orientation);
  return sweepAirframe(jet, la, qja, lb, qjb, list);
}

const near = (jet: AircraftState, p: Pose, reach: number) =>
  Math.abs(jet.position.x - p.x) < reach && Math.abs(jet.position.z - p.z) < reach && Math.abs(jet.position.y - p.y) < reach;

/** What the airframe ran into this step, if it was traffic. */
export function ambientStrike(state: MatchState, ambient: AmbientState, start: Vector3, startOrientation: Quaternion): string | undefined {
  const jet = state.aircraft[0]!;
  const t = state.time;
  for (const ship of fleet()) {
    const hull = HULLS[ship.kind];
    if (!near(jet, shipPose(ship, t, after), hull.length / 2 + 60)) continue;
    shipPose(ship, t - DT, before);
    if (sweep(jet, start, startOrientation, before, after, HULL_SOLIDS[ship.kind])) return ship.kind === "sail" || ship.kind === "fishing"
      ? "Flew into a boat." : "Flew into a ship.";
  }
  const civil = civilTraffic();
  for (let i = 0; i < civil.length; i++) {
    const c = civil[i]!;
    if (!near(jet, civilPose(c, i, t, ambient, after), 60)) continue;
    civilPose(c, i, t - DT, ambient, before);
    if (sweep(jet, start, startOrientation, before, after, AIR_SOLIDS[c.kind])) return c.kind === "helicopter"
      ? "Collided with a helicopter." : c.kind === "airliner" ? "Collided with an airliner." : "Collided with a light aircraft.";
  }
  for (const p of parkedAircraft()) {
    before.x = p.x; before.y = p.y; before.z = p.z; before.yaw = p.yaw; before.pitch = before.roll = 0;
    if (!near(jet, before, 40)) continue;
    if (sweep(jet, start, startOrientation, before, before, AIR_SOLIDS[p.kind])) return "Ran into a parked aircraft.";
  }
  return undefined;
}

function busy(base: Airbase, x: number, y: number, z: number, final: number) {
  const { u, v } = toLocal(base, x, z);
  const h = y - base.height;
  if (Math.abs(u) < base.halfWidth + 25 && Math.abs(v) < base.halfLength + 150 && h < 45) return true;
  return final > 0 && Math.abs(u) < 300 && v < -base.halfLength && v > -base.halfLength - final && h < 400;
}

const other = pose(), here = pose();

function blocked(state: MatchState, ambient: AmbientState, i: number, final: number, traffic: number) {
  const jet = state.aircraft[0]!;
  const civil = civilTraffic();
  const base = civil[i]!.base;
  if (jet.alive && busy(base, jet.position.x, jet.position.y, jet.position.z, final)) return true;
  for (let j = 0; j < civil.length; j++) {
    if (j === i || civil[j]!.base !== base || civil[j]!.kind === "helicopter") continue;
    civilPose(civil[j]!, j, state.time, ambient, other);
    if (busy(base, other.x, other.y, other.z, traffic)) return true;
  }
  return false;
}

/** Something stands in front of a moving ground vehicle. */
function inTheWay(jet: AircraftState, p: Pose, ahead: number, around: number) {
  if (jet.heightAboveGroundM > 12 || !jet.alive) return false;
  const dx = jet.position.x - p.x, dz = jet.position.z - p.z;
  const d = Math.hypot(dx, dz);
  if (d < around) return true;
  if (d > ahead) return false;
  const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
  return along > 0 && Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) < around;
}

const within = (tau: number, mark: number) => tau >= mark && tau < mark + 1.5 * DT;

/** Advance the traffic that waits for the pilot. Everything else is a function of time alone. */
export function stepAmbient(state: MatchState, ambient: AmbientState) {
  const t = state.time;
  const jet = state.aircraft[0]!;
  const civil = civilTraffic();
  for (let i = 0; i < civil.length; i++) {
    const c = civil[i]!;
    if (ambient.around[i]! >= 0) {
      const track = c.arounds![ambient.branch[i]!]!;
      if (t - ambient.around[i]! < track.duration) continue;
      ambient.delay[i] = t + c.offset - c.join!;
      ambient.around[i] = -1;
      continue;
    }
    const s = scheduled(c, i, t, ambient);
    const lap = Math.floor(s / c.track.duration);
    const tau = s - lap * c.track.duration;
    if (c.hold !== undefined && within(tau, c.hold) && blocked(state, ambient, i, 5000, 7000)) {
      ambient.delay[i]! += tau - c.hold;
      continue;
    }
    const k = c.decide?.findIndex(mark => within(tau, mark)) ?? -1;
    if (k >= 0 && blocked(state, ambient, i, 0, 0)) {
      ambient.around[i] = t - (tau - c.decide![k]!);
      ambient.branch[i] = k;
      continue;
    }
    if (c.pass && within(tau, c.pass.from) && blocked(state, ambient, i, 2500, 0)) ambient.low[i] = lap;
    civilPose(c, i, t, ambient, here);
    if (here.y - c.base.height < 1 && here.speed > .5 && inTheWay(jet, here, 90, 30)) ambient.delay[i]! += DT;
  }
  serviceVehicles().forEach((vehicle, i) => {
    servicePose(vehicle, t, ambient.service[i]!, here);
    if (here.speed > .1 && inTheWay(jet, here, 40, 14)) ambient.service[i]! += DT;
  });
}
