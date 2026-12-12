import { Quaternion, Vector3 } from "three";
import { airStart, type StartPosition } from "./flight-start";
import { logContact, type FlightLog } from "./flight-log";
import { groundLoss, resolveLoss } from "./damage";
import { stepAircraft } from "./flight-model";
import { feedFromTanks, pollJettison } from "./external-stores";
import { stepCourseHazards, type CourseParticle } from "./course-hazards";
import { stepFlightItems, type FlightItem } from "./flight-items";
import { airframe, type AirframeId } from "./airframes";
import {
  DEFAULT_MISSION, equip, selectStore, toggleMode, type MissionLoadout, type MissionStores, type StoreChoice,
} from "./loadout";
import { BASE, groundAt, onRunway, RAMP, roadX, runwayPoint } from "./airfield";
import { GEAR_LAYOUT } from "./gear-geometry";
import { crossedRing, FLIGHT_RADIUS, placeObjects, samePlacement, type FreeFlight, type Placement, type PracticeObject } from "./practice";
import { advanceWheels, createUndercarriage, groundEnvironment, type Undercarriage } from "./landing-gear";
import {
  advanceGear, FAILURES, recovered, contactPhase, SORTIE_HZ, type Phase,
} from "./runway";
import { advanceClock, createAircraft, createWorld } from "./aircraft";
import type { AircraftState, ControlInput, MatchState } from "./types";

const DT = 1 / SORTIE_HZ;
export const MISSION_RADIUS = 29_000;

export interface RoadVehicle {
  kind: "Tank" | "AAA" | "SAM";
  startZ: number;
  x: number;
  z: number;
  y: number;
  cleared?: number;
  wear?: number;
}
export type Vehicle = RoadVehicle | PracticeObject;

export interface Sortie extends Undercarriage {
  log: FlightLog;
  shotSequence: number;
  randomState: number;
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
}

export interface SortieSwitches {
  gear: boolean;
  brake: boolean;
  selection?: StoreChoice;
  /** Switches the bombing mode between CCIP and CCRP on the press. */
  aimMode?: boolean;
}

export type SortieState = MatchState & { sortie: Sortie };

export function createSortie(id: AirframeId, loadout: MissionLoadout = DEFAULT_MISSION): SortieState {
  const column = ["AAA", "Tank", "Tank", "SAM", "Tank"] as const;
  const vehicles = column.map((kind, i) => {
    const z = -1450 - 610 * i;
    const x = roadX(z);
    return { kind, startZ: z, x, z, y: groundAt(x, z) };
  });
  return runwayStart(id, loadout, vehicles);
}

export function createFreeFlight(
  id: AirframeId, layout: readonly Placement[] = [], loadout: MissionLoadout = DEFAULT_MISSION,
  start: StartPosition = "runway",
): SortieState {
  const state = runwayStart(id, loadout, placeObjects(layout));
  state.sortie.freeFlight = {home:start === "final", hits:0, rings:0};
  if (start === "ramp") {
    const jet = state.aircraft[0]!;
    jet.position.set(BASE.x + RAMP.x, jet.position.y, BASE.z + RAMP.z);
    jet.orientation.identity();
  } else if (start !== "runway") airStart(state, start);
  refreshObjectives(state.sortie, state.aircraft[0]!);
  return state;
}

function runwayStart(id: AirframeId, loadout: MissionLoadout, vehicles: Vehicle[]): SortieState {
  const jet = createAircraft({
    id:"blue-1", team:"blue", headingDeg:180,
    position:new Vector3(BASE.x, BASE.height + GEAR_LAYOUT[id].height, BASE.z + BASE.halfLength - 110),
  }, id, { fuelFraction:loadout.fuel === undefined ? undefined : loadout.fuel/100, groundHeightM:BASE.height });
  const flap = airframe(id).aero.highLift;
  const gear = createUndercarriage();
  if (flap) {
    gear.flapCommand = flap.intermediate;
    jet.flcs.flapFraction = gear.flapCommand ?? 1;
  }
  return {
    ...createWorld([jet]),
    sortie: {
      ...gear, vehicles, phase: "departure", brake: false,
      log: {landings:0, airborne:false}, shotSequence:0, randomState:0xd06f16,
      focus: 0, items: [], stores: equip(id, loadout), loadout,
      particles: [], hitAt: -10,
    },
  };
}

export function placedObjects(s: Sortie) {
  return s.vehicles.filter((v): v is PracticeObject => "id" in v);
}

/** Panning, inspecting a marker and undoing all changes leave the flight alone.
 * Order matters because it defines each ring's entry direction. */
export function mapChanged(s: Sortie, layout: readonly Placement[], reset: boolean, home: boolean) {
  return !!s.freeFlight && (reset || s.freeFlight.home !== home || layout.length !== s.vehicles.length ||
    s.vehicles.some((v,i) => !("id" in v) || !samePlacement(v,layout[i]!)));
}

// Apply a paused edit in place. Unchanged markers keep their completion time.
// A reset refills the practice inventory and preserves the live aircraft.
export function editFreeFlight(
  state: SortieState, layout: readonly Placement[], reset: boolean, home: boolean,
) {
  const s = state.sortie;
  if (state.finished || !s.freeFlight || !mapChanged(s,layout,reset,home)) return false;
  const jet = state.aircraft[0]!;
  const previous = s.vehicles[s.focus];
  s.vehicles = placeObjects(layout, reset ? [] : placedObjects(s));
  s.focus = previous && "id" in previous ? s.vehicles.findIndex(v => "id" in v && v.id === previous.id) : -1;
  s.lastClear = undefined;
  s.freeFlight.home = home;
  if (reset) {
    const { selected, mode } = s.stores;
    s.stores = { ...equip(jet.airframe, s.loadout), mode };
    selectStore(s.stores,selected);
    jet.ammo = airframe(jet.airframe).gun.ammunition;
    s.items.length = 0;
    state.projectiles.length = 0;
    jet.pendingShot = false;
    jet.gunAccumulator = jet.gunSpin = jet.roundsThisBurst = 0;
  }
  refreshObjectives(s, jet);
  return true;
}

export function destination(s: Sortie, z: number) {
  return s.vehicles[s.focus] ?? runwayPoint(z);
}

function fail(state: SortieState, cause: keyof typeof FAILURES) {
  state.finished = true;
  state.finishReason = state.sortie.freeFlight && cause === "boundary" ? "Left the free flight area." : FAILURES[cause];
  const jet = state.aircraft[0]!;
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
    } else if (v.kind === "Tank") {
      v.z = v.startZ + offset;
      v.x = roadX(v.z);
      v.y = groundAt(v.x, v.z);
    }
  }
  stepFlightItems(state,jet);
  refreshObjectives(s,jet);
  if (!s.freeFlight) stepCourseHazards(state,jet,start,startOrientation);
}

const startPosition = new Vector3();
const startOrientation = new Quaternion();

// Ground and air share one aircraft integrator. The course observes the
// movement made during a tick and never assigns aircraft pose or speed.
export function stepSortie(state: SortieState, input: ControlInput, switches: SortieSwitches) {
  if (state.finished) return;
  advanceClock(state);
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  advanceGear(s, s.phase, switches.gear);
  if (!s.gearDown) s.flapCommand = undefined;
  if (switches.selection !== undefined) selectStore(s.stores,switches.selection);
  if (switches.aimMode) toggleMode(s.stores);
  pollJettison(state, jet, s.stores.inventory, input.jettison === true);
  s.brake = switches.brake;
  jet.commandedControls = s.brake && !input.airbrake ? { ...input, airbrake:true } : input;
  const environment = groundEnvironment(jet, s, s.brake);
  const sink = -jet.velocity.y;
  startPosition.copy(jet.position);
  if (!s.freeFlight) startOrientation.copy(jet.orientation);
  const internalFuelKg = jet.engine.fuelKg;
  stepAircraft(jet, DT, environment);
  feedFromTanks(jet, s.stores.inventory, internalFuelKg);
  advanceWheels(jet, s, s.brake, DT);

  if (resolveLoss(state,jet)) return fail(state,"damage");
  const { x, z } = jet.position;
  if (Math.hypot(BASE.x - x, BASE.z - z) > (s.freeFlight ? FLIGHT_RADIUS : MISSION_RADIUS)) return fail(state, "boundary");
  if (s.contactFailure) return fail(state, s.contactFailure);
  // Arrival completes the return leg. A touch-and-go can now lead back
  // to the course without a marker pointing at the strip behind the pilot.
  if (s.freeFlight?.home && s.phase === "flight" && s.weightOnWheels && onRunway(x,z)) {
    s.freeFlight.home = false;
  }
  s.phase = contactPhase(s.phase, s.weightOnWheels);
  logContact(state, sink);
  updateCourse(state, jet, startPosition);
  if (resolveLoss(state,jet)) return fail(state,"damage");
  if (!s.freeFlight && !state.finished && recovered(s.phase, onRunway(x, z), jet.velocity.length(), s.focus < 0)) {
    state.finished = true;
    state.winnerId = jet.id;
    state.finishReason = "Road cleared. Aircraft safely recovered.";
  }
}
