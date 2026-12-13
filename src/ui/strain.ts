import type { PilotVision } from "../sim/physiology";

export const pilotStrain: PilotVision = { grey: 0, red: 0, out: false, effort: 0 };

export function clearStrain() {
  pilotStrain.grey = pilotStrain.red = pilotStrain.effort = 0;
  pilotStrain.out = false;
}
