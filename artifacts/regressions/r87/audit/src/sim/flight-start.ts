import { startInFlight } from "./trim";
import { airframe } from "./airframes";
import { BASE, TOUCHDOWN } from "./airfield";
import { atmosphere, GRAVITY_MPS2 } from "./atmosphere";
import { groundEnvironment } from "./landing-gear";
import type { SortieState } from "./sortie";

type AirStart = "airborne" | "final";
export type StartPosition = "ramp" | "runway" | AirStart;
export const FINAL_DISTANCE = 6_000;
export const FINAL_SLOPE = Math.tan(Math.PI / 60);
export const CRUISE_HEIGHT = 2_400;

/** A change of initial conditions only. Solve the two force balances using
 * the selected aircraft, fuel, atmosphere and actual gear drag at spawn.
 * Nothing runs in the time step or corrects the pilot's flight path. */
export function airStart(state: SortieState, start: AirStart) {
  const jet = state.aircraft[0]!;
  const s = state.sortie;
  const { geometry } = airframe(jet.airframe);
  const approach = start === "final";
  const path = approach ? -Math.atan(FINAL_SLOPE) : 0;
  const yaw = approach ? 0 : Math.PI;
  if (approach) {
    jet.position.set(BASE.x, BASE.height + FINAL_DISTANCE * FINAL_SLOPE, BASE.z - TOUCHDOWN - FINAL_DISTANCE);
  } else {
    jet.position.set(BASE.x, CRUISE_HEIGHT, BASE.z);
    s.gearDown = false;
    s.gearTicks = 0;
  }
  s.phase = "flight";
  s.log.airborne = true;
  const env = groundEnvironment(jet, s, false);
  const altitude = jet.position.y;
  const agl = altitude - env.groundHeightM;
  const air = atmosphere(altitude);
  const weight = jet.massKg * GRAVITY_MPS2;
  const area = geometry.wingAreaM2;
  // Start at a comparable lift margin across the fleet, including light fuel.
  const speed = approach ? Math.sqrt(2 * weight / (.76 * air.densityKgM3 * area)) : 185;
  return startInFlight(jet,speed,{
    pathRad:path, headingRad:yaw, heightAboveGroundM:agl,
    gearFraction:env.gearFraction, flapCommand:env.flapCommand, dragAreaM2:env.dragAreaM2,
  });
}
