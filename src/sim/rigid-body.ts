import { Quaternion, Vector3 } from "three";
import { clamp } from "../math";
import { MASS, type MassSpec } from "./config";
import type { InertiaTensor } from "./mass-properties";
export type { InertiaTensor } from "./mass-properties";

export interface RigidBody {
  position: Vector3;
  orientation: Quaternion;
  velocity: Vector3;
  acceleration: Vector3;
  /** Body rates p, q, r in radians per second about nose, right and down. */
  angularVelocity: Vector3;
}

export type ContactStep = (dt: number, tensor: InertiaTensor) => void;

const BODY_X = new Vector3(1, 0, 0);
const BODY_Y = new Vector3(0, 1, 0);
const BODY_Z = new Vector3(0, 0, 1);

export interface BodyAxes {
  nose: Vector3;
  right: Vector3;
  down: Vector3;
  up: Vector3;
}

export function bodyAxes(orientation: Quaternion): BodyAxes {
  const nose = BODY_Z.clone().applyQuaternion(orientation);
  const up = BODY_Y.clone().applyQuaternion(orientation);
  const left = BODY_X.clone().applyQuaternion(orientation);
  return { nose, right: left.clone().negate(), down: up.clone().negate(), up };
}

export function aeroRatesToRotationVector(p: number, q: number, r: number): Vector3 {
  return new Vector3(-q, -r, p);
}

export function inertia(fuelKg: number, mass: MassSpec = MASS): InertiaTensor {
  // In the absence of tank station data, retain the same radii of
  // gyration as fuel burns. This recovers the published tensor exactly
  // at its reference mass when that loading is in the playable range.
  const current = mass.emptyKg + clamp(fuelKg, 0, mass.internalFuelKg);
  const scale = current / (mass.emptyKg + mass.internalFuelKg);
  return {
    ixx: mass.ixxKgM2 * scale,
    iyy: mass.iyyKgM2 * scale,
    izz: mass.izzKgM2 * scale,
    ixz: mass.ixzKgM2 * scale,
  };
}

export function body(world: Vector3, axes: BodyAxes) {
  return new Vector3(world.dot(axes.nose), world.dot(axes.right), world.dot(axes.down));
}

// Inverse of the coupled roll/yaw inertia tensor used by stepAircraft.
export function inverseInertia(t: InertiaTensor, torque: Vector3, out = new Vector3()) {
  const det = t.ixx * t.izz - t.ixz * t.ixz;
  return out.set(
    (t.izz * torque.x + t.ixz * torque.z) / det,
    torque.y / t.iyy,
    (t.ixz * torque.x + t.ixx * torque.z) / det,
  );
}

/** Pitch moment required to keep q constant during coupled roll and yaw. */
export function pitchCouplingMoment(p: number, r: number, tensor: InertiaTensor) {
  return (tensor.ixx-tensor.izz)*p*r + tensor.ixz*(p*p-r*r);
}

/** Euler's equations, with the signed product Ixz at entries -Ixz.
 * This is I^-1 (M - omega x I omega), in the same axes as contact impulses. */
export function angularAcceleration(
  rates: Vector3, tensor: InertiaTensor, moment: Vector3, out = new Vector3(), gyroScale = 1,
) {
  const { x:p, y:q, z:r } = rates;
  const { ixx, iyy, izz, ixz } = tensor;
  out.set(
    moment.x - gyroScale * ((izz-iyy)*q*r - ixz*p*q),
    moment.y - gyroScale * pitchCouplingMoment(p,r,tensor),
    moment.z - gyroScale * ((iyy-ixx)*p*q + ixz*q*r),
  );
  return inverseInertia(tensor,out,out);
}

/** Solve the angular impulse at the midpoint of the step. Its gyroscopic
 * term is perpendicular to the midpoint rate, so only the applied moment
 * does work. The factor tan(x)/x makes the momentum rotation agree with
 * the quaternion for angle 2x, including on a principal axis. */
function midpointRate(rates: Vector3, tensor: InertiaTensor, moment: Vector3, dt: number) {
  const mid = rates.clone();
  const next = new Vector3();
  // The fixed flight step is 1/120 s. Stop on the rate residual in rad/s
  // and bound the work on unusually fast rotations.
  for (let i=0; i<20; i++) {
    const halfAngle = mid.length() * dt * .5;
    const scale = halfAngle === 0 ? 1 : Math.tan(halfAngle)/halfAngle;
    angularAcceleration(mid,tensor,moment,next,scale).multiplyScalar(.5*dt).add(rates);
    if (next.distanceToSquared(mid) < 1e-26) return next;
    mid.copy(next);
  }
  return mid;
}

/** Resolve contact once against the free end velocities. Constrained pose
 * updates use the resulting velocity so a resting wheel stays at rest. */
export function advanceBody(
  body: RigidBody, tensor: InertiaTensor, moment: Vector3, dt: number, contact?: ContactStep,
) {
  const rates = body.angularVelocity;
  const mid = midpointRate(rates,tensor,moment,dt);
  rates.negate().addScaledVector(mid,2);
  body.velocity.addScaledVector(body.acceleration, dt);
  contact?.(dt, tensor);
  const {x:p,y:q,z:r} = contact ? rates : mid;
  const omega = aeroRatesToRotationVector(p,q,r);
  const angle = omega.length() * dt;
  if (angle > 1e-12) {
    const delta = new Quaternion().setFromAxisAngle(omega.normalize(), angle);
    body.orientation.multiply(delta).normalize();
  }
  body.position.addScaledVector(body.velocity, dt);
  if (!contact) body.position.addScaledVector(body.acceleration, -.5*dt*dt);
}
