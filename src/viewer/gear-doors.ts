import { type Object3D, Vector3 } from "three";
import { clamp, radians } from "../math";

/** The doors swing through this first part of the gear travel. */
export const GEAR_DOOR_LEAD = .16;

/** Door opening, 0 flush to 1 fully open, at a gear extension from 0 up to 1 down. */
export function gearDoorOpening(extension: number) {
  const t = clamp(extension / GEAR_DOOR_LEAD, 0, 1);
  return t * t * (3 - 2 * t);
}

const mounted = new WeakMap<Object3D, (extension: number) => void>();

export function mountGearDoors(aircraft: Object3D) {
  const assembly = aircraft.getObjectByName("GearDoorAssembly");
  if (!assembly) return;
  const doors = assembly.children.flatMap(door => {
    const axis = door.userData.hingeAxis as number[] | undefined;
    const travel = door.userData.travel as number | undefined;
    return axis && travel ? [{ door, axis: new Vector3().fromArray(axis).normalize(), travel: radians(travel) }] : [];
  });
  if (!doors.length) return;
  // Keep the doors out of the static geometry baked for damage.
  aircraft.attach(assembly);
  let previous = 0;
  const pose = (extension: number) => {
    const opening = gearDoorOpening(extension);
    if (opening === previous) return;
    previous = opening;
    for (const { door, axis, travel } of doors) door.quaternion.setFromAxisAngle(axis, travel * opening);
  };
  mounted.set(aircraft, pose);
  return pose;
}

/** Called by the landing gear on its aircraft, live and for other players. */
export function poseGearDoors(aircraft: Object3D, extension: number) {
  mounted.get(aircraft)?.(extension);
}
