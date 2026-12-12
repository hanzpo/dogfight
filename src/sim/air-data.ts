import { Vector3 } from "three";
import { atmosphere } from "./atmosphere";
import type { BodyAxes } from "./rigid-body";

/** Shared atmosphere for the simulation, steady trim and performance calculations. */
export function airData(altitudeM: number, speedMps: number) {
  const air = atmosphere(altitudeM);
  return {
    mach: speedMps / air.speedOfSoundMps,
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

/** Pitch rate for zero change in incidence, in a steady wind. Differentiating
 * atan2(w,u) in the rotating body frame gives alphaDot = q - this rate.
 * Only the controller's estimate fades as longitudinal flow vanishes. */
export function incidenceHoldRate(
  {u,v,w}: ReturnType<typeof relativeFlow>, acceleration: Vector3, axes: BodyAxes, rates: Vector3,
) {
  const ax = acceleration.dot(axes.nose);
  const az = acceleration.dot(axes.down);
  return (w*ax - u*az + v*(u*rates.x + w*rates.z)) / Math.max(u*u+w*w,30**2);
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
