import { Vector3 } from "three";
import { GRAVITY_MPS2, airDensity } from "../atmosphere";
import { fieldElevation } from "../airfield";
import type { BombStore, RocketPodStore } from "./catalog";

export type Rocket = RocketPodStore["rocket"];

export interface Body {
  position: Vector3;
  velocity: Vector3;
  age: number;
}

export type Falling = { kind: "bomb"; store: BombStore } | { kind: "rocket"; rocket: Rocket };

const scratch = new Vector3();

/** Ground or water: a store stops at the sea surface. */
export function surfaceHeight(x: number, z: number) {
  return Math.max(0, fieldElevation(x, z));
}

function frontalArea(diameterM: number) {
  return Math.PI * diameterM * diameterM / 4;
}

function bombDragArea(store: BombStore, age: number) {
  const clean = store.dragCoefficient * frontalArea(store.diameterM);
  const tail = store.retarder;
  if (!tail || age < tail.openS) return clean;
  return clean + tail.dragCoefficient * tail.areaM2 * Math.min(1, (age - tail.openS) / 0.3);
}

export function rocketMass(rocket: Rocket, age: number) {
  return rocket.massKg - rocket.propellantKg * Math.min(1, age / rocket.burnS);
}

export function acceleration(body: Body, falling: Falling, out = new Vector3()) {
  const speed = body.velocity.length();
  const rho = airDensity(Math.max(0, body.position.y));
  let mass: number;
  let dragArea: number;
  let thrust = 0;
  if (falling.kind === "bomb") {
    mass = falling.store.massKg;
    dragArea = bombDragArea(falling.store, body.age);
  } else {
    mass = rocketMass(falling.rocket, body.age);
    dragArea = falling.rocket.dragCoefficient * frontalArea(falling.rocket.diameterM);
    if (body.age < falling.rocket.burnS) thrust = falling.rocket.thrustN;
  }
  out.set(0, -GRAVITY_MPS2, 0);
  if (speed > 1e-3) out.addScaledVector(body.velocity, (thrust - 0.5 * rho * speed * speed * dragArea) / (mass * speed));
  return out;
}

/** Semi-implicit step: good enough at 50 Hz and stable for a retarded tail. */
export function stepBody(body: Body, falling: Falling, dt: number) {
  acceleration(body, falling, scratch);
  body.velocity.addScaledVector(scratch, dt);
  body.position.addScaledVector(body.velocity, dt);
  body.age += dt;
}

export interface Impact {
  point: Vector3;
  timeS: number;
  /** Positions every step, for drawing the fall line. */
  path: Vector3[];
}

/** Where a store released now would hit the ground, flown forward in time. */
export function predictImpact(
  position: Vector3,
  velocity: Vector3,
  falling: Falling,
  { dt = 0.05, maxS = 60, ground = surfaceHeight, keepPath = false } = {},
): Impact | undefined {
  const body: Body = { position: position.clone(), velocity: velocity.clone(), age: 0 };
  const path: Vector3[] = keepPath ? [body.position.clone()] : [];
  let height = body.position.y - ground(body.position.x, body.position.z);
  if (height <= 0) return undefined;
  const previous = new Vector3();
  while (body.age < maxS) {
    previous.copy(body.position);
    stepBody(body, falling, dt);
    const next = body.position.y - ground(body.position.x, body.position.z);
    if (keepPath) path.push(body.position.clone());
    if (next <= 0) {
      const t = height / (height - next);
      const point = previous.lerp(body.position, t);
      return { point: point.clone(), timeS: body.age - dt * (1 - t), path };
    }
    height = next;
  }
  return undefined;
}

export interface ReleaseSolution {
  impact: Impact;
  /** Distance the impact point still falls short of the target along the ground track; release when it reaches zero. */
  alongTrackM: number;
  /** How far right of the ground track the target lies. */
  crossTrackM: number;
  /** Seconds until release at the present ground speed. */
  timeToReleaseS: number;
}

/** CCRP: the release point for a designated target, from a fall flown now. */
export function solveRelease(position: Vector3, velocity: Vector3, falling: Falling, target: Vector3): ReleaseSolution | undefined {
  const impact = predictImpact(position, velocity, falling);
  if (!impact) return undefined;
  const track = new Vector3(velocity.x, 0, velocity.z);
  const groundSpeed = track.length();
  if (groundSpeed < 1) return undefined;
  track.divideScalar(groundSpeed);
  const right = new Vector3(-track.z, 0, track.x);
  const miss = target.clone().sub(impact.point);
  miss.y = 0;
  const alongTrackM = miss.dot(track);
  return {
    impact,
    alongTrackM,
    crossTrackM: miss.dot(right),
    timeToReleaseS: alongTrackM / groundSpeed,
  };
}
