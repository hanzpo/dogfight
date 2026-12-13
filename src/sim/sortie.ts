import { Quaternion, Vector3 } from "three";
import { airData } from "./air-data";
import { wingAt } from "./high-lift";
import { airStart, type StartPosition } from "./flight-start";
import { advanceShuttle, carrierState, deckEnvironment, islandStrike, type CarrierState } from "./carrier-gear";
import { CARRIER_ID, CARRIER_NAME, landingX } from "./carrier-layout";
import { CarrierDeck } from "./carrier-motion";
import { AIM_Z, startOnCarrier } from "./carrier-start";
import { logContact, type FlightLog } from "./flight-log";
import { groundLoss, resolveLoss } from "./damage";
import { pollJettison } from "./external-stores";
import { checkLoss, flyAirframe } from "./air-combat";
import { isKinematic } from "./kinematic";
import { CHAFF } from "./countermeasures";
import { FLARE } from "./config";
import { mixSeed } from "./random";
import {
  commandOpponents, DEFAULT_OPPONENT, opponentAircraft, spawnOpponent, type Opponent, type OpponentSpec,
} from "./opponents";
import { syncMissiles } from "./weapons/inventory";
import { stepCourseHazards, type CourseParticle } from "./course-hazards";
import { stepFlightItems, type FlightItem } from "./flight-items";
import { airframe, type AirframeId } from "./airframes";
import {
  airStore, armAir, DEFAULT_MISSION, equip, missionLoad, restock, selectStore, shareStores, toggleMode,
  type MissionLoadout, type MissionStores, type StoreChoice,
} from "./loadout";
import { groundAt, nearestBase, onRunway, roadX, runwayAt, touchdownPoint } from "./airfield";
import { AIRBASES, baseById, toWorld, WORLD, type Airbase, type BaseSides, type Side } from "./world";
import { stepScenario, type ActiveScenario, type ScenarioOffer, type ScenarioResult } from "./scenarios/runner";
import { serviceOnApron } from "./service";
import { structureStrike } from "./obstacles";
import { ambientStrike, createAmbient, stepAmbient, type AmbientState } from "./ambient";
import { GEAR_LAYOUT } from "./gear-geometry";
import {
  createVehicle, fits, stepVehicle, vehicleCentre, vehicleSpeed, VEHICLE_KINDS, VEHICLES,
  type GroundVehicle, type VehicleKind,
} from "./ground-vehicle";
import {
  crossedRing, FLIGHT_RADIUS, isTarget, placeObjects, readLayout, samePlacement,
  type FreeFlight, type Placement, type PracticeObject,
} from "./practice";
import { advanceWheels, createUndercarriage, groundEnvironment, type Undercarriage } from "./landing-gear";
import {
  advanceGear, FAILURES, recovered, contactPhase, SORTIE_HZ, type Phase,
} from "./runway";
import { advanceClock, createAircraft, createWorld } from "./aircraft";
import type { AircraftState, ControlInput, MatchState } from "./types";
import { clamp } from "../math";

const DT = 1 / SORTIE_HZ;
export const MISSION_RADIUS = WORLD.radius;

export interface RoadVehicle {
  kind: "Tank" | "AAA" | "SAM";
  startZ: number;
  x: number;
  z: number;
  y: number;
  cleared?: number;
  wear?: number;
  /** The scenario group it belongs to. */
  unit?: string;
  /** Facing, as a sim yaw. */
  heading?: number;
  /** Holds fire. */
  passive?: boolean;
}
export type Vehicle = RoadVehicle | PracticeObject;

export interface Sortie extends Undercarriage {
  carrier?: CarrierState;
  log: FlightLog;
  shotSequence: number;
  randomState: number;
  missileRandomState: number;
  /** Enemy aircraft, by the id each has in `aircraft`. */
  opponents: Opponent[];
  /** The pilot has opened fire, and every patrol knows it. */
  alarm: boolean;
  freeFlight?: FreeFlight;
  vehicles: Vehicle[];
  phase: Phase;
  brake: boolean;
  focus: number;
  items: FlightItem[];
  stores: MissionStores;
  loadout: MissionLoadout;
  lastClear?: { count: number; time: number; ring?: boolean };
  particles: CourseParticle[];
  hitAt: number;
  /** The base the flight starts from. */
  homeBase: string;
  /** Scenario state. A base missing here is neutral. */
  sides?: BaseSides;
  /** The pilot's side while a scenario runs. */
  side?: Side;
  scenario?: ActiveScenario;
  /** The last scenario to end, for its notice. */
  scenarioResult?: ScenarioResult;
  /** A scenario on offer where the pilot is. */
  offer?: ScenarioOffer;
  /** The base the pilot chose to steer to, until landing there. */
  destination?: string;
  parked?: number;
  service?: { base: string; time: number };
  /** Traffic that waits for the pilot. */
  ambient: AmbientState;
  /** The ground vehicle the pilot is driving, with the jet parked where it stopped. */
  drive?: GroundVehicle;
}

export interface SortieSwitches {
  hook?: boolean;
  catapult?: boolean;
  gear: boolean;
  brake: boolean;
  selection?: StoreChoice;
  /** Switches the bombing mode between CCIP and CCRP on the press. */
  aimMode?: boolean;
  radarMode?: boolean;
  /** Gets out of a stopped jet into a vehicle, or back, on the press. */
  drive?: boolean;
  /** Throttle keys and triggers, which work the pedals while driving. */
  pedal?: number;
}

export type SortieState = MatchState & { sortie: Sortie };

/** The combat air patrol over the far end of the road. */
export const MISSION_PATROL: readonly OpponentSpec[] = [
  { id: "red-1", airframe: "mig29a", weapons: "single", centre: [roadX(-3890), 4_000, -7_500], phase: 0 },
  { id: "red-2", airframe: "mig29a", weapons: "single", centre: [roadX(-3890), 4_400, -7_500], phase: Math.PI },
];

export function createSortie(
  id: AirframeId, loadout: MissionLoadout = DEFAULT_MISSION, start: StartPosition = "runway", home?: string,
): SortieState {
  const column = ["AAA", "Tank", "Tank", "SAM", "Tank"] as const;
  const vehicles = column.map((kind, i) => {
    const z = -1450 - 610 * i;
    const x = roadX(z);
    return { kind, startZ: z, x, z, y: groundAt(x, z) };
  });
  const state = runwayStart(id, loadout, vehicles, home);
  placeStart(state, start, home);
  for (const spec of MISSION_PATROL) addOpponent(state, spec);
  return state;
}

function addOpponent(state: SortieState, spec: OpponentSpec) {
  const { aircraft, opponent } = spawnOpponent(spec);
  state.aircraft.push(aircraft);
  state.sortie.opponents.push(opponent);
}

function opponentSpec(point: Placement): OpponentSpec {
  return {
    id: "red-" + point.id, airframe: point.airframe ?? DEFAULT_OPPONENT, weapons: "fox2", placement: point,
    centre: [point.x, groundAt(point.x, point.z) + point.height, point.z],
  };
}

export function createFreeFlight(
  id: AirframeId, layout: readonly Placement[] = [], loadout: MissionLoadout = DEFAULT_MISSION,
  start: StartPosition = "runway", home?: string,
): SortieState {
  const opponents = readLayout(layout).filter(point => !isTarget(point));
  const state = runwayStart(id, loadout, placeObjects(layout), home);
  for (const point of opponents) addOpponent(state, opponentSpec(point));
  state.sortie.freeFlight = {home:start === "final", hits:0, rings:0};
  placeStart(state, start, home);
  if (start === "ramp" || start === "runway") selectStore(state.sortie.stores, "safe");
  refreshObjectives(state.sortie, state.aircraft[0]!);
  return state;
}

function placeStart(state: SortieState, start: StartPosition, home?: string) {
  if (home === CARRIER_ID && state.aircraft[0]!.airframe === "fa18c") {
    startOnCarrier(state,start);
  } else if (start === "ramp") {
    const jet = state.aircraft[0]!;
    const base = baseById(state.sortie.homeBase);
    const stand = toWorld(base, base.ramp.u, base.ramp.v);
    jet.position.set(stand.x, jet.position.y, stand.z);
    jet.orientation.setFromAxisAngle(UP, base.yaw);
  } else if (start !== "runway") airStart(state, start);
}

const UP = new Vector3(0, 1, 0);

function runwayStart(id: AirframeId, loadout: MissionLoadout, vehicles: Vehicle[], home?: string): SortieState {
  const base = baseById(home);
  const line = toWorld(base, 0, base.halfLength - 110);
  const jet = createAircraft({
    id:"blue-1", team:"blue", headingDeg:(base.yaw + Math.PI) * 180 / Math.PI,
    position:new Vector3(line.x, base.height + GEAR_LAYOUT[id].height, line.z),
  }, id, {
    fuelFraction:loadout.fuel === undefined ? undefined : loadout.fuel/100, groundHeightM:base.height,
    load:missionLoad(id, loadout),
  });
  const stores = equip(id, loadout);
  shareStores(jet, stores);
  jet.stores.flares = FLARE.carried;
  jet.stores.chaff = CHAFF.carried;
  const frame = airframe(id);
  const flap = frame.aero.highLift;
  const gear = createUndercarriage();
  if (flap || frame.aero.leadingEdge) {
    wingAt(frame,airData(jet.position.y,0),0,1,flap?.intermediate ?? 1,true,jet.flcs,undefined,
      {mainLegs:2,mainWheelSpeedMps:0,idle:true,noseLeg:true});
  }
  return {
    ...createWorld([jet]),
    sortie: {
      ...gear, vehicles, phase: "departure", brake: false, carrier: carrierState(),
      log: {landings:0, airborne:false}, shotSequence:0, randomState:0xd06f16,
      missileRandomState: mixSeed(0xd06f16 ^ 0x5a17_f0c5), opponents: [], alarm: false,
      focus: 0, items: [], stores, loadout,
      particles: [], hitAt: -10, homeBase: base.id, ambient: createAmbient(),
    },
  };
}

export function placedObjects(s: Sortie) {
  return s.vehicles.filter((v): v is PracticeObject => "id" in v);
}

function placedOpponents(s: Sortie): Placement[] {
  return s.opponents.flatMap(opponent => opponent.placement ? [opponent.placement] : []);
}

/** Every marker on the free-flight map, targets and opponents; a shot-down opponent counts as cleared. */
export function placedMarkers(state: SortieState): Array<Placement & { cleared?: number }> {
  const opponents = state.sortie.opponents.flatMap(opponent => {
    const jet = opponentAircraft(state, opponent);
    return opponent.placement ? [{ ...opponent.placement, ...(jet && !jet.alive ? { cleared: 0 } : {}) }] : [];
  });
  return [...placedObjects(state.sortie), ...opponents];
}

/** Panning, inspecting a marker and undoing all changes leave the flight alone.
 * Order matters because it defines each ring's entry direction. */
export function mapChanged(s: Sortie, layout: readonly Placement[], reset: boolean, home: boolean) {
  if (!s.freeFlight) return false;
  const targets = layout.filter(isTarget);
  const opponents = layout.filter(point => !isTarget(point));
  const placed = placedOpponents(s);
  return reset || s.freeFlight.home !== home || targets.length !== s.vehicles.length ||
    s.vehicles.some((v,i) => !("id" in v) || !samePlacement(v,targets[i]!)) ||
    opponents.length !== placed.length || placed.some((p,i) => !samePlacement(p,opponents[i]!));
}

// Apply a paused edit in place. Unchanged markers keep their completion time.
// A reset refills the practice inventory and preserves the live aircraft.
export function editFreeFlight(
  state: SortieState, layout: readonly Placement[], reset: boolean, home: boolean,
) {
  const s = state.sortie;
  if (state.finished || !s.freeFlight || s.scenario || !mapChanged(s,layout,reset,home)) return false;
  const jet = state.aircraft[0]!;
  const previous = s.vehicles[s.focus];
  s.vehicles = placeObjects(layout, reset ? [] : placedObjects(s));
  placeOpponents(state, readLayout(layout).filter(point => !isTarget(point)), reset);
  s.focus = previous && "id" in previous ? s.vehicles.findIndex(v => "id" in v && v.id === previous.id) : -1;
  s.lastClear = undefined;
  s.freeFlight.home = home;
  if (reset) {
    s.stores = restock(s.stores, equip(jet.airframe, s.loadout));
    shareStores(jet, s.stores);
    jet.stores.flares = FLARE.carried;
    jet.stores.chaff = CHAFF.carried;
    state.missiles.length = 0;
    state.flares.length = 0;
    state.chaff.length = 0;
    s.alarm = false;
    jet.ammo = airframe(jet.airframe).gun.ammunition;
    s.items.length = 0;
    state.projectiles.length = 0;
    jet.pendingShot = false;
    jet.gunAccumulator = jet.gunSpin = jet.roundsThisBurst = 0;
  }
  armAir(s.stores, true);
  refreshObjectives(s, jet);
  return true;
}

/** Keeps the free-flight opponents in step with their markers. A moved marker moves the patrol, not the aircraft;
 * a reset brings every one back fresh, wrecks included. */
export function placeOpponents(state: SortieState, points: readonly Placement[], reset: boolean) {
  const s = state.sortie;
  const kept: Opponent[] = [];
  const aircraft = [state.aircraft[0]!];
  for (const point of points) {
    const spec = opponentSpec(point);
    const existing = s.opponents.find(o => o.placement?.id === point.id);
    const jet = existing && opponentAircraft(state, existing);
    if (existing && jet && !reset && jet.airframe === spec.airframe) {
      existing.centre = spec.centre;
      existing.placement = point;
      kept.push(existing);
      aircraft.push(jet);
      continue;
    }
    const fresh = spawnOpponent(spec);
    kept.push(fresh.opponent);
    aircraft.push(fresh.aircraft);
  }
  s.opponents = kept;
  state.aircraft = aircraft;
}

function chosen(s: Sortie) {
  return s.scenario && !s.scenario.result ? undefined : s.destination;
}

/** A ship is a moving point, never a static airfield or a graded patch
 * of terrain. An explicit map choice takes priority over the return leg. */
export function steeringToCarrier(s: Sortie) {
  if (!s.carrier || s.scenario?.cue || (s.scenario && !s.scenario.result)) return false;
  if (s.destination) return s.destination === CARRIER_ID;
  return s.homeBase === CARRIER_ID && (s.freeFlight ? s.freeFlight.home : s.focus < 0);
}

/** The base whose runway the steering leads to, or undefined while it leads to a
 * marker or a scenario point. A chosen base outranks the pilot's own markers but
 * not a running scenario; with neither, the nearest base. */
export function steeringBase(s: Sortie, at: {x: number; z: number}): Airbase | undefined {
  const cue = s.scenario?.cue;
  if (cue) return cue.runway ? nearestBase(cue.x, cue.z) : undefined;
  if (steeringToCarrier(s)) return;
  const id = chosen(s);
  if (id) return baseById(id);
  return s.focus < 0 || !s.vehicles[s.focus] ? nearestBase(at.x, at.z) : undefined;
}

/** Whether the steering leads to the runway the pilot chose. */
export function steeringToChoice(s: Sortie) {
  return !s.scenario?.cue && !!chosen(s);
}

export function destination(s: Sortie, at: {x: number; z: number}) {
  if (s.scenario?.cue) return s.scenario.cue;
  if (s.carrier && steeringToCarrier(s)) {
    return new CarrierDeck(s.carrier.time).world(landingX(AIM_Z),0,AIM_Z);
  }
  const base = steeringBase(s, at);
  return base ? touchdownPoint(base, at) : s.vehicles[s.focus]!;
}

/** Choose a base to steer to, or none to go back to the nearest. */
export function chooseDestination(s: Sortie, id: string | undefined) {
  s.destination = id && (AIRBASES.some(base => base.id === id) || (s.carrier && id === CARRIER_ID)) ? id : undefined;
}

function shotDown(jet: AircraftState) {
  const weapon = jet.destroyedWeapon;
  if (!weapon) return;
  return weapon.kind === "gun" ? "Shot down by guns." : `Shot down by ${/^(A|E|I|O|R-)/.test(weapon.name) ? "an" : "a"} ${weapon.name}.`;
}

const STRUCK = "Flew into a structure.";

function fail(state: SortieState, cause: keyof typeof FAILURES | "structure", reason?: string) {
  state.finished = true;
  const jet = state.aircraft[0]!;
  state.finishReason = reason ?? (state.sortie.freeFlight && cause === "boundary" ? "Left the free flight area."
    : cause === "structure" ? STRUCK : (cause === "damage" && shotDown(jet)) || FAILURES[cause]);
  if (cause === "boundary") jet.forfeitReason = "left the arena";
  else if (cause !== "damage") groundLoss(state,jet);
}

// This selects the navigation symbol only. It cannot accept or reject
// inputs and does not decide which object gets credit for a contact.
const forward = new Vector3();
const offset = new Vector3();

export function refreshObjectives(s: Sortie, jet: AircraftState) {
  let closest = Infinity;
  let ring = -1, nearest = -1, ahead = -1, score = -Infinity;
  forward.set(0, 0, 1).applyQuaternion(jet.orientation);
  for (let i=0; i<s.vehicles.length; i++) {
    const v = s.vehicles[i]!;
    if (v.cleared !== undefined) continue;
    if (v.kind === "Ring") {
      if (ring < 0) ring = i;
      continue;
    }
    const distance = offset.copy(v).sub(jet.position).length();
    if (distance < closest) {
      closest = distance;
      nearest = i;
    }
    if (s.phase !== "flight" || !distance) continue;
    const alignment = forward.dot(offset) / distance;
    if (alignment < .80) continue;
    const weight = alignment + (s.focus === i ? .035 : 0);
    if (weight > score) {
      score = weight;
      ahead = i;
    }
  }
  s.focus = s.freeFlight?.home ? -1 : ring >= 0 ? ring : ahead >= 0 ? ahead : nearest;
}

function updateCourse(state: SortieState, jet: AircraftState, start: Vector3) {
  const s = state.sortie;
  const offset = 175 * (1 - Math.cos(state.time * .04));
  for (const v of s.vehicles) {
    if (v.cleared !== undefined) continue;
    if (v.kind === "Ring" && s.freeFlight && crossedRing(start, jet.position, v)) {
      v.cleared = state.time;
      s.freeFlight.rings++;
      s.lastClear = {count:1, time:state.time, ring:true};
    } else if (v.kind === "Tank" && v.unit === undefined) {
      v.z = v.startZ + offset;
      v.x = roadX(v.z);
      v.y = groundAt(v.x, v.z);
    }
  }
  stepFlightItems(state,jet);
  refreshObjectives(s,jet);
  if (!s.freeFlight || s.scenario) stepCourseHazards(state,jet,start,startOrientation);
}

const startPosition = new Vector3();
const startOrientation = new Quaternion();

export const DRIVE_STOPPED_MPS = 1;
export const VEHICLE_STOPPED_MPS = .5;
export const DRIVE_REACH_M = 20;

/** Solo free flight from land, with the jet on its wheels and stopped. */
export function canDrive(state: SortieState) {
  const s = state.sortie, jet = state.aircraft[0]!;
  return !state.finished && !!s.freeFlight && !s.drive && s.homeBase !== CARRIER_ID && !s.carrier?.onDeck &&
    jet.alive && s.weightOnWheels && jet.velocity.length() < DRIVE_STOPPED_MPS;
}

export function jetDistance(state: SortieState) {
  const v = state.sortie.drive, jet = state.aircraft[0]!;
  if (!v) return 0;
  const centre = vehicleCentre(v);
  return Math.hypot(centre.x - jet.position.x, centre.z - jet.position.z);
}

/** Whether the vehicle can be left here: stopped, and close enough to walk to the jet. */
export function canReturn(state: SortieState) {
  const v = state.sortie.drive;
  return !!v && Math.abs(vehicleSpeed(v)) < VEHICLE_STOPPED_MPS && jetDistance(state) <= DRIVE_REACH_M;
}

/** Parks a vehicle beside the jet, to the right if there is room, else to the left. */
export function getIn(state: SortieState, kind: VehicleKind = "car") {
  if (!canDrive(state)) return false;
  const jet = state.aircraft[0]!;
  const nose = forward.set(0, 0, 1).applyQuaternion(jet.orientation);
  const heading = Math.atan2(nose.x, nose.z);
  const away = airframe(jet.airframe).geometry.wingSpanM / 2 + VEHICLES[kind].widthM / 2 + 2.5;
  const half = VEHICLES[kind].wheelbaseM / 2;
  for (const side of [1, -1]) {
    const x = jet.position.x - Math.cos(heading) * away * side, z = jet.position.z + Math.sin(heading) * away * side;
    if (!fits(kind, x - Math.sin(heading) * half, z - Math.cos(heading) * half, heading)) continue;
    state.sortie.drive = createVehicle(kind, x, z, heading);
    return true;
  }
  return false;
}

export function getOut(state: SortieState) {
  if (!canReturn(state)) return false;
  state.sortie.drive = undefined;
  return true;
}

/** The next kind that fits where the stopped vehicle stands. */
export function changeVehicle(state: SortieState) {
  const v = state.sortie.drive;
  if (!v || Math.abs(vehicleSpeed(v)) >= VEHICLE_STOPPED_MPS) return false;
  const centre = vehicleCentre(v);
  const start = VEHICLE_KINDS.indexOf(v.kind);
  for (let i = 1; i < VEHICLE_KINDS.length; i++) {
    const kind = VEHICLE_KINDS[(start + i) % VEHICLE_KINDS.length]!;
    const half = VEHICLES[kind].wheelbaseM / 2;
    if (!fits(kind, centre.x - Math.sin(v.heading) * half, centre.z - Math.cos(v.heading) * half, v.heading)) continue;
    state.sortie.drive = createVehicle(kind, centre.x, centre.z, v.heading);
    return true;
  }
  return false;
}

const PARKED: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false, missile: false, flare: false, chaff: false };

// Ground and air share one aircraft integrator. The course observes the
// movement made during a tick and never assigns aircraft pose or speed.
export function stepSortie(state: SortieState, input: ControlInput, switches: SortieSwitches) {
  if (state.finished) return;
  advanceClock(state);
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  if (switches.drive) {
    if (s.drive) getOut(state);
    else getIn(state);
  }
  const driving = s.drive && {
    pedal: clamp(-input.pitch + (switches.pedal ?? 0), -1, 1),
    steer: clamp(input.roll + input.yaw, -1, 1),
    handbrake: switches.brake,
  };
  if (driving) {
    if (switches.selection === "next") changeVehicle(state);
    input = PARKED;
    switches = { gear: false, brake: true };
  }
  advanceGear(s, s.phase, switches.gear && !s.carrier?.shuttle);
  if (!s.gearDown) s.flapCommand = undefined;
  if (switches.selection !== undefined) selectStore(s.stores,switches.selection);
  if (switches.aimMode) toggleMode(s.stores);
  pollJettison(state, jet, s.stores.inventory, input.jettison === true);
  s.brake = switches.brake;
  const air = airStore(s.stores);
  if (air) {
    jet.stores.selected = air;
    syncMissiles(jet.stores);
  }
  if (s.stores.safe && (input.fire || input.missile)) input = { ...input, fire:false, missile:false };
  const pickle = input.missile === true || (!!air && input.fire && !s.stores.waitForRelease);
  let commanded = s.brake && !input.airbrake && !driving ? { ...input, airbrake:true } : input;
  if (pickle && !input.missile) commanded = { ...commanded, missile:true };
  jet.commandedControls = commanded;
  if (switches.radarMode) jet.commandedControls = { ...jet.commandedControls, radarMode:true };
  commandOpponents(state);
  const environment = s.carrier
    ? deckEnvironment(jet,s,s.brake,s.carrier,state.time,switches)
    : groundEnvironment(jet,s,s.brake);
  const sink = environment.groundSinkMps ?? -jet.velocity.y;
  startPosition.copy(jet.position);
  startOrientation.copy(jet.orientation);
  flyAirframe(jet, DT, s.stores.inventory, environment);
  if (s.carrier?.shuttle) advanceShuttle(jet, s.carrier);
  advanceWheels(jet, s, s.brake, DT);
  if (driving && s.drive) stepVehicle(s.drive, driving, DT);
  for (const other of state.aircraft) {
    if (other === jet || isKinematic(other)) continue;
    flyAirframe(other, DT);
    if (other.alive) checkLoss(state, other);
  }

  if (resolveLoss(state,jet)) return fail(state,"damage");
  const { x, z } = jet.position;
  if (Math.hypot(WORLD.x - x, WORLD.z - z) > (s.freeFlight ? FLIGHT_RADIUS : MISSION_RADIUS)) return fail(state, "boundary");
  if (s.contactFailure) return fail(state, s.contactFailure);
  if (structureStrike(jet, startPosition, startOrientation) ||
      (s.carrier && islandStrike(jet, startPosition, startOrientation, state.time))) return fail(state, "structure");
  const traffic = ambientStrike(state, s.ambient, startPosition, startOrientation);
  if (traffic) return fail(state, "structure", traffic);
  // Arrival completes the return leg. A touch-and-go can now lead back
  // to the course without a marker pointing at the strip behind the pilot.
  if (s.freeFlight?.home && s.phase === "flight" && s.weightOnWheels && (s.carrier?.onDeck || onRunway(x,z))) {
    s.freeFlight.home = false;
  }
  s.phase = contactPhase(s.phase, s.weightOnWheels);
  if (s.destination && s.weightOnWheels && (s.carrier?.onDeck ? CARRIER_ID : runwayAt(x, z)?.id) === s.destination) s.destination = undefined;
  logContact(state, sink);
  serviceOnApron(state, DT);
  stepAmbient(state, s.ambient);
  updateCourse(state, jet, startPosition);
  if (!jet.alive || resolveLoss(state,jet)) return fail(state,"damage");
  if (s.freeFlight) stepScenario(state, startPosition);
  if (s.freeFlight || state.finished) return;
  const aboard = s.carrier?.onDeck && s.log.recovered === CARRIER_ID;
  if (aboard ? s.focus < 0 : recovered(s.phase, onRunway(x, z), jet.velocity.length(), s.focus < 0)) {
    state.finished = true;
    state.winnerId = jet.id;
    state.finishReason = "Road cleared. Landed at " + (aboard ? CARRIER_NAME : (runwayAt(x, z) ?? baseById(s.homeBase)).name) + ".";
  }
}
