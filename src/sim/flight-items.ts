import { Vector3 } from "three";
import { airframe, fromModel } from "./airframes";
import { GRAVITY_MPS2 } from "./atmosphere";
import { fireGun, stepProjectiles } from "./gun";
import { pollTrigger, type Payload } from "./loadout";
import { Random } from "./random";
import { aeroRatesToRotationVector } from "./rigid-body";
import { SORTIE_HZ } from "./runway";
import { sceneContact } from "./scene-contact";
import type { SortieState } from "./sortie";
import type { AircraftState } from "./types";

const dt = 1 / SORTIE_HZ;
export type ItemKind = Exclude<Payload,"empty">;
export interface MovingPoint {
  id: number;
  position: Vector3;
  previousPosition: Vector3;
  velocity: Vector3;
  age: number;
}

export interface FlightItem extends MovingPoint {
  kind: ItemKind;
}

export function copyItem<T extends Pick<FlightItem,"position" | "previousPosition" | "velocity">>(item: T): T {
  return {
    ...item, position:item.position.clone(), previousPosition:item.previousPosition.clone(), velocity:item.velocity.clone(),
  };
}

// A loose prop starts with the motion of its attachment point on the
// rotating model. Game items are cosmetics and score markers only.
export function releaseItem(jet: AircraftState, id:number, kind: ItemKind, slot: number): FlightItem {
  const frame = airframe(jet.airframe);
  const mount = frame.rails[slot];
  const [right,up,forward] = mount ? fromModel(frame,mount) : [0,0,0];
  const arm = new Vector3(-right,up,forward).applyQuaternion(jet.orientation);
  const rates = jet.angularVelocity;
  const spin = aeroRatesToRotationVector(rates.x,rates.y,rates.z).applyQuaternion(jet.orientation);
  const position = jet.position.clone().add(arm);
  const velocity = jet.velocity.clone().add(spin.cross(arm));
  if (kind === "rockets") velocity.add(new Vector3(0,0,240).applyQuaternion(jet.orientation));
  return {id,kind,position,previousPosition:position.clone(),velocity,age:0};
}

export function advanceItem(item: MovingPoint) {
  item.previousPosition.copy(item.position);
  item.position.addScaledVector(item.velocity,dt);
  item.position.y -= .5*GRAVITY_MPS2*dt*dt;
  item.velocity.y -= GRAVITY_MPS2*dt;
  item.age += dt;
}

// No objective id travels with the item. The earliest visible contact is
// authoritative, even if the user edits the map or looks elsewhere.
function resolveContact(state: SortieState, a:Vector3, b:Vector3, kind:ItemKind | "gun") {
  const s = state.sortie;
  const contact = sceneContact(a,b,s.vehicles);
  if (!contact) return false;
  const v = contact.prop;
  const position = a.clone().lerp(b,contact.fraction).toArray();
  const actorId = state.aircraft[0]!.id;
  state.events.push({time:state.time,type:v ? "hit" : "scene-impact",actorId,position,detail:kind});
  if (v) {
    if ("id" in v) {
      if (s.freeFlight) s.freeFlight.hits++;
    } else {
      // Several small contacts can accumulate on one game piece.
      v.wear = Math.min(1,(v.wear ?? 0) + (kind === "gun" ? .25 : 1));
      if (v.wear < 1) return true;
    }
    v.cleared = state.time;
    s.lastClear = {time:state.time,count:1};
  }
  return true;
}

export function stepFlightItems(state: SortieState, jet: AircraftState) {
  const s = state.sortie;
  const command=pollTrigger(s.stores,jet.controls.fire);
  const trigger=command?.kind === "gun";
  if (command && command.kind !== "gun") {
    s.items.push(releaseItem(jet,++s.shotSequence,command.kind,command.index));
    state.events.push({type:"item-released",time:state.time,actorId:jet.id,detail:command.kind});
  }
  if (trigger || jet.pendingShot || jet.gunSpin || state.projectiles.length) {
    const random = new Random(s.randomState);
    fireGun(state,jet,dt,random,() => ++s.shotSequence,trigger);
    stepProjectiles(state,dt,random,shot => resolveContact(state,shot.previousPosition,shot.position,"gun"));
    s.randomState = random.save();
  }
  let kept = 0;
  for (const item of s.items) {
    advanceItem(item);
    if (!resolveContact(state,item.previousPosition,item.position,item.kind) && item.age < 120) {
      s.items[kept++] = item;
    }
  }
  s.items.length=kept;
}
