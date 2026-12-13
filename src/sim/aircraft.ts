import { Euler, Quaternion, Vector3 } from "three";
import { radians } from "../math";
import { airframe, type AirframeId } from "./airframes";
import { FLARE, FLIGHT_DT } from "./config";
import { createDamageState } from "./damage";
import { CHAFF } from "./countermeasures";
import { createFlcsState } from "./flcs";
import { loadInventory, syncMissiles } from "./weapons/inventory";
import { duelLoad, type StationLoads } from "./weapons/loadouts";
import { STORES } from "./weapons/catalog";
import type { AircraftState, MatchState, ScenarioConfig, StoresState, Team } from "./types";

export interface Placement {
  id: string;
  team: Team;
  position: Vector3;
  headingDeg: number;
}

export interface StoreOptions extends Pick<ScenarioConfig,"weapons"> {
  /** Loads the stations directly; otherwise the duel loadout picks the load. */
  load?: StationLoads;
}

export function createStores(config: StoreOptions, frame: AirframeId = "f16c"): StoresState {
  const inventory = loadInventory(frame, config.load ?? duelLoad(frame, config.weapons));
  const stations = inventory.reduce((sum, entry) => sum + (STORES[entry.store].kind === "missile" ? entry.count : 0), 0);
  const stores: StoresState = {
    missileStations: stations,
    missiles: 0,
    flares: stations || inventory.length ? FLARE.carried : 0,
    chaff: stations || inventory.length ? CHAFF.carried : 0,
    missileHeld: false,
    flareHeld: false,
    chaffHeld: false,
    jettisonHeld: false,
    salvoRemaining: 0,
    salvoTimerS: 0,
    launchCooldownS: 0,
    inventory,
  };
  syncMissiles(stores);
  return stores;
}

/** A single constructor for parked, airborne, free and paired aircraft.
 * A scenario chooses the initial conditions without creating another pilot. */
export function createAircraft(
  placement: Placement, id: AirframeId,
  options: StoreOptions & { fuelFraction?: number; groundHeightM?: number } = {},
): AircraftState {
  const frame = airframe(id);
  const fuelKg = frame.mass.internalFuelKg * (options.fuelFraction ?? frame.mass.startFuelFraction);
  const groundHeightM = options.groundHeightM ?? 0;
  const controls = { pitch:0, roll:0, yaw:0, throttle:0, fire:false };
  const stores = createStores(options,id);
  return {
    id: placement.id,
    team: placement.team,
    airframe: id,
    position: placement.position.clone(),
    velocity: new Vector3(),
    acceleration: new Vector3(),
    orientation: new Quaternion().setFromEuler(new Euler(0,radians(placement.headingDeg),0)),
    angularVelocity: new Vector3(),
    controls: {...controls},
    commandedControls: {...controls},
    flcs: createFlcsState(frame.surfaces),
    airbrakeTicks: 0,
    engine: { power:0, fuelKg, thrustN:0, fuelFlowKgS:0, afterburner:false },
    massKg: frame.mass.emptyKg + fuelKg,
    aoaRad: 0,
    sideslipRad: 0,
    loadFactor: 1,
    mach: 0,
    specificExcessPowerMps: 0,
    heightAboveGroundM: placement.position.y - groundHeightM,
    ammo: frame.gun.ammunition,
    gunAccumulator: 0,
    gunSpin: 0,
    roundsThisBurst: 0,
    stores,
    seeker: { tone: stores.missileStations ? "search" : "off", signal: 0, flaresSeen: [] },
    damage: createDamageState(),
    alive: true,
  };
}

export function createWorld(aircraft: AircraftState[]): MatchState {
  return { time:0, tick:0, aircraft, projectiles:[], missiles:[], flares:[], chaff:[], events:[], finished:false };
}

/** Time stamps are the end of the current step. Derive time from the
 * integer tick so long flights and restored checkpoints do not drift. */
export function advanceClock(state: MatchState, dt = FLIGHT_DT) {
  state.time = ++state.tick / (1/dt);
}
