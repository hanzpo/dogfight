import { Mesh, type Object3D } from "three";
import { clamp } from "../math";

/** Exit radius at minimum area, as a share of the open exit in the model. */
export const NOZZLE_CLOSED = .78;
/** How far open the nozzle hangs at idle, from 0 at minimum area to 1 at maximum. */
export const NOZZLE_IDLE = .85;

/**
 * Power is the engine's own spooled value: idle 0, military 1, maximum 2.
 * The nozzle closes from the idle position to minimum area at military
 * power and opens again with the afterburner.
 */
export function nozzleOpening(power: number) {
  return power >= 1 ? clamp(power - 1, 0, 1) : NOZZLE_IDLE * (1 - clamp(power, 0, 1));
}

export function exitRadius(power: number) {
  return NOZZLE_CLOSED + (1 - NOZZLE_CLOSED) * nozzleOpening(power);
}

/** The model is open. Its "Nozzle" shape closes every petal to minimum area. */
export function mountNozzles(aircraft: Object3D) {
  const petals: [number[], number][] = [];
  aircraft.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const target = node.morphTargetDictionary?.["Nozzle"];
    if (target !== undefined) petals.push([node.morphTargetInfluences!, target]);
  });
  if (!petals.length) return;
  return (power: number) => {
    const closed = 1 - nozzleOpening(power);
    for (const [influences, target] of petals) influences[target] = closed;
  };
}
