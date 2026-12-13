import { Euler, Quaternion, Vector3 } from "three";
import { clamp } from "../math";
import { groundAt, paved } from "./airfield";
import { atmosphere } from "./atmosphere";
import { lakeLevel } from "./landforms";
import { obstacles, solidEntry, type Solid } from "./obstacles";
import { FLIGHT_RADIUS } from "./practice";
import type { GroundSlope } from "./terrain";
import { WORLD } from "./world";

const G = 9.81;

export type VehicleKind = "car" | "van" | "truck" | "fuel" | "tug";
export const VEHICLE_KINDS: readonly VehicleKind[] = ["car", "van", "truck", "fuel", "tug"];

export interface VehicleSpec {
  name: string;
  lengthM: number;
  widthM: number;
  heightM: number;
  wheelbaseM: number;
  trackM: number;
  /** Kerb to kerb, traced by the outer front wheel at full lock. */
  turningCircleM: number;
  massKg: number;
  /** At the wheels, after the driveline. */
  powerW: number;
  /** From rest, until power runs out. */
  launchMps2: number;
  topSpeedMps: number;
  reverseMps: number;
  brakeMps2: number;
  dragAreaM2: number;
  rolling: number;
  grip: number;
  /** The driver's eye from the middle of the wheelbase at ground level: left, up, forward. */
  eyeM: readonly [number, number, number];
}

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  car: {
    name: "Car", lengthM: 4.5, widthM: 1.8, heightM: 1.5, wheelbaseM: 2.88, trackM: 1.5, turningCircleM: 10.8,
    massKg: 1_350, powerW: 85_000, launchMps2: 4, topSpeedMps: 52, reverseMps: 7, brakeMps2: 9.5,
    dragAreaM2: .65, rolling: .011, grip: .9, eyeM: [.4, 1.2, -.3],
  },
  van: {
    name: "Van", lengthM: 5.4, widthM: 2, heightM: 2.3, wheelbaseM: 3.46, trackM: 1.7, turningCircleM: 12.7,
    massKg: 2_600, powerW: 105_000, launchMps2: 3, topSpeedMps: 43, reverseMps: 6, brakeMps2: 8,
    dragAreaM2: 1.7, rolling: .011, grip: .85, eyeM: [.45, 1.75, 1.3],
  },
  truck: {
    name: "Truck", lengthM: 12, widthM: 2.5, heightM: 3.6, wheelbaseM: 7.68, trackM: 2.2, turningCircleM: 23,
    massKg: 12_000, powerW: 180_000, launchMps2: 1.3, topSpeedMps: 25, reverseMps: 3, brakeMps2: 6,
    dragAreaM2: 6, rolling: .007, grip: .75, eyeM: [.6, 2.4, 5],
  },
  fuel: {
    name: "Fuel truck", lengthM: 7.4, widthM: 2.4, heightM: 3.2, wheelbaseM: 3.2, trackM: 2, turningCircleM: 15,
    massKg: 18_000, powerW: 150_000, launchMps2: .9, topSpeedMps: 16.7, reverseMps: 2.5, brakeMps2: 5,
    dragAreaM2: 6.5, rolling: .008, grip: .75, eyeM: [.5, 2.3, 2.7],
  },
  tug: {
    name: "Tug", lengthM: 4.6, widthM: 2.4, heightM: 2.3, wheelbaseM: 3.2, trackM: 2, turningCircleM: 8.5,
    massKg: 9_000, powerW: 60_000, launchMps2: 1.4, topSpeedMps: 8.3, reverseMps: 4, brakeMps2: 4.5,
    dragAreaM2: 3.5, rolling: .012, grip: .8, eyeM: [0, 2.1, -1.2],
  },
};

/** Off pavement the tyres hold less, roll harder and the ride limits speed. */
const SURFACES = {
  paved: { grip: 1, rolling: 1, speed: 1 },
  ground: { grip: .6, rolling: 5, speed: .6 },
} as const;

const STEER_SECONDS = .5;
const STEER_FULL_MPS = 4;
const STEER_FADE_MPS = 12;
const HOLD_MPS = .3;
const SLIP_RAD = .12;
const HANDBRAKE_SLIP_RAD = .5;

/** Rear axle radius that puts the outer front wheel on the kerb-to-kerb circle. */
export function minimumRadius(spec: VehicleSpec) {
  return Math.sqrt((spec.turningCircleM / 2) ** 2 - spec.wheelbaseM ** 2) - spec.trackM / 2;
}

export function steeringLock(spec: VehicleSpec) {
  return Math.atan(spec.wheelbaseM / minimumRadius(spec));
}

/** Position is the middle of the rear axle, where the path follows the heading. */
export interface GroundVehicle {
  kind: VehicleKind;
  x: number;
  y: number;
  z: number;
  /** Sim yaw: the nose points along (sin, cos) in x and z. */
  heading: number;
  pitch: number;
  /** Positive with the right side down. */
  roll: number;
  vx: number;
  vz: number;
  /** Front wheel angle, positive to the right. */
  steer: number;
  pedal: number;
  handbrake: boolean;
  sliding: boolean;
}

export interface DriveInput {
  /** Forward accelerates; back brakes, then reverses. */
  pedal: number;
  /** Positive steers right. */
  steer: number;
  handbrake: boolean;
}

export interface DriveWorld {
  height(x: number, z: number, slope?: GroundSlope): number;
  paved(x: number, z: number): boolean;
  /** Water, or anywhere else a wheel cannot go. */
  closed(x: number, z: number): boolean;
  /** Whether a point moving from a to b runs into something solid. */
  strikes(a: Vector3, b: Vector3): boolean;
}

const nearby: Solid[] = [];

export function water(x: number, z: number) {
  const h = groundAt(x, z);
  return h <= .05 || h < lakeLevel(x, z);
}

export const GROUND: DriveWorld = {
  height: groundAt,
  paved,
  closed: (x, z) => water(x, z) || Math.hypot(WORLD.x - x, WORLD.z - z) > FLIGHT_RADIUS,
  strikes(a, b) {
    const solids = obstacles().near(
      Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z), nearby,
    );
    for (const solid of solids) {
      const t = solidEntry(solid, a, b);
      if (t > 1e-9 && t <= 1) return true;
    }
    return false;
  },
};

export function createVehicle(kind: VehicleKind, x: number, z: number, heading: number, world = GROUND): GroundVehicle {
  const half = VEHICLES[kind].wheelbaseM / 2;
  const vehicle: GroundVehicle = {
    kind, x: x - Math.sin(heading) * half, y: 0, z: z - Math.cos(heading) * half, heading, pitch: 0, roll: 0,
    vx: 0, vz: 0, steer: 0, pedal: 0, handbrake: false, sliding: false,
  };
  settle(vehicle, world);
  return vehicle;
}

/** The middle of the wheelbase, where the model stands. */
export function vehicleCentre(v: GroundVehicle) {
  const half = VEHICLES[v.kind].wheelbaseM / 2;
  return { x: v.x + Math.sin(v.heading) * half, y: v.y, z: v.z + Math.cos(v.heading) * half };
}

/** Signed speed along the heading. */
export function vehicleSpeed(v: GroundVehicle) {
  return v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
}

const euler = new Euler();
export function vehicleOrientation(v: GroundVehicle, out = new Quaternion()) {
  return out.setFromEuler(euler.set(-v.pitch, v.heading, v.roll, "YXZ"));
}

function corners(kind: VehicleKind, x: number, z: number, heading: number) {
  const spec = VEHICLES[kind];
  const s = Math.sin(heading), c = Math.cos(heading);
  const along = [spec.wheelbaseM / 2 - spec.lengthM / 2, spec.wheelbaseM / 2 + spec.lengthM / 2];
  const across = [-spec.widthM / 2, spec.widthM / 2];
  return along.flatMap(f => across.map(r => [x + s * f - c * r, z + c * f + s * r] as const));
}

/** Whether a vehicle of this kind fits with its rear axle here. */
export function fits(kind: VehicleKind, x: number, z: number, heading: number, world = GROUND) {
  const y = world.height(x, z) + 1;
  return corners(kind, x, z, heading).every(([px, pz]) => !world.closed(px, pz) &&
    !world.strikes(from.set(x, y, z), to.set(px, world.height(px, pz) + 1, pz)));
}

const slope: GroundSlope = { dx: 0, dz: 0 };
const from = new Vector3(), to = new Vector3();

function settle(v: GroundVehicle, world: DriveWorld) {
  const spec = VEHICLES[v.kind];
  const s = Math.sin(v.heading), c = Math.cos(v.heading);
  const half = spec.trackM / 2, L = spec.wheelbaseM;
  const rearLeft = world.height(v.x + c * half, v.z - s * half);
  const rearRight = world.height(v.x - c * half, v.z + s * half);
  const frontLeft = world.height(v.x + s * L + c * half, v.z + c * L - s * half);
  const frontRight = world.height(v.x + s * L - c * half, v.z + c * L + s * half);
  v.y = (rearLeft + rearRight + frontLeft + frontRight) / 4;
  v.pitch = Math.atan2((frontLeft + frontRight - rearLeft - rearRight) / 2, L);
  v.roll = Math.atan((frontLeft + rearLeft - frontRight - rearRight) / 2 / spec.trackM * Math.cos(v.pitch));
}

export function stepVehicle(v: GroundVehicle, input: DriveInput, dt: number, world = GROUND) {
  const spec = VEHICLES[v.kind];
  const L = spec.wheelbaseM;
  let s = Math.sin(v.heading), c = Math.cos(v.heading);
  const cx = v.x + s * L / 2, cz = v.z + c * L / 2;
  world.height(cx, cz, slope);
  const surface = world.paved(cx, cz) ? SURFACES.paved : SURFACES.ground;
  const level = 1 / Math.sqrt(1 + slope.dx ** 2 + slope.dz ** 2);
  const budget = spec.grip * surface.grip * G * level;
  const u = v.vx * s + v.vz * c;

  const lock = steeringLock(spec);
  const reach = clamp(input.steer, -1, 1) * lock / (1 + (Math.max(0, Math.abs(u) - STEER_FULL_MPS) / STEER_FADE_MPS) ** 2);
  const rate = lock / STEER_SECONDS * dt;
  v.steer += clamp(reach - v.steer, -rate, rate);

  const pedal = clamp(input.pedal, -1, 1);
  v.pedal = pedal;
  v.handbrake = input.handbrake;
  let drive = 0, brake = 0;
  if (pedal > 0) {
    if (u < -.5) brake = pedal;
    else drive = pedal;
  } else if (pedal < 0) {
    if (u > .5) brake = -pedal;
    else drive = pedal;
  } else if (Math.abs(u) < HOLD_MPS) brake = 1;

  let push = 0;
  if (drive) {
    const ahead = drive > 0 ? u : -u;
    const top = (drive > 0 ? spec.topSpeedMps : spec.reverseMps) * surface.speed;
    const governor = clamp((top - ahead) / (.005 * top + .1), 0, 1);
    const available = Math.min(spec.launchMps2, spec.powerW / (spec.massKg * Math.max(Math.abs(u), 1)));
    push = Math.sign(drive) * Math.min(Math.abs(drive) * available * governor, budget);
  }
  const stopping = Math.min(brake * spec.brakeMps2 + (input.handbrake ? budget * .5 : 0), budget);
  const used = Math.max(Math.abs(push), stopping);
  const lateral = Math.sqrt(Math.max(0, budget ** 2 - used ** 2)) * (input.handbrake ? .6 : 1);

  const curvature = Math.tan(v.steer) / L;
  const w = v.vx * -c + v.vz * s;
  const pace = Math.max(Math.abs(u), .5);
  const held = lateral / pace;
  let yaw = clamp(u * curvature, -held * 1.1, held * 1.1);
  const slip = Math.atan2(w, Math.abs(u));
  if (Math.abs(slip) > (input.handbrake ? HANDBRAKE_SLIP_RAD : SLIP_RAD) && yaw * w < 0) yaw = clamp(yaw, -held, held);
  const heading = v.heading;
  v.heading -= yaw * dt;
  s = Math.sin(v.heading);
  c = Math.cos(v.heading);

  const along = v.vx * s + v.vz * c;
  const side = v.vx * -c + v.vz * s;
  const downhill = -G * (slope.dx * s + slope.dz * c) * level;
  const across = -G * (slope.dx * -c + slope.dz * s) * level;
  const grip = clamp(-side / dt - across, -lateral, lateral);
  const nextSide = side + (grip + across) * dt;
  v.sliding = Math.abs(grip) >= lateral && Math.abs(side) > .3;

  const density = atmosphere(v.y).densityKgM3;
  const drag = .5 * density * spec.dragAreaM2 * along * Math.abs(along) / spec.massKg;
  const resisting = stopping + spec.rolling * surface.rolling * G * level;
  const free = along + (push + downhill - drag) * dt;
  const nextAlong = Math.abs(free) <= resisting * dt ? 0 : free - Math.sign(free) * resisting * dt;

  const vx = nextAlong * s + nextSide * -c;
  const vz = nextAlong * c + nextSide * s;
  const x = v.x + vx * dt, z = v.z + vz * dt;
  if ((vx || vz || v.heading !== heading) && !fits(v.kind, x, z, v.heading, world)) {
    v.heading = heading;
    v.vx = v.vz = 0;
    v.sliding = false;
    return;
  }
  v.vx = vx;
  v.vz = vz;
  v.x = x;
  v.z = z;
  settle(v, world);
}
