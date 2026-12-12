import { approachSpeed, startInFlight } from "./trim";
import { airframe } from "./airframes";
import { touchdownDistance } from "./airfield";
import { baseById, toWorld } from "./world";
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
  const frame = airframe(jet.airframe);
  s.flapCommand = undefined;
  const approach = start === "final";
  const path = approach ? -Math.atan(FINAL_SLOPE) : 0;
  const base = baseById(s.homeBase);
  const yaw = approach ? base.yaw : base.yaw + Math.PI;
  if (approach) {
    const p = toWorld(base, 0, touchdownDistance(base) - base.halfLength - FINAL_DISTANCE);
    jet.position.set(p.x, base.height + FINAL_DISTANCE * FINAL_SLOPE, p.z);
  } else {
    jet.position.set(base.x, Math.max(CRUISE_HEIGHT, base.height + 1500), base.z);
    s.gearDown = false;
    s.gearTicks = 0;
  }
  s.phase = "flight";
  s.log.airborne = true;
  const env = groundEnvironment(jet, s, false);
  const altitude = jet.position.y;
  const agl = altitude - env.groundHeightM;
  const config = {
    pathRad:path, headingRad:yaw, heightAboveGroundM:agl,
    gearFraction:env.gearFraction, flapCommand:env.flapCommand, dragAreaM2:env.dragAreaM2,
  };
  if (!approach) return startInFlight(jet,185,config);
  // Where we lack an approach incidence, retain the fleet's lift margin.
  const speed = frame.approachAlphaRad !== undefined
    ? approachSpeed(altitude,jet.massKg,frame,frame.approachAlphaRad,config)
    : Math.sqrt(2 * jet.massKg * GRAVITY_MPS2 / (.76 * atmosphere(altitude).densityKgM3 * frame.geometry.wingAreaM2));
  return startInFlight(jet,speed,config);
}
