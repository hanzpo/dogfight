import { Vector3 } from "three";
import { clamp } from "../math";
import { GRAVITY_MPS2 } from "./atmosphere";
import { body, inverseInertia, type BodyAxes, type InertiaTensor } from "./rigid-body";
import type { AircraftState } from "./types";

export interface Contact {
  index: number;
  arm: Vector3;     // CG to tyre patch, in body axes
  normal: Vector3;  // local ground normal, in world axes
  /** World velocity of the surface at this tyre, absent on fixed ground. */
  groundVelocity?: Vector3;
  load: number;
  paved: boolean;
  radius: number;
  steerable: boolean;
  share: number;
  rimMass: number;  // wheel inertia divided by radius squared
}

// One projected Gauss-Seidel coordinate. Clamp the accumulated impulse so
// later passes may undo a previous impulse. The interval must contain it.
export function projectImpulse(total: number, speed: number, inverseMass: number, lo: number, hi: number) {
  return clamp(total - speed / inverseMass, lo, hi) - total;
}

// A row J maps the rigid body's velocity and the wheel's rim speed to one
// relative speed. A unit impulse changes these by M^-1 J^T. Its coefficient
// along J is the inverse effective mass, including wheel inertia.
function row(
  jet: AircraftState, tensor: InertiaTensor, force: Vector3, moment: Vector3,
  rim: number[], wheel: Contact, coefficient = 0,
) {
  const linear = force.clone().divideScalar(jet.massKg);
  const angular = inverseInertia(tensor, moment);
  const rotation = coefficient / wheel.rimMass;
  const surfaceSpeed = wheel.groundVelocity?.dot(force) ?? 0;
  const inverseMass = force.dot(linear) + moment.dot(angular) + coefficient * rotation;
  return {
    total: 0,
    delta(lo: number, hi: number) {
      const speed = jet.velocity.dot(force) + jet.angularVelocity.dot(moment) + coefficient * rim[wheel.index]!;
      return projectImpulse(this.total, speed - surfaceSpeed, inverseMass, lo, hi);
    },
    apply(impulse: number) {
      jet.velocity.addScaledVector(linear, impulse);
      jet.angularVelocity.addScaledVector(angular, impulse);
      rim[wheel.index]! += rotation * impulse;
      this.total += impulse;
    },
  };
}

// Called after applying normal reactions. Wheel spin is positive when
// rolling forward. Each wheel's friction budget is fixed for this step.
export function solveTyres(
  jet: AircraftState, axes: BodyAxes, tensor: InertiaTensor, contacts: Contact[],
  rim: number[], steering: number, brake: boolean, dt: number,
) {
  const tyres = contacts.map(wheel => {
    const { arm, normal, index, radius, paved, steerable, load } = wheel;
    const forward = axes.nose.clone().projectOnPlane(normal).normalize();
    if (steerable) forward.applyAxisAngle(normal, steering);
    const lateral = forward.clone().cross(normal);
    const axle = arm.clone().addScaledVector(body(normal, axes), radius);
    const rollMoment = axle.cross(body(forward, axes));
    const brakeMoment = body(lateral, axes).multiplyScalar(radius);
    const sideMoment = arm.clone().cross(body(lateral, axes));
    const traction = load * (paved ? .84 : .42);
    const grip = traction * dt;
    const resistance = (paved ? .016 : .085) + .04 * Math.exp(-Math.abs(rim[index]!));
    // Approximate anti-skid with load-sensitive brake pressure. The main
    // wheels lose normal force as the nose strut takes weight under braking.
    const brakeForce = brake && !steerable
      ? Math.min(.76 * jet.massKg * GRAVITY_MPS2 * wheel.share, .84 * traction) : 0;
    const torqueLimit = (resistance * load + brakeForce) * dt;
    return {
      // The longitudinal ground force spins the tyre and acts at the axle.
      rolling: row(jet, tensor, forward, rollMoment, rim, wheel, -1),
      bearing: row(jet, tensor, new Vector3(), brakeMoment, rim, wheel, 1),
      sideways: row(jet, tensor, lateral, sideMoment, rim, wheel),
      // Equal longitudinal and bearing impulses cancel their spin changes.
      // Solving along this direction too avoids slow convergence under braking.
      coupled: row(jet, tensor, forward, rollMoment.clone().add(brakeMoment), rim, wheel),
      grip, torqueLimit,
    };
  });

  for (let pass = 0; pass < 8; pass++) {
    for (const { rolling, bearing, sideways, coupled, grip, torqueLimit } of tyres) {
      const remaining = (used: number) => Math.sqrt(Math.max(0, grip * grip - used * used));
      const longitudinal = remaining(sideways.total);
      const pair = coupled.delta(
        Math.max(-longitudinal - rolling.total, -torqueLimit - bearing.total),
        Math.min(longitudinal - rolling.total, torqueLimit - bearing.total),
      );
      rolling.apply(pair);
      bearing.apply(pair);
      rolling.apply(rolling.delta(-longitudinal, longitudinal));
      bearing.apply(bearing.delta(-torqueLimit, torqueLimit));
      const side = remaining(rolling.total);
      sideways.apply(sideways.delta(-side, side));
    }
  }
}

export function resolveContacts(
  jet: AircraftState, axes: BodyAxes, tensor: InertiaTensor, contacts: Contact[],
  rim: number[], steering: number, brake: boolean, dt: number,
) {
  const incoming = jet.velocity.clone();
  for (const wheel of contacts) {
    const moment = wheel.arm.clone().cross(body(wheel.normal, axes));
    row(jet, tensor, wheel.normal, moment, rim, wheel).apply(wheel.load * dt);
  }
  solveTyres(jet, axes, tensor, contacts, rim, steering, brake, dt);
  const reaction = jet.velocity.clone().sub(incoming).divideScalar(dt);
  jet.acceleration.add(reaction);
  jet.loadFactor += reaction.dot(axes.up) / GRAVITY_MPS2;
}
