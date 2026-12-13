import type * as THREE from "three";
import { LandingGear } from "./airfield";
import type { Undercarriage } from "../sim/landing-gear";
import type { AirframeId } from "../sim/airframes";

/** Another player's undercarriage, as they last reported it, and their hook. */
export type RemoteGear = Undercarriage & { hook?: number };

const mounted = new WeakMap<THREE.Object3D, LandingGear>();

export function mountRemoteGear(mesh: THREE.Object3D, id: AirframeId): void {
  const gear = new LandingGear(id);
  mesh.add(gear);
  mounted.set(mesh, gear);
}

export function poseRemoteGear(mesh: THREE.Object3D, gear: RemoteGear, wreck: boolean): void {
  mounted.get(mesh)?.update(gear, wreck ? mesh : undefined);
}
