import { Vector3 } from "three";
import { airframe, type Airframe, type BodyPoint } from "./airframes";
import { groundAt, paved } from "./airfield";
import type { Condition } from "./damage";
import type { GeometrySpec } from "./config";
import { detached, sectionAt } from "./structure";
import { GRAVITY_MPS2 } from "./atmosphere";
import { bodyAxes, type FlightEnvironment } from "./flight-model";
import { GEAR_LAYOUT, RETAINED_PROBES, STATIC_SAG, STRUT_TRAVEL, wheelCentre, wheelStations } from "./gear-geometry";
import { GEAR_TICKS, gearExtension, type Gear } from "./runway";
import { body } from "./rigid-body";
import { resolveContacts, type Contact } from "./wheel-contact";
import type { AircraftState } from "./types";

export interface Undercarriage extends Gear {
  compression: number[];
  rimSpeed: number[];
  wheelAngle: number[];
  steering: number;
  /** With no manual selection use the gear handle as the pilot assist. */
  flapCommand?: number;
  weightOnWheels: boolean;
  contactFailure?: "terrain" | "wheels" | "hard" | "strike";
}

const DAMPING_RATIO = .78;

export function createUndercarriage(): Undercarriage {
  return {
    gearTicks: GEAR_TICKS, gearDown: true, weightOnWheels: true,
    compression: [STATIC_SAG, STATIC_SAG, STATIC_SAG],
    rimSpeed: [0, 0, 0], wheelAngle: [0, 0, 0], steering: 0,
  };
}

// Natural spring length and stiffness stay fixed as fuel burns. The static
// load sets the design sag. The damper can resist extension but never pull
// the wheel down against the runway.
export function strutForce(compression: number, extensionRate: number, designMass: number) {
  const k = designMass * GRAVITY_MPS2 / STATIC_SAG;
  const c = 2 * DAMPING_RATIO * Math.sqrt(k * designMass);
  return Math.max(0, k * compression - c * extensionRate);
}

// Only wing and tail loss change the live collision hull. Compute the
// filtered set at most once for each of the seven damaged configurations.
const damagedProbes = new WeakMap<Airframe, Map<number,BodyPoint[]>>();
export function contactProbes(frame: Airframe, damage: AircraftState["damage"]) {
  const s = damage.subsystems;
  const mask = (s["left-wing"] === 0 ? 1 : 0) | (s["right-wing"] === 0 ? 2 : 0) | (s.tail === 0 ? 4 : 0);
  const probes = GEAR_LAYOUT[frame.id].probes;
  if (!mask) return probes;
  let cache = damagedProbes.get(frame);
  if (!cache) damagedProbes.set(frame,cache = new Map());
  let retained = cache.get(mask);
  if (!retained) {
    const health: Condition = [s["left-wing"],s["right-wing"],s.tail,1,1,1,0,0];
    retained = probes.filter(([right,y,z]) => !detached(sectionAt(frame,{x:-right,y,z}),health))
      .concat(RETAINED_PROBES[frame.id]);
    cache.set(mask,retained);
  }
  return retained;
}

// Look for contact only on the parts still attached. The same probes
// are used for a piloted landing and for a disabled aircraft in flight.
export function hullContact(
  jet: AircraftState, axes: ReturnType<typeof bodyAxes>, floor: (x: number,z: number) => number,
) {
  const frame = airframe(jet.airframe);
  const point = new Vector3();
  for (const probe of contactProbes(frame,jet.damage)) {
    const [right,up,forward] = probe;
    point.copy(jet.position).addScaledVector(axes.right,right)
      .addScaledVector(axes.up,up).addScaledVector(axes.nose,forward);
    const ground = floor(point.x,point.z);
    if (point.y <= ground) return {probe,ground};
  }
}

/** Finite, paved surfaces can move independently of the terrain.
 * Sampling at the centre of mass alone misses both deck edges and pitch. */
export interface MovingSurface {
  readonly normal: Vector3;
  heightAt(x: number, z: number): number | undefined;
  velocityAt(point: Vector3): Vector3;
  wingOverlap?(point:Vector3, axes:ReturnType<typeof bodyAxes>, geometry:GeometrySpec):
    { fraction:number; clearanceM:number; centroid:Vector3 } | undefined;
}

export function groundEnvironment(
  jet: AircraftState, gear: Undercarriage, brake: boolean, surface?: MovingSurface,
): FlightEnvironment {
  const {x, y, z} = jet.position;
  const surfaceHeight = surface?.heightAt(x,z);
  const groundHeightM = surfaceHeight ?? groundAt(x,z);
  const extension = gearExtension(gear);
  const frame = airframe(jet.airframe);
  const {geometry, mass} = frame;
  const env: FlightEnvironment = {
    groundHeightM, weightOnWheels: false, gearFraction:extension,
    flapCommand: gear.flapCommand ?? (gear.gearDown ? 1 : 0),
    mainWheelSpeedMps: Math.min(...wheelStations(jet.airframe).flatMap((wheel,i) =>
      wheel.steerable ? [] : [Math.abs(gear.rimSpeed[i] ?? 0)])),
  };
  gear.compression.fill(0);
  gear.weightOnWheels = false;
  gear.steering = 0;
  if (!surface && y - groundHeightM > geometry.lengthM) return env;
  const axes = bodyAxes(jet.orientation);
  const patch = surface?.wingOverlap?.(jet.position,axes,geometry);
  if (surface && (surfaceHeight !== undefined || patch)) {
    env.groundSinkMps = surface.velocityAt(jet.position).sub(jet.velocity).dot(surface.normal);
    if (patch) env.partialGround = {...patch, terrainClearanceM:y-groundAt(x,z)};
  }
  const collision = hullContact(jet, axes, surface
    ? (x,z) => surface.heightAt(x,z) ?? groundAt(x,z)
    : groundAt);
  if (collision) {
    // A wing or tail can strike even with the wheels still retracting.
    const {probe,ground} = collision;
    const belly = Math.abs(probe[0]) < geometry.wingSpanM * .2 &&
      Math.abs(probe[2]) < geometry.lengthM * .32 && probe[1] < 0;
    gear.contactFailure = ground <= 0 ? "terrain" : extension < 1 && belly ? "wheels" : "strike";
    return env;
  }
  if (extension === 0) return env;

  const designMass = mass.emptyKg + mass.internalFuelKg * mass.startFuelFraction;
  const point = new Vector3();
  const contacts: Contact[] = [];
  const slope = { dx: 0, dz: 0 };
  for (const [index, wheel] of wheelStations(jet.airframe).entries()) {
    const {radius, share} = wheel;
    const {right, forward, down} = wheelCentre(wheel, extension, 0);
    point.copy(jet.position).addScaledVector(axes.right,right)
      .addScaledVector(axes.up,-down).addScaledVector(axes.nose,forward);
    const height = surface?.heightAt(point.x,point.z);
    const moving = height !== undefined ? surface : undefined;
    const ground = height ?? groundAt(point.x, point.z, slope);
    const normal = moving?.normal ?? new Vector3(-slope.dx, 1, -slope.dz).normalize();
    const penetration = radius - (point.y - ground) * normal.y;
    if (penetration <= 0) continue;

    const projection = axes.up.dot(normal);
    if (ground <= 0 || projection <= 0 || extension < 1 || penetration > STRUT_TRAVEL * projection) {
      gear.contactFailure = ground <= 0 ? "terrain" : projection <= 0 ? "strike" : extension < 1 ? "wheels" : "hard";
      return env;
    }
    const compression = penetration / projection;
    // The damper can unload before the strut has finished extending.
    // The gear interlock follows actual travel until the tyre separates.
    env.weightOnWheels = gear.weightOnWheels = true;
    env.compressedLegs = (env.compressedLegs ?? 0) + 1;
    if (!wheel.steerable) env.mainLegs = (env.mainLegs ?? 0) + 1;
    gear.compression[index] = compression;
    if (wheel.steerable) {
      env.noseCompressed = true;
      gear.steering = -.41 * jet.controls.yaw;
    }
    const n = body(normal, axes);
    const arm = new Vector3(forward, right, down - compression).addScaledVector(n, -radius);
    const groundVelocity = moving?.velocityAt(point.addScaledVector(axes.up,compression).addScaledVector(normal,-radius));
    const speed = jet.velocity.dot(normal) + jet.angularVelocity.dot(arm.clone().cross(n))
      - (groundVelocity?.dot(normal) ?? 0);
    const load = strutForce(compression, speed / projection, designMass * share) / projection;
    if (load > 0) contacts.push({
      ...wheel, index, arm, normal, load, groundVelocity, paved: !!moving || paved(point.x, point.z),
    });
  }
  if (contacts.length) {
    env.contact = (dt, tensor) => resolveContacts(
      jet, axes, tensor, contacts, gear.rimSpeed, gear.steering, brake, dt,
    );
  }
  return env;
}

export function advanceWheels(jet: AircraftState, gear: Undercarriage, brake: boolean, dt: number) {
  for (const [i, wheel] of wheelStations(jet.airframe).entries()) {
    if (!gear.compression[i]) {
      // Coast after liftoff. A braked wheel loses spin faster.
      gear.rimSpeed[i]! *= Math.exp(-dt * (brake && !wheel.steerable ? 6 : .14));
    }
    gear.wheelAngle[i] = (gear.wheelAngle[i]! + gear.rimSpeed[i]! * dt / wheel.radius) % (Math.PI * 2);
  }
}
