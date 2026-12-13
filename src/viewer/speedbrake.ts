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
  if (!panel) return;
  const hinge = new Vector3().fromArray(panel.userData.hingeAxis ?? [1, 0, 0]).normalize();
  const sleeve = assembly.getObjectByName(name + "Sleeve");
  const rod = assembly.getObjectByName(name + "Ram");
  if (!sleeve || !rod) return (fraction: number) => { panel.quaternion.setFromAxisAngle(hinge, travel * fraction); };
  const pickup = rod.position.clone().sub(panel.position);
  const stowed = rod.position.clone().sub(sleeve.position).normalize();
  const axis = new Vector3();
  return (fraction: number) => {
    panel.quaternion.setFromAxisAngle(hinge, travel * fraction);
    rod.position.copy(pickup).applyQuaternion(panel.quaternion).add(panel.position);
    axis.subVectors(rod.position, sleeve.position).normalize();
    sleeve.quaternion.setFromUnitVectors(stowed, axis);
    rod.quaternion.copy(sleeve.quaternion);
  };
}

export function mountSpeedbrake(aircraft: Object3D, id: AirframeId) {
  const assembly = aircraft.getObjectByName("SpeedbrakeAssembly");
  if (!assembly) return;
  const { degrees, lowerDegrees = degrees } = AIRBRAKES[id];
  const panels = ([["Speedbrake", degrees], ["SpeedbrakeLower", -lowerDegrees],
    ["SpeedbrakeL", degrees], ["SpeedbrakeR", degrees]] as const)
    .flatMap(([name, travel]) => linkage(assembly, name, radians(travel)) ?? []);
  if (!panels.length) return;

  // Keep moving parts out of the static geometry baked for damage.
  // attach preserves the airframe's centre-of-gravity offset.
  aircraft.attach(assembly);
  let previous = 0;
  return (ticks: number) => {
    if (ticks === previous) return;
    previous = ticks;
    const fraction = ticks / AIRBRAKE_TICKS;
    for (const panel of panels) panel(fraction);
  };
}
