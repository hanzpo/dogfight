import { copyItem } from "./flight-items";
import { nearestBase, padEdge, runwayAt } from "./airfield";
import { designators, toLocal } from "./world";
import type { SortieState } from "./sortie";

export interface Touchdown {
  time: number;
  sinkMps: number;
  speedMps: number;
  /** The base nearest the touchdown. */
  base?: string;
  runway?: string;
  fromThresholdM: number;
  rightOfCentreM: number;
}

export interface FlightLog {
  landings: number;
  airborne: boolean;
  last?: Touchdown;
  /** Set once the aircraft stops at a base after its last landing. */
  recovered?: string;
}

/** Observe the transition into contact. Use velocity from before the tyre
 * impulse, and require positive clearance before counting a second circuit.
 * Wheel chatter or a short bounce must not overwrite a hard touchdown. */
export function logContact(state: SortieState, sink: number) {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  if (!s.weightOnWheels) {
    if (!s.log.airborne && jet.heightAboveGroundM > 8) s.log = { ...s.log, airborne:true, recovered:undefined };
    return;
  }
  const {x,z} = jet.position;
  if (!s.log.airborne) {
    const at = s.log.last?.base;
    if (at && !s.log.recovered && s.phase === "rollout" && jet.velocity.lengthSq() < .01) {
      const base = nearestBase(x, z);
      const {u, v} = toLocal(base, x, z);
      if (base.id === at && padEdge(base, u, v) === 0) s.log = { ...s.log, recovered:at };
    }
    return;
  }
  const strip = runwayAt(x, z);
  const base = strip ?? nearestBase(x, z);
  const {u, v} = toLocal(base, x, z);
  const along = jet.velocity.x * base.sin + jet.velocity.z * base.cos;
  const direction = along >= 0 ? 1 : -1;
  const last: Touchdown = {
    time: state.time,
    sinkMps: Math.max(0, sink),
    speedMps: Math.hypot(jet.velocity.x, jet.velocity.z),
    base: base.id,
    runway: strip ? designators(base)[direction === 1 ? 0 : 1] : undefined,
    fromThresholdM: base.halfLength + v * direction,
    rightOfCentreM: -u * direction,
  };
  s.log = {landings:s.log.landings + 1, airborne:false, last};
}

/** A free-flight checkpoint includes the map, gear, trim integrators and
 * damage. Retain Three's vector and quaternion prototypes without serialising
 * the running simulation or keeping mutable references to the original. */
export function cloneFlight(state: SortieState): SortieState {
  if (!state.sortie.freeFlight || state.finished) throw new Error("Checkpoint requires a live free flight");
  return copySortie(state);
}

export function copySortie(state: SortieState): SortieState {
  const copy = structuredClone(state);
  state.aircraft.forEach((jet, i) => Object.assign(copy.aircraft[i]!, {
    position:jet.position.clone(), velocity:jet.velocity.clone(), acceleration:jet.acceleration.clone(),
    orientation:jet.orientation.clone(), angularVelocity:jet.angularVelocity.clone(),
  }));
  copy.projectiles = state.projectiles.map(copyItem);
  copy.missiles.forEach((missile, i) => {
    const from = state.missiles[i]!;
    Object.assign(missile, {
      position:from.position.clone(), previousPosition:from.previousPosition.clone(), velocity:from.velocity.clone(),
    });
    if (from.uplink) missile.uplink = { ...from.uplink, position:from.uplink.position.clone(), velocity:from.uplink.velocity.clone() };
  });
  copy.flares.forEach((flare, i) => Object.assign(flare, {
    position:state.flares[i]!.position.clone(), velocity:state.flares[i]!.velocity.clone(),
  }));
  copy.sortie.items = state.sortie.items.map(copyItem);
  copy.sortie.particles = state.sortie.particles.map(copyItem);
  return copy;
}
