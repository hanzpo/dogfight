import { type Object3D, Vector3 } from "three";
import { radians } from "../math";
import { AIRBRAKES } from "../sim/airbrake";
import type { AirframeId } from "../sim/airframes";
import { AIRBRAKE_TICKS } from "../sim/config";

/**
 * The panel pivots at the hinge, the sleeve sits on a fixed pin and the rod
 * ends at a moving pin under the panel. Preserve both parts' lengths.
 * A pair of parallel struts can share one transform about the hinge axis.
 */
function linkage(assembly: Object3D, name: string, travel: number) {
  const panel = assembly.getObjectByName(name);
  const sleeve = assembly.getObjectByName(name + "Sleeve");
  const rod = assembly.getObjectByName(name + "Ram");
  if (!panel || !sleeve || !rod) return;
  const pickup = rod.position.clone().sub(panel.position);
  const stowed = rod.position.clone().sub(sleeve.position).normalize();
  const axis = new Vector3();
  return (fraction: number) => {
    panel.rotation.x = travel * fraction;
    rod.position.copy(pickup).applyQuaternion(panel.quaternion).add(panel.position);
    axis.subVectors(rod.position, sleeve.position).normalize();
    sleeve.quaternion.setFromUnitVectors(stowed, axis);
    rod.quaternion.copy(sleeve.quaternion);
  };
}

export function mountSpeedbrake(aircraft: Object3D, id: AirframeId) {
  const assembly = aircraft.getObjectByName("SpeedbrakeAssembly");
  if (!assembly) return;
  const { degrees, lowerDegrees } = AIRBRAKES[id];
  const upper = linkage(assembly, "Speedbrake", radians(degrees));
  if (!upper) return;
  const lower = lowerDegrees ? linkage(assembly, "SpeedbrakeLower", -radians(lowerDegrees)) : undefined;

  // Keep moving parts out of the static geometry baked for damage.
  // attach preserves the airframe's centre-of-gravity offset.
  aircraft.attach(assembly);
  let previous = 0;
  return (ticks: number) => {
    if (ticks === previous) return;
    previous = ticks;
    const fraction = ticks / AIRBRAKE_TICKS;
    upper(fraction);
    lower?.(fraction);
  };
}
