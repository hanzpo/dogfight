import { airframe } from "./airframes";
import { groundLoss, resolveLoss } from "./damage";
import { feedFromTanks } from "./external-stores";
import { dispenseChaff, stepChaff } from "./countermeasures";
import { stepAircraft, type FlightEnvironment } from "./flight-model";
import { fireGun, stepProjectiles } from "./gun";
import { hullContact } from "./landing-gear";
import { dispenseFlares, launchMissile, stepFlares, stepMissiles, updateSeeker } from "./missile";
import type { Random } from "./random";
import { bodyAxes } from "./rigid-body";
import { terrainHeight } from "./terrain";
import type { AircraftState, MatchState, ProjectileState } from "./types";
import type { StationStore } from "./weapons/inventory";
import { updateRadarMode } from "./weapons/radar";

/** The random streams and id counters the air-to-air weapons draw on. */
export interface Armament {
  rng: Random;
  /** Its own stream, so missiles draw nothing from the gun's dispersion. */
  missileRng: Random;
  nextRound: () => number;
  nextStore: () => number;
}

/** One tick of an airframe, with the external tanks feeding the engine. */
export function flyAirframe(
  aircraft: AircraftState, dt: number,
  inventory: readonly StationStore[] | undefined = aircraft.stores.inventory, environment?: FlightEnvironment,
) {
  const internalFuelKg = aircraft.engine.fuelKg;
  stepAircraft(aircraft, dt, environment);
  feedFromTanks(aircraft, inventory, internalFuelKg);
}

/** Writes the aircraft off when its damage or the ground has done it. */
export function checkLoss(state: MatchState, aircraft: AircraftState): boolean {
  if (resolveLoss(state, aircraft)) return true;
  if (aircraft.heightAboveGroundM <= airframe(aircraft.airframe).geometry.lengthM &&
      hullContact(aircraft, bodyAxes(aircraft.orientation), terrainHeight)) {
    groundLoss(state, aircraft);
    return true;
  }
  return false;
}

/** Gun, seeker, pickle and flares for one aircraft this tick. */
export function operateWeapons(
  state: MatchState, aircraft: AircraftState, dt: number, arms: Armament, trigger = aircraft.controls.fire,
): { rounds: number; launched: boolean } {
  const ammo = aircraft.ammo;
  fireGun(state, aircraft, dt, arms.rng, arms.nextRound, trigger);
  updateRadarMode(aircraft);
  updateSeeker(state, aircraft, arms.missileRng);
  const launched = !!launchMissile(state, aircraft, dt, arms.nextStore);
  dispenseFlares(state, aircraft, dt, arms.nextStore);
  dispenseChaff(state, aircraft, dt, arms.nextStore);
  return { rounds: ammo - aircraft.ammo, launched };
}

/** Rounds, flares and missiles in the air. */
export function flyWeapons(
  state: MatchState, dt: number, arms: Armament, scenery?: (shot: ProjectileState) => boolean,
) {
  stepProjectiles(state, dt, arms.rng, scenery);
  stepFlares(state, dt);
  stepChaff(state, dt);
  stepMissiles(state, dt, arms.missileRng);
}
