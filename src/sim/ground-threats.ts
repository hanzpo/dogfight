import { Vector3 } from "three";
import { missileSpec, type MissileId } from "./airframes";
import { infraredIntensity, seekerSignal } from "./missile";
import type { SortieState, RoadVehicle } from "./sortie";
import type { AircraftState, MatchState, Team } from "./types";

const AAA_RANGE_M = 4_000;
const AAA_MPS = 1_000;
const IR_RANGE_M = 6_000;
const RADAR_RANGE_M = 18_000;
const RWR_RANGE_M = 25_000;

function owner(state: SortieState, vehicle: RoadVehicle, index: number) {
  const team: Team = state.aircraft[0]!.team === "blue" ? "red" : "blue";
  return `ground-${team}-${vehicle.unit ?? "vehicle"}-${index}`;
}

function active(state: SortieState, vehicle: RoadVehicle): boolean {
  return !!state.sortie.scenario && !state.sortie.scenario.result && !vehicle.passive && vehicle.cleared === undefined;
}

function aimPoint(from: Vector3, target: AircraftState, speed: number) {
  let seconds = from.distanceTo(target.position) / speed;
  for (let i=0; i<3; i++) {
    seconds = target.position.clone().addScaledVector(target.velocity,seconds).distanceTo(from) / speed;
  }
  return target.position.clone().addScaledVector(target.velocity,seconds);
}

function fireGun(state: SortieState, vehicle: RoadVehicle, index: number, target: AircraftState) {
  const position = new Vector3(vehicle.x,vehicle.y+3,vehicle.z);
  const direction = aimPoint(position,target,AAA_MPS).sub(position).normalize();
  state.projectiles.push({
    id:++state.sortie.shotSequence,
    ownerId:owner(state,vehicle,index),
    position:position.clone(),
    previousPosition:position.clone(),
    velocity:direction.multiplyScalar(AAA_MPS),
    age:0,
  });
  state.events.push({
    time:state.time,
    type:"gun-fired",
    actorId:owner(state,vehicle,index),
    targetId:target.id,
    detail:"ZSU-23-4",
    position:position.toArray() as [number,number,number],
  });
}

function launch(state: SortieState, vehicle: RoadVehicle, index: number, target: AircraftState, kind: MissileId, name: string) {
  const spec = missileSpec(kind);
  const position = new Vector3(vehicle.x,vehicle.y+4,vehicle.z);
  const direction = aimPoint(position,target,Math.max(500,target.velocity.length())).sub(position).normalize();
  const actorId = owner(state,vehicle,index);
  state.missiles.push({
    id:++state.sortie.shotSequence,
    kind,
    name,
    ownerId:actorId,
    position:position.clone(),
    previousPosition:position.clone(),
    velocity:direction.multiplyScalar(Math.max(250,target.velocity.length())),
    age:0,
    motorRemainingS:spec.burnS,
    massKg:spec.launchMassKg,
    track:{kind:"aircraft",id:target.id},
    flaresSeen:[],
    chaffSeen:[],
    ...(kind === "aim120c" ? { active:true } : {}),
  });
  state.events.push({
    time:state.time,
    type:"missile-launch",
    actorId,
    targetId:target.id,
    detail:`${name}, ground launch`,
    position:position.toArray() as [number,number,number],
  });
}

export function stepGroundThreats(state: SortieState, dt: number) {
  const jet = state.aircraft[0]!;
  if (!jet.alive || state.sortie.phase !== "flight" || jet.heightAboveGroundM < 25) return;
  state.sortie.vehicles.forEach((vehicle,index) => {
    if ("id" in vehicle || !active(state,vehicle)) return;
    vehicle.threatCooldownS = Math.max(0,(vehicle.threatCooldownS ?? index * .17) - dt);
    if (vehicle.threatCooldownS > 0) return;
    const from = new Vector3(vehicle.x,vehicle.y+3,vehicle.z);
    const range = from.distanceTo(jet.position);
    if (vehicle.kind === "AAA" && range <= AAA_RANGE_M) {
      fireGun(state,vehicle,index,jet);
      vehicle.threatCooldownS = .12;
    } else if (vehicle.kind === "MANPADS" && range <= IR_RANGE_M) {
      const signal = seekerSignal(infraredIntensity(jet,from),range,missileSpec("aim9p"));
      if (signal < 1) return;
      launch(state,vehicle,index,jet,"aim9p","9K31 Strela-1");
      vehicle.threatCooldownS = 8;
    } else if (vehicle.kind === "SAM" && range <= RADAR_RANGE_M) {
      launch(state,vehicle,index,jet,"aim120c","2K12 Kub");
      vehicle.threatCooldownS = 12;
    }
  });
}

export function groundRadarEmitters(state: MatchState, ownId: string) {
  const own = state.aircraft.find(jet => jet.id === ownId);
  if (!own?.alive || !state.sortie) return [];
  const sortie = state as SortieState;
  const emitters: Array<{ sourceId: string; position: Vector3; label: string }> = [];
  state.sortie.vehicles.forEach((vehicle,index) => {
    if ("id" in vehicle || vehicle.kind !== "SAM" || !active(sortie,vehicle)) return;
    const position = new Vector3(vehicle.x,vehicle.y+4,vehicle.z);
    if (position.distanceTo(own.position) > RWR_RANGE_M) return;
    emitters.push({ sourceId:owner(sortie,vehicle,index), position, label:"SA-6" });
  });
  return emitters;
}
