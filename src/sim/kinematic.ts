import type { AircraftState } from "./types";

const placed = new WeakSet<AircraftState>();

/** An aircraft whose pose is set from outside every tick: the simulation may aim at it and hit it, never fly it. */
export function markKinematic(aircraft: AircraftState): void {
  placed.add(aircraft);
}

export function isKinematic(aircraft: AircraftState): boolean {
  return placed.has(aircraft);
}
