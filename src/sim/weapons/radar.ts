import { Vector3 } from "three";
import type { AirframeId } from "../airframes";
import { bodyAxes } from "../rigid-body";
import type { AircraftState, MatchState } from "../types";
import { radians } from "../../math";
import type { Guidance } from "./catalog";

export interface RadarSpec {
  name: string;
  /** A fighter-sized target is locked out to this range. */
  lockRangeM: number;
  /** How far off the nose the antenna turns. */
  gimbalRad: number;
}

export const RADARS: Record<AirframeId, RadarSpec> = {
  f16c: { name: "APG-68", lockRangeM: 55_000, gimbalRad: radians(60) },
  fa18c: { name: "APG-73", lockRangeM: 60_000, gimbalRad: radians(60) },
  f15c: { name: "APG-63", lockRangeM: 75_000, gimbalRad: radians(60) },
  mig29a: { name: "N019", lockRangeM: 50_000, gimbalRad: radians(60) },
  su27s: { name: "N001", lockRangeM: 65_000, gimbalRad: radians(60) },
  m2000c: { name: "RDI", lockRangeM: 55_000, gimbalRad: radians(60) },
  f5e: { name: "APQ-159", lockRangeM: 25_000, gimbalRad: radians(45) },
  jas39c: { name: "PS-05/A", lockRangeM: 65_000, gimbalRad: radians(60) },
  j10a: { name: "KLJ-3", lockRangeM: 55_000, gimbalRad: radians(60) },
};

/** Before a lock the antenna looks along the nose, so the pilot points at the target to take it. */
export const BORESIGHT_RAD = radians(8);
/** Below this closing or opening speed the target sits in the ground clutter filter. */
export const NOTCH_MPS = 30;
/** How far an active radar seeker sees a fighter. */
export const ACTIVE_SEEKER_RANGE_M = 15_000;
export const ACTIVE_SEEKER_CONE_RAD = radians(20);
export const HELMET_CONE_RAD = radians(60);
export const COMBAT_LOCK_RANGE_M = 10_000;

export function helmetSight(aircraft: AircraftState): boolean {
  const selected = aircraft.stores.selected;
  return (aircraft.airframe === "mig29a" || aircraft.airframe === "su27s") && selected === "r73" ||
    aircraft.airframe === "j10a" && selected === "pl8";
}

export function updateRadarMode(aircraft: AircraftState): void {
  const pressed = aircraft.commandedControls.radarMode === true;
  if (!aircraft.radar && !pressed) return;
  const radar = (aircraft.radar ??= {});
  if (pressed && !radar.modeHeld) radar.mode = radar.mode === "combat" ? "search" : "combat";
  radar.modeHeld = pressed || undefined;
}

const scratch = new Vector3();

function angleOff(direction: Vector3, axis: Vector3) {
  const length = direction.length();
  return length < 1e-9 ? 0 : Math.acos(Math.max(-1, Math.min(1, direction.dot(axis) / length)));
}

/**
 * A pulse-doppler radar looking down sees the ground at the speed it closes
 * on it. A target flying across the beam has the same doppler shift as the
 * ground under it and is filtered out with it. Looking up there is no
 * ground behind the target and nothing to hide in.
 */
export function inNotch(from: Vector3, target: AircraftState): boolean {
  const line = scratch.copy(target.position).sub(from);
  const range = line.length();
  if (range < 1) return false;
  line.divideScalar(range);
  const lookingDown = line.y < -0.02;
  return lookingDown && Math.abs(target.velocity.dot(line)) < NOTCH_MPS;
}

/** How far this radar locks a fighter now, with what the hits have left of it. */
export function lockRange(own: AircraftState) {
  return RADARS[own.airframe].lockRangeM * own.damage.radar;
}

export function radarCanHold(own: AircraftState, target: AircraftState): "notch" | "gimbal" | "range" | undefined {
  const spec = RADARS[own.airframe];
  const line = target.position.clone().sub(own.position);
  if (line.length() > lockRange(own)) return "range";
  if (angleOff(line, bodyAxes(own.orientation).nose) > spec.gimbalRad) return "gimbal";
  if (inNotch(own.position, target)) return "notch";
  return undefined;
}

/**
 * Single-target track for the radar missiles. With one selected the radar
 * holds a lock it has, and otherwise takes the nearest enemy close to the
 * nose. The seeker tone the rest of the game reads says the same thing.
 */
export function updateRadar(state: MatchState, own: AircraftState, guidance: Guidance | undefined): void {
  const radar = (own.radar ??= {});
  const wanted = guidance === "sarh" || guidance === "arh";
  if (!own.alive || !wanted || own.stores.missiles <= 0 || own.damage.radar <= 0) {
    radar.targetId = undefined;
    if (wanted) own.seeker.tone = "off";
    return;
  }
  const seeker = own.seeker;
  const combat = radar.mode === "combat";
  const acquisitionRange = combat ? Math.min(lockRange(own), COMBAT_LOCK_RANGE_M) : lockRange(own);
  const enemies = state.aircraft.filter((other) => other.alive && other.team !== own.team);
  const held = radar.targetId ? enemies.find((other) => other.id === radar.targetId) : undefined;
  if (held) {
    const broke = radarCanHold(own, held);
    if (!broke) {
      seeker.tone = "lock";
      seeker.targetId = held.id;
      seeker.signal = 1;
      return;
    }
    radar.broke = broke;
    radar.targetId = undefined;
  }
  const nose = bodyAxes(own.orientation).nose;
  let best: AircraftState | undefined;
  let bestRange = Infinity;
  for (const other of enemies) {
    const line = other.position.clone().sub(own.position);
    const range = line.length();
    if (angleOff(line, nose) > RADARS[own.airframe].gimbalRad || range > acquisitionRange || inNotch(own.position, other)) continue;
    if (range < bestRange) {
      best = other;
      bestRange = range;
    }
  }
  radar.targetId = best?.id;
  if (best) radar.broke = undefined;
  seeker.targetId = best?.id;
  seeker.tone = best ? "lock" : "search";
  seeker.signal = best ? 1 : 0;
}
