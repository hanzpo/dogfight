import { Vector3 } from "three";
import { bodyAxes } from "./rigid-body";
import { terrainEntry } from "./scene-contact";
import { currentStore } from "./loadout";
import { STORES, type GuidedStore } from "./weapons/catalog";
import type { FlightItem } from "./flight-items";
import type { AircraftState } from "./types";
import type { SortieState } from "./sortie";

const LOCK_RANGE_M = 15_000;
const HOLD_RANGE_M = 18_000;
const LOCK_CONE_COS = Math.cos(Math.PI / 3);

function selected(state: SortieState): GuidedStore | undefined {
  const id = currentStore(state.sortie.stores);
  const entry = id === "gun" ? undefined : STORES[id];
  return entry?.kind === "guided" ? entry : undefined;
}

function visible(jet: AircraftState, point: Vector3, range: number) {
  const line = point.clone().sub(jet.position);
  return line.length() <= range && line.normalize().dot(bodyAxes(jet.orientation).nose) >= LOCK_CONE_COS;
}

function groundPoint(jet: AircraftState) {
  const ray = jet.velocity.lengthSq() > 1 ? jet.velocity.clone().normalize() : bodyAxes(jet.orientation).nose;
  if (ray.y > -0.02) return undefined;
  const end = jet.position.clone().addScaledVector(ray, LOCK_RANGE_M);
  const t = terrainEntry(jet.position, end);
  if (t > 1) return undefined;
  const point = jet.position.clone().lerp(end, t);
  return point.distanceTo(jet.position) <= LOCK_RANGE_M ? point : undefined;
}

export function updateGuidedTarget(state: SortieState, jet: AircraftState): void {
  const stores = state.sortie.stores;
  const entry = selected(state);
  if (!entry) {
    stores.designationVehicle = undefined;
    return;
  }
  if (stores.safe) {
    stores.designation = undefined;
    stores.designationVehicle = undefined;
    return;
  }
  if (stores.designationVehicle !== undefined) {
    const vehicle = state.sortie.vehicles[stores.designationVehicle];
    if (vehicle && vehicle.cleared === undefined) {
      const point = new Vector3(vehicle.x, vehicle.y + 1, vehicle.z);
      if (visible(jet, point, HOLD_RANGE_M)) {
        stores.designation = point.toArray() as [number, number, number];
        return;
      }
    }
    stores.designationVehicle = undefined;
    stores.designation = undefined;
  }
  const focused = state.sortie.vehicles[state.sortie.focus];
  if (focused && focused.kind !== "Ring" && focused.cleared === undefined) {
    const point = new Vector3(focused.x, focused.y + 1, focused.z);
    if (visible(jet, point, LOCK_RANGE_M)) {
      stores.designation = point.toArray() as [number, number, number];
      stores.designationVehicle = state.sortie.focus;
      return;
    }
  }
  const point = entry.guidance === "laser" ? groundPoint(jet) : undefined;
  stores.designation = point?.toArray() as [number, number, number] | undefined;
  stores.designationVehicle = undefined;
}

export function guideItem(state: SortieState, item: FlightItem, dt: number): void {
  if (item.kind !== "guided" || !item.target) return;
  const entry = STORES[item.store];
  if (entry.kind !== "guided") return;
  const guided = entry as GuidedStore;
  if (item.target.vehicle !== undefined) {
    const vehicle = state.sortie.vehicles[item.target.vehicle];
    if (vehicle && vehicle.cleared === undefined) item.target.position.set(vehicle.x, vehicle.y + 1, vehicle.z);
  }
  const speed = item.velocity.length();
  if (speed < 1) return;
  const desired = item.target.position.clone().sub(item.position).normalize().multiplyScalar(speed);
  const steering = desired.sub(item.velocity).multiplyScalar(guided.powered ? 4 : 2.5);
  const maximum = guided.powered ? 110 : 32;
  if (steering.length() > maximum) steering.setLength(maximum);
  item.velocity.addScaledVector(steering, dt);
}
