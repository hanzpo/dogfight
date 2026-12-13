import { Vector3 } from "three";
import { bodyAxes } from "./rigid-body";
import { terrainHeight } from "./terrain";
import type { AircraftState, ChaffState, MatchState, Team } from "./types";
import type { Random } from "./random";

export const CHAFF = {
  carried: 60,
  salvo: 2,
  salvoIntervalS: 0.15,
  effectS: 6,
  ejectMps: 18,
  dragPerMetre: 0.012,
  radiusM: 450,
  seduction: 0.72,
} as const;

export function ownerTeam(state: MatchState, ownerId: string): Team | undefined {
  const aircraft = state.aircraft.find(candidate => candidate.id === ownerId);
  if (aircraft) return aircraft.team;
  return ownerId.startsWith("ground-blue-") ? "blue" : ownerId.startsWith("ground-red-") ? "red" : undefined;
}

export function dispenseChaff(state: MatchState, aircraft: AircraftState, dt: number, nextId: () => number): void {
  const stores = aircraft.stores;
  const pressed = aircraft.commandedControls.chaff === true;
  const pressedNow = pressed && !stores.chaffHeld;
  stores.chaffHeld = pressed;
  if (!aircraft.alive) {
    stores.chaffSalvoRemaining = undefined;
    stores.chaffSalvoTimerS = undefined;
    return;
  }
  if (pressedNow && (stores.chaffSalvoRemaining ?? 0) === 0 && stores.chaff > 0) {
    stores.chaffSalvoRemaining = Math.min(CHAFF.salvo, stores.chaff);
    stores.chaffSalvoTimerS = 0;
    state.events.push({
      time: state.time,
      type: "chaff",
      actorId: aircraft.id,
      detail: `${stores.chaff - stores.chaffSalvoRemaining} remaining`,
    });
  }
  if ((stores.chaffSalvoRemaining ?? 0) <= 0) return;
  stores.chaffSalvoTimerS = (stores.chaffSalvoTimerS ?? 0) - dt;
  if (stores.chaffSalvoTimerS > 0) return;
  const axes = bodyAxes(aircraft.orientation);
  const side = stores.chaff % 2 === 0 ? 1 : -1;
  const ejection = axes.down.clone().addScaledVector(axes.right, 0.5 * side).normalize().multiplyScalar(CHAFF.ejectMps);
  state.chaff.push({
    id: nextId(),
    ownerId: aircraft.id,
    position: aircraft.position.clone().addScaledVector(axes.nose, -3).addScaledVector(axes.down, 0.5),
    velocity: aircraft.velocity.clone().multiplyScalar(0.65).add(ejection),
    age: 0,
  });
  stores.chaff -= 1;
  const remaining = (stores.chaffSalvoRemaining ?? 0) - 1;
  stores.chaffSalvoRemaining = remaining || undefined;
  stores.chaffSalvoTimerS = remaining > 0 ? CHAFF.salvoIntervalS : undefined;
}

export function stepChaff(state: MatchState, dt: number): void {
  for (const cloud of state.chaff) {
    const speed = cloud.velocity.length();
    if (speed > 1e-3) cloud.velocity.multiplyScalar(Math.max(0, 1 - CHAFF.dragPerMetre * speed * dt));
    cloud.velocity.y -= 1.5 * dt;
    cloud.position.addScaledVector(cloud.velocity, dt);
    cloud.age += dt;
  }
  state.chaff = state.chaff.filter(cloud => cloud.age < CHAFF.effectS && cloud.position.y > terrainHeight(cloud.position.x, cloud.position.z));
}

export function chaffThatSeduces(
  state: MatchState,
  ownerId: string,
  targetPosition: Vector3,
  seen: number[],
  rng: Random,
): ChaffState | undefined {
  const team = ownerTeam(state, ownerId);
  for (const cloud of state.chaff) {
    if (seen.includes(cloud.id) || cloud.age < 0.1 || cloud.position.distanceTo(targetPosition) > CHAFF.radiusM) continue;
    if (cloud.ownerId === ownerId || team && ownerTeam(state, cloud.ownerId) === team) continue;
    seen.push(cloud.id);
    if (seen.length > 64) seen.shift();
    const chance = CHAFF.seduction * (1 - cloud.age / CHAFF.effectS);
    if (rng.next() < chance) return cloud;
  }
  return undefined;
}
