import { clamp } from "../math";
import { FLIGHT_HZ as SORTIE_HZ } from "./config";

export { SORTIE_HZ };
export const GEAR_TICKS = Math.round(1.7 * SORTIE_HZ);
export const AIRBRAKE_TICKS = Math.round(.85 * SORTIE_HZ);
export type Phase = "departure" | "flight" | "rollout";
export interface Gear {
  gearDown: boolean;
  gearTicks: number;
}

export function gearExtension(gear: Gear) {
  return gear.gearTicks / GEAR_TICKS;
}

// One tick per simulation step, including on a reversal in mid-travel.
export function advanceGear(state: Gear, phase: Phase, toggle: boolean) {
  if (phase === "flight" && toggle) state.gearDown = !state.gearDown;
  state.gearTicks = clamp(state.gearTicks + (state.gearDown ? 1 : -1), 0, GEAR_TICKS);
}

export const FAILURES = {
  boundary: "You left the mission area.",
  terrain: "Terrain impact.",
  wheels: "Landing gear was not fully extended.",
  hard: "Landing gear collapsed.",
  strike: "Airframe struck the ground.",
  damage: "Airframe lost over the coastal road.",
} as const;

// Weight on wheels is a measurement, never an input to the aircraft pose.
export function contactPhase(phase: Phase, loaded: boolean): Phase {
  if (!loaded) return "flight";
  return phase === "departure" ? phase : "rollout";
}

export function recovered(phase: Phase, onStrip: boolean, speed: number, allClear: boolean) {
  return phase === "rollout" && onStrip && speed < .1 && allClear;
}
