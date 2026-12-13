import { Vector3 } from "three";
import { airframe, fromModel } from "./airframes";
import { GRAVITY_MPS2 } from "./atmosphere";
import { flyWeapons, operateWeapons, type Armament } from "./air-combat";
import { guideItem, updateGuidedTarget } from "./guided-ground";
import { pollTrigger } from "./loadout";
import { Random } from "./random";
import { aeroRatesToRotationVector, bodyAxes } from "./rigid-body";
import { SORTIE_HZ } from "./runway";
import { sceneContact, terrainEntry } from "./scene-contact";
import type { SortieState, Vehicle } from "./sortie";
import type { AircraftState, ProjectileState, SimEventType } from "./types";
import { STORES, type GuidedStore, type StoreId } from "./weapons/catalog";
import { stepBody, solveRelease, type Falling } from "./weapons/ballistics";
import { take } from "./weapons/inventory";
import { storeCentre } from "./weapons/mounts";

const dt = 1 / SORTIE_HZ;
export type ItemKind = "bomb" | "rocket" | "guided";
export interface MovingPoint {
  id: number;
  position: Vector3;
  previousPosition: Vector3;
  velocity: Vector3;
  age: number;
}

export interface FlightItem extends MovingPoint {
  kind: ItemKind;
  store: StoreId;
  target?: { position: Vector3; vehicle?: number };
}

export function copyItem<T extends Pick<FlightItem,"position" | "previousPosition" | "velocity" | "target">>(item: T): T {
  return {
    ...item, position:item.position.clone(), previousPosition:item.previousPosition.clone(), velocity:item.velocity.clone(),
    ...(item.target ? { target:{ ...item.target, position:item.target.position.clone() } } : {}),
  };
}

export function falling(item: Pick<FlightItem, "kind" | "store">): Falling {
  const entry = STORES[item.store];
  if (entry.kind === "rockets") return { kind: "rocket", rocket: entry.rocket };
  if (entry.kind === "guided") {
    const guided = entry as GuidedStore;
    if (guided.powered) return { kind: "rocket", rocket: {
      name:guided.name, massKg:guided.massKg, ...guided.powered, diameterM:guided.diameterM,
      dragCoefficient:guided.dragCoefficient, lethalRadiusM:guided.lethalRadiusM,
    } };
    return { kind: "bomb", store: { ...guided, kind:"bomb" } };
  }
  if (entry.kind === "bomb") return { kind: "bomb", store: entry };
  throw new Error(`${item.store} does not fall`);
}

/** Speed the rocket leaves the tube at, on top of the jet's. */
export const ROCKET_EXIT_MPS = 40;

/** Velocity a store leaves with: the jet's, the spin of its station about the centre of gravity, and a rocket's push off the tube. */
export function releaseVelocity(jet: AircraftState, arm: Vector3, kind: ItemKind, out = new Vector3()) {
  const rates = jet.angularVelocity;
  const spin = aeroRatesToRotationVector(rates.x,rates.y,rates.z).applyQuaternion(jet.orientation);
  out.copy(jet.velocity).add(spin.cross(arm));
  if (kind === "rocket") out.addScaledVector(bodyAxes(jet.orientation).nose, ROCKET_EXIT_MPS);
  return out;
}

// A store leaves with the motion of its station on the rotating airframe.
export function releaseItem(jet: AircraftState, id: number, store: StoreId, station: string, count: number, index: number): FlightItem {
  const frame = airframe(jet.airframe);
  const entry = STORES[store];
  const kind: ItemKind = entry.kind === "rockets" ? "rocket" : entry.kind === "guided" ? "guided" : "bomb";
  const [right,up,forward] = fromModel(frame, storeCentre(jet.airframe, station, store, count, kind === "rocket" ? 0 : index));
  const arm = new Vector3(-right,up,forward).applyQuaternion(jet.orientation);
  const position = jet.position.clone().add(arm);
  const velocity = releaseVelocity(jet, arm, kind);
  return {id,kind,store,position,previousPosition:position.clone(),velocity,age:0};
}

export function advanceItem(item: MovingPoint) {
  item.previousPosition.copy(item.position);
  item.position.addScaledVector(item.velocity,dt);
  item.position.y -= .5*GRAVITY_MPS2*dt*dt;
  item.velocity.y -= GRAVITY_MPS2*dt;
  item.age += dt;
}

function score(state: SortieState, v: Vehicle, wear: number) {
  const s = state.sortie;
  if (v.cleared !== undefined) return false;
  if ("id" in v) {
    if (s.freeFlight) s.freeFlight.hits++;
  } else {
    v.wear = Math.min(1, (v.wear ?? 0) + wear);
    if (v.wear < 1) return false;
  }
  v.cleared = state.time;
  return true;
}

/** Blast and fragments: full effect inside half the lethal radius, falling off to nothing at it. */
function blast(state: SortieState, at: Vector3, radiusM: number, detail: string, struck?: Vehicle) {
  const s = state.sortie;
  const actorId = state.aircraft[0]!.id;
  let cleared = 0;
  for (const v of s.vehicles) {
    if (v.kind === "Ring" || v.cleared !== undefined) continue;
    const distance = v === struck ? 0 : Math.hypot(v.x - at.x, v.y - at.y, v.z - at.z);
    if (distance > radiusM) continue;
    const wear = distance < radiusM / 2 ? 1 : 2 * (1 - distance / radiusM);
    if (score(state, v, wear)) {
      cleared++;
      state.events.push({time:state.time,type:"hit",actorId,position:[v.x,v.y,v.z],detail});
    }
  }
  if (cleared) s.lastClear = {time:state.time,count:cleared};
}

function resolveGun(state: SortieState, shot: ProjectileState) {
  const a = shot.previousPosition, b = shot.position;
  const contact = sceneContact(a,b,state.sortie.vehicles);
  if (!contact) return false;
  if (shot.ownerId !== state.aircraft[0]!.id) return true;
  const v = contact.prop;
  const position = a.clone().lerp(b,contact.fraction).toArray();
  const actorId = state.aircraft[0]!.id;
  state.events.push({time:state.time,type:v ? "hit" : "scene-impact",actorId,position,detail:"gun"});
  if (v && score(state, v, .25)) state.sortie.lastClear = {time:state.time,count:1};
  return true;
}

function resolveItem(state: SortieState, item: FlightItem) {
  const contact = sceneContact(item.previousPosition,item.position,state.sortie.vehicles);
  if (!contact) return false;
  const at = item.previousPosition.clone().lerp(item.position,contact.fraction);
  const entry = STORES[item.store];
  const actorId = state.aircraft[0]!.id;
  const position = at.toArray() as [number, number, number];
  if ((entry.kind === "bomb" || entry.kind === "guided") && item.age < entry.armingS) {
    state.events.push({time:state.time,type:"scene-impact",actorId,position,detail:`${entry.name} dud, not armed`});
    return true;
  }
  const radius = entry.kind === "bomb" || entry.kind === "guided" ? entry.lethalRadiusM : entry.kind === "rockets" ? entry.rocket.lethalRadiusM : 0;
  const name = entry.kind === "rockets" ? entry.rocket.name : entry.name;
  state.events.push({time:state.time,type:"detonation",actorId,position,detail:name,radiusM:radius});
  blast(state, at, radius, name, contact.prop);
  return true;
}

function release(state: SortieState, jet: AircraftState, store: StoreId) {
  const s = state.sortie;
  const entry = STORES[store];
  const taken = take(s.stores.inventory, store);
  if (!taken) return;
  const item = releaseItem(jet, ++s.shotSequence, store, taken.entry.station, taken.entry.count, taken.index);
  if (entry.kind === "guided" && s.stores.designation) {
    item.target = {
      position:new Vector3(...s.stores.designation),
      ...(s.stores.designationVehicle !== undefined ? { vehicle:s.stores.designationVehicle } : {}),
    };
    s.stores.designation = undefined;
    s.stores.designationVehicle = undefined;
  }
  s.items.push(item);
  state.events.push({type:"item-released",time:state.time,actorId:jet.id,detail:entry.name});
}

/** Where the flight path meets the ground, or failing that the ground under the nose. */
export function designationPoint(jet: AircraftState): Vector3 | undefined {
  const ray = jet.velocity.lengthSq() > 1 ? jet.velocity.clone().normalize() : bodyAxes(jet.orientation).nose;
  if (ray.y > -0.02) return undefined;
  const end = jet.position.clone().addScaledVector(ray, 30_000);
  const t = terrainEntry(jet.position, end);
  return t <= 1 ? jet.position.clone().lerp(end, t) : undefined;
}

function stepStores(state: SortieState, jet: AircraftState) {
  const s = state.sortie;
  const stores = s.stores;
  stores.rippleS = Math.max(0, stores.rippleS - dt);
  updateGuidedTarget(state,jet);
  const command = pollTrigger(stores, jet.controls.fire);
  if (!command || command.kind !== "store") return command?.kind === "gun";
  const entry = STORES[command.store];
  if (entry.kind === "rockets") {
    if (stores.rippleS <= 0) {
      release(state, jet, command.store);
      stores.rippleS = entry.rippleS;
    }
    return false;
  }
  if (entry.kind === "guided") {
    if (command.fresh) release(state,jet,command.store);
    return false;
  }
  if (entry.kind !== "bomb") return false;
  if (stores.mode === "ccip") {
    if (command.fresh) release(state, jet, command.store);
    return false;
  }
  if (!stores.designation) {
    if (command.fresh) {
      const point = designationPoint(jet);
      if (point) stores.designation = point.toArray() as [number, number, number];
    }
    return false;
  }
  const target = new Vector3(...stores.designation);
  const solution = solveRelease(jet.position, jet.velocity, { kind: "bomb", store: entry }, target);
  if (solution && solution.alongTrackM <= 0 && solution.alongTrackM > -150 && Math.abs(solution.crossTrackM) < 150) {
    release(state, jet, command.store);
    stores.designation = undefined;
    stores.waitForRelease = true;
  }
  return false;
}

const OPENS_FIRE = new Set<SimEventType>(["gun-fired", "item-released", "missile-launch"]);

/** The duel's air-to-air systems for every aircraft, with the pilot's gun on the stores trigger. */
function stepAirWeapons(state: SortieState, jet: AircraftState, trigger: boolean) {
  const s = state.sortie;
  const arms: Armament = {
    rng: new Random(s.randomState),
    missileRng: new Random(s.missileRandomState),
    nextRound: () => ++s.shotSequence,
    nextStore: () => ++s.shotSequence,
  };
  for (const aircraft of state.aircraft) {
    if (aircraft.alive) operateWeapons(state, aircraft, dt, arms, aircraft === jet ? trigger : aircraft.controls.fire);
  }
  flyWeapons(state, dt, arms, shot => resolveGun(state, shot));
  s.randomState = arms.rng.save();
  s.missileRandomState = arms.missileRng.save();
}

export function stepFlightItems(state: SortieState, jet: AircraftState) {
  const s = state.sortie;
  const events = state.events.length;
  const trigger = stepStores(state, jet);
  stepAirWeapons(state, jet, trigger);
  for (let i = events; i < state.events.length && !s.alarm; i++) {
    const event = state.events[i]!;
    if (event.actorId === jet.id && OPENS_FIRE.has(event.type)) s.alarm = true;
  }
  let kept = 0;
  for (const item of s.items) {
    item.previousPosition.copy(item.position);
    stepBody(item, falling(item), dt);
    guideItem(state,item,dt);
    const entry = STORES[item.store];
    const maxFlightS = entry.kind === "guided" ? entry.maxFlightS : 120;
    if (!resolveItem(state,item) && item.age < maxFlightS) s.items[kept++] = item;
  }
  s.items.length=kept;
}
