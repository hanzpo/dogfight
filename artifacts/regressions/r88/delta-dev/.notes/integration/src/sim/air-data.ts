import { Vector3 } from "three";
import { atmosphere, GRAVITY_MPS2 } from "./atmosphere";
import type { BodyAxes } from "./rigid-body";

/** Shared atmosphere for the simulation, steady trim and performance calculations. */
export function airData(altitudeM: number, speedMps: number) {
  const air = atmosphere(altitudeM);
  return {
    mach: speedMps / air.speedOfSoundMps,
    pressurePa: air.pressurePa,
    qbar: .5 * air.densityKgM3 * speedMps * speedMps,
  };
}

/** Velocity in the moving air mass. World velocity still advances position. */
export function relativeFlow(velocity: Vector3, axes: BodyAxes, wind?: Vector3) {
  const relative = wind ? velocity.clone().sub(wind) : velocity;
  const u = relative.dot(axes.nose);
  const v = relative.dot(axes.right);
  const w = relative.dot(axes.down);
  const longitudinal = Math.sqrt(u*u + w*w);
  return {
    relative, u, v, w,
    speed: relative.length(),
    alpha: longitudinal > 0 ? Math.atan2(w,u) : 0,
    beta: Math.atan2(v,longitudinal),
  };
}

/** Remove gravity from world acceleration and project specific force
 * onto the lift axis. The cockpit still indicates the body-axis load. */
export function liftAxisLoad(alpha: number, acceleration: Vector3, axes: BodyAxes) {
  const axial = acceleration.dot(axes.nose) / GRAVITY_MPS2 + axes.nose.y;
  const up = acceleration.dot(axes.up) / GRAVITY_MPS2 + axes.up.y;
  return up*Math.cos(alpha) + axial*Math.sin(alpha);
}

// Differentiating atan2(w,u) gives alphaDot = q - numerator/(u²+w²).
function incidenceNumerator(
  {u,v,w}: ReturnType<typeof relativeFlow>, acceleration: Vector3, axes: BodyAxes, rates: Vector3,
) {
  const ax = acceleration.dot(axes.nose);
  const az = acceleration.dot(axes.down);
  return w*ax - u*az + v*(u*rates.x + w*rates.z);
}

const INCIDENCE_SPEED_SQUARED = 30**2;

/** Pitch rate for zero change in incidence, in a steady wind. */
export function incidenceHoldRate(
  flow: ReturnType<typeof relativeFlow>, acceleration: Vector3, axes: BodyAxes, rates: Vector3,
) {
  return incidenceNumerator(flow,acceleration,axes,rates) / Math.max(flow.u**2+flow.w**2,INCIDENCE_SPEED_SQUARED);
}

/**
 * Solve incidence rate and normal acceleration together. The unsteady
 * force adds gain * alphaDot to az. Moving that term to the left adds
 * -u * gain to the denominator. Fade the response near zero airspeed.
 */
export function incidenceRate(
  flow: ReturnType<typeof relativeFlow>, acceleration: Vector3, axes: BodyAxes, rates: Vector3, gain: number,
) {
  const speed2 = flow.u**2 + flow.w**2;
  const change = rates.y*speed2 - incidenceNumerator(flow,acceleration,axes,rates);
  return change / (Math.max(speed2,INCIDENCE_SPEED_SQUARED) - flow.u*gain);
}

/** Rotate the wind-axis force into world space. Lift and side force
 * are both perpendicular to relative air velocity at any incidence. */
export function windForce(
  axes: BodyAxes, alpha: number, beta: number, lift: number, drag: number, side: number,
) {
  const sa = Math.sin(alpha), ca = Math.cos(alpha);
  const sb = Math.sin(beta), cb = Math.cos(beta);
  return axes.nose.clone()
    .multiplyScalar(-drag * ca * cb - side * ca * sb + lift * sa)
    .addScaledVector(axes.right, -drag * sb + side * cb)
    .addScaledVector(axes.down, -drag * sa * cb - side * sa * sb - lift * ca);
}
