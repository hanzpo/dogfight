import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { clamp, radians } from "../math";
import { terrainHeight } from "../sim/terrain";
import type { ViewerAircraft } from "./types";
import { airframe, fromModel } from "../sim/airframes";
import { GEAR_LAYOUT } from "../sim/gear-geometry";
import { vehicleCentre, vehicleOrientation, VEHICLES, type GroundVehicle } from "../sim/ground-vehicle";

export type ViewMode = "free" | "chase" | "track" | "arena" | "cockpit";

/**
 * Measure once on the neutral airframe, before attaching gear and wing
 * details. Rebuilding a world-aligned box during a turn shifts its centre
 * as different parts of the silhouette become the outermost points.
 */
export function mountCameraTarget(aircraft: THREE.Object3D) {
  const point = new THREE.Vector3();
  const local = new THREE.Box3().setFromObject(aircraft).getCenter(new THREE.Vector3());
  aircraft.worldToLocal(local);
  return () => aircraft.localToWorld(point.copy(local));
}

const AUTOMATIC_VIEWS: readonly ViewMode[] = ["chase", "track", "arena", "cockpit"];

const BODY_FORWARD = new THREE.Vector3(0, 0, 1);
const BODY_UP = new THREE.Vector3(0, 1, 0);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** three cameras look down -z, the aircraft's nose is +z, so turn them around. */
const NOSE_FORWARD = new THREE.Quaternion().setFromAxisAngle(BODY_UP, Math.PI);

const ORBIT_RADIANS_PER_PIXEL = 0.005;

/** How far in and out a self-placing view may be pushed, against its natural framing. */
const MIN_FRAMING = 0.35;
const MAX_FRAMING = 4;
/** The cockpit zooms by field of view, because the pilot's eye cannot move. */
const COCKPIT_MIN_FOV = 18;
const COCKPIT_MAX_FOV = 75;

const CHASE_DISTANCE_M = 62;
// Leave the centre line clear above the fin on final approach. The rise
// and aim move together, preserving the slope of the view to the runway.
const CHASE_RISE = 0.22;
const CHASE_AIM_ABOVE = 0.07;
// Keep the lower 28% clear for the touch controls and readouts.
const CHASE_BOTTOM_NDC = .44;

const TRACK_LIFT = 0.1;
const TRACK_NEAR_M = 46;
const TRACK_PER_METRE = 0.05;
const TRACK_MAX_M = 200;

const ARENA_ELEVATION_DEG = 26;
const ARENA_GROUND_CLEARANCE_M = 60;
/** How far off centre the arena camera may look and still hold what it sees in frame. */
const ARENA_FRAMED = 0.55;
const ARENA_MIN_M = 200;
/**
 * Past this the bandit is allowed out of frame. "Both in shot" and "you can see
 * them" stop being the same request beyond a kilometre: framing a five-kilometre
 * split puts two aeroplanes on screen as two pixels.
 */
const ARENA_MAX_M = 1_100;

/** How fast each view settles into a new offset, per second. */
const CHASE_EASE = 6;
const ARENA_EASE = 1.6;

export class CameraDirector {
  private view: ViewMode = "free";
  private inspecting = false;
  private mouseSteering = false;
  /** How far off the automatic views stand, as a multiple of their natural framing. */
  private framing = 1;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private lastFrameMs = 0;
  private placed = false;
  private readonly offset = new THREE.Vector3();
  private lookYaw = 0;
  private lookPitch = 0;

  /** The field of view the cockpit zooms away from and back to. */
  private readonly baseFov: number;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly controls: OrbitControls,
    private readonly floor = terrainHeight,
  ) {
    this.baseFov = camera.fov;
    this.applyControlAvailability();
  }

  get mode(): ViewMode {
    return this.view;
  }

  get automatic(): boolean {
    return AUTOMATIC_VIEWS.includes(this.view);
  }

  setView(view: ViewMode): void {
    if (view === this.view) return;
    this.view = view;
    this.resetView();
    this.applyControlAvailability();
  }

  resetView(): void {
    this.framing = 1;
    this.setFov(this.baseFov);
    this.reset();
  }

  setViewport(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  setMouseSteering(steering: boolean): void {
    if (this.mouseSteering === steering) return;
    this.mouseSteering = steering;
    this.applyControlAvailability();
  }

  reset(): void {
    this.placed = false;
    this.holdLook(false);
  }

  // Apply head movement after camera placement. Never feed it back into
  // the chase smoothing offset, the aircraft, or the selected field of view.
  holdLook(held: boolean, dx = 0, dy = 0): void {
    if (!held || this.inspecting) {
      this.lookYaw = this.lookPitch = 0;
      return;
    }
    if (!this.automatic) {
      if (dx || dy) this.orbitBy(dx, dy);
      return;
    }
    this.lookYaw = (this.lookYaw - dx * ORBIT_RADIANS_PER_PIXEL) % (2 * Math.PI);
    this.lookPitch = clamp(this.lookPitch - dy * ORBIT_RADIANS_PER_PIXEL, -1.45, 1.45);
  }

  private lookAround(centre: THREE.Vector3): void {
    if (!this.lookYaw && !this.lookPitch) return;
    if (this.view === "cockpit") {
      this.camera.rotateY(this.lookYaw).rotateX(this.lookPitch);
      return;
    }
    const offset = this.camera.position.clone().sub(centre);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const startPhi = spherical.phi;
    spherical.theta += this.lookYaw;
    spherical.phi = clamp(spherical.phi + this.lookPitch, .04, Math.PI - .04);
    this.camera.position.copy(offset.setFromSpherical(spherical)).add(centre);
    const eye = this.camera.position;
    eye.y = Math.max(eye.y, this.floor(eye.x, eye.z) + 1);
    const phi = spherical.setFromVector3(offset.copy(eye).sub(centre)).phi;
    // Independent axes keep the horizon upright when looking directly back.
    this.camera.rotateOnWorldAxis(WORLD_UP, this.lookYaw).rotateX(phi - startPhi);
  }

  private applyControlAvailability(): void {
    this.controls.enabled = this.inspecting || (!this.automatic && !this.mouseSteering);
  }

  // Only the look gesture can orbit the camera while the mouse steers.
  orbitBy(deltaXPixels: number, deltaYPixels: number): void {
    if (this.automatic && !this.inspecting) return;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta -= deltaXPixels * ORBIT_RADIANS_PER_PIXEL;
    spherical.phi = clamp(
      spherical.phi - deltaYPixels * ORBIT_RADIANS_PER_PIXEL,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle,
    );
    this.camera.position.copy(this.controls.target).add(offset.setFromSpherical(spherical));
    this.camera.lookAt(this.controls.target);
  }

  /**
   * The wheel, in whatever view is current.
   *
   * There is no one thing zooming means. From the cockpit the eye cannot move,
   * so it narrows the field of view, the way a pilot looking harder at a speck
   * does not lean forward. Everywhere else the camera itself moves: a view that
   * places itself changes how far off it stands, and the free view dollies.
   */
  zoomBy(factor: number): void {
    if (this.view === "cockpit" && !this.inspecting) {
      this.setFov(clamp(this.camera.fov * factor, COCKPIT_MIN_FOV, COCKPIT_MAX_FOV));
      return;
    }
    if (this.automatic && !this.inspecting) {
      this.framing = clamp(this.framing * factor, MIN_FRAMING, MAX_FRAMING);
      return;
    }
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(offset.setLength(distance));
  }

  private setFov(fov: number): void {
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  // Keep a world-stable eye as the fuselage tumbles. Dragging and pinching
  // can inspect the wreck even when the pilot was in cockpit view.
  inspectWreck(follow: ViewerAircraft, centre: THREE.Vector3, floor: (x: number,z: number) => number) {
    if (!this.inspecting) {
      this.inspecting = true;
      this.setFov(this.baseFov);
      this.controls.enabled = true;
      this.controls.enableZoom = true;
      const offset = new THREE.Vector3().fromArray(follow.velocity ?? [0,0,0]).negate();
      offset.y = 0;
      if (offset.lengthSq() < 1) offset.set(0,0,1);
      offset.normalize().applyAxisAngle(WORLD_UP,.64);
      offset.y = .35;
      const distance = airframe(follow.airframe).geometry.lengthM * 1.95 / Math.min(1, this.camera.aspect);
      this.camera.position.copy(centre).addScaledVector(offset,distance);
      this.camera.up.copy(WORLD_UP);
    } else {
      this.camera.position.sub(this.controls.target).add(centre);
    }
    this.controls.target.copy(centre);
    this.controls.update();
    const eye = this.camera.position;
    eye.y = Math.max(eye.y,floor(eye.x,eye.z)+1.5);
    this.camera.lookAt(centre);
  }

  stopInspecting() {
    if (!this.inspecting) return;
    this.inspecting = false;
    this.controls.enableZoom = false;
    this.applyControlAvailability();
    this.reset();
  }

  /** Returns true when the followed aircraft must not be drawn, which is only the cockpit. */
  update(follow: ViewerAircraft, centre: THREE.Vector3, bandit: THREE.Vector3 | undefined): boolean {
    switch (this.view) {
      case "cockpit":
        this.placeCockpit(follow);
        this.lookAround(centre);
        return true;
      case "chase":
        this.placeChase(follow, centre);
        break;
      case "track":
        if (bandit) this.placeTrack(centre, bandit);
        else this.placeChase(follow, centre);
        break;
      case "arena":
        if (bandit) this.placeArena(centre, bandit);
        else this.placeChase(follow, centre);
        break;
      default:
        this.placeFree(follow, centre);
        this.controls.update();
        return false;
    }
    this.lookAround(centre);
    return false;
  }

  /** Follows a driven vehicle: behind it in every placed view, from the driver's seat in the cockpit. */
  drive(vehicle: GroundVehicle): boolean {
    const spec = VEHICLES[vehicle.kind];
    const ground = vehicleCentre(vehicle);
    const orientation = vehicleOrientation(vehicle);
    if (this.view === "cockpit") {
      const [left, up, ahead] = spec.eyeM;
      this.camera.position.set(left, up, ahead).applyQuaternion(orientation).add(ground);
      this.camera.quaternion.copy(orientation).multiply(NOSE_FORWARD);
      this.placed = false;
      this.lookAround(this.camera.position);
      return true;
    }
    const centre = new THREE.Vector3(ground.x, ground.y + spec.heightM * .5, ground.z);
    if (this.view === "free") {
      this.placeFree({ id: "drive", team: "blue", position: centre.toArray(), orientation: orientation.toArray() as [number, number, number, number], alive: true }, centre);
      this.controls.update();
      return false;
    }
    const distance = (spec.lengthM * 1.15 + 6) * this.framing;
    const behind = new THREE.Vector3(-Math.sin(vehicle.heading), 0, -Math.cos(vehicle.heading));
    this.place(
      centre,
      behind.multiplyScalar(distance).addScaledVector(WORLD_UP, distance * .3 + spec.heightM * .4),
      centre.clone().addScaledVector(WORLD_UP, spec.heightM * .3),
      CHASE_EASE,
    );
    this.lookAround(centre);
    return false;
  }

  /**
   * Places the camera at an offset from something, easing the offset.
   *
   * The offset is what is smoothed, not the world position. Smoothing the
   * position makes the camera lag by speed divided by the rate -- forty metres
   * at a quarter of a kilometre a second -- so the faster the aircraft flies the
   * further away it appears. Easing the offset leaves translation exact and
   * smooths only the direction the camera stands in.
   */
  private place(anchor: THREE.Vector3, offset: THREE.Vector3, lookAt: THREE.Vector3, perSecond: number): void {
    const now = performance.now();
    const elapsedS = this.lastFrameMs > 0 ? Math.min((now - this.lastFrameMs) / 1000, 0.1) : 0;
    this.lastFrameMs = now;

    if (!this.placed || !Number.isFinite(perSecond)) {
      this.offset.copy(offset);
      this.placed = true;
    } else {
      this.offset.lerp(offset, 1 - Math.exp(-perSecond * elapsedS));
    }

    this.camera.position.copy(anchor).add(this.offset);
    this.camera.up.copy(WORLD_UP);
    this.camera.lookAt(lookAt);
    this.controls.target.copy(lookAt);
  }

  // Use the same lens for every jet. Fit wings to the short side so a
  // portrait phone keeps room at the tips and a wide display retains a
  // readable silhouette. A little extra height helps on short screens.
  private chaseDistance(aircraft: ViewerAircraft, centre: THREE.Vector3, orientation: THREE.Quaternion): number {
    const width = this.viewportWidth, height = this.viewportHeight;
    if (!width || !height) return CHASE_DISTANCE_M * this.framing;
    const frame = airframe(aircraft.airframe);
    const {wingSpanM, lengthM} = frame.geometry;
    const short = (1 - THREE.MathUtils.smoothstep(height, 430, 720)) *
      THREE.MathUtils.smoothstep(width / height, 1.5, 2.15);
    const span = Math.min(width * .38, height * (.265 + .08 * short));
    const tanHalfFov = Math.tan(radians(this.baseFov) / 2);
    const focalPx = height / (2 * tanHalfFov);
    // Swept tips sit slightly closer to the eye than the model centre.
    let base = wingSpanM * focalPx / span + lengthM * .065;

    // A long low tail can cross the bottom margin before the wings reach
    // their target span. Fit the neutral hull to that ray in the side view.
    // At distance D its height at z is D * (rise - slope) - z * slope.
    const tilt = CHASE_RISE - CHASE_AIM_ABOVE;
    const margin = CHASE_BOTTOM_NDC * tanHalfFov;
    const slope = (tilt + margin) / (1 - tilt * margin);
    if (slope > CHASE_RISE) {
      const offset = new THREE.Vector3(...aircraft.position).sub(centre).applyQuaternion(orientation.clone().invert());
      // Contact probes approximate the exported silhouette to 5 cm in every direction.
      const pad = .05 * Math.hypot(1, slope);
      for (const [,y,z] of GEAR_LAYOUT[frame.id].probes) {
        const drop = pad - (y + offset.y) - slope * (z + offset.z);
        base = Math.max(base, drop / (slope - CHASE_RISE));
      }
    }
    if (this.framing >= 1) return base * this.framing;
    const nearest = Math.max(base * MIN_FRAMING, lengthM * .93);
    return THREE.MathUtils.lerp(nearest, base, (this.framing - MIN_FRAMING) / (1 - MIN_FRAMING));
  }

  /** Near the vertical, heading means nothing, so "behind" blends to the body's own up. */
  private placeChase(aircraft: ViewerAircraft, centre: THREE.Vector3): void {
    const orientation = new THREE.Quaternion().fromArray(aircraft.orientation);
    const forward = BODY_FORWARD.clone().applyQuaternion(orientation);
    const vertical = clamp((Math.abs(forward.y) - 0.7) / 0.25, 0, 1);
    const up = WORLD_UP.clone().lerp(BODY_UP.clone().applyQuaternion(orientation), vertical).normalize();

    const distance = this.chaseDistance(aircraft, centre, orientation);
    this.place(
      centre,
      forward.clone().multiplyScalar(-distance).addScaledVector(up, distance * CHASE_RISE),
      centre.clone().addScaledVector(up, distance * CHASE_AIM_ABOVE),
      CHASE_EASE,
    );
  }

  /** Placed exactly, not eased: a camera that lags a turn is no longer on the line. */
  private placeTrack(centre: THREE.Vector3, bandit: THREE.Vector3): void {
    const axis = centre.clone().sub(bandit);
    const separation = axis.length();
    axis.normalize();
    if (separation < 1) axis.set(0, 0, -1);

    const distance = Math.min(TRACK_NEAR_M + separation * TRACK_PER_METRE, TRACK_MAX_M) * this.framing;
    const lift = new THREE.Vector3().crossVectors(axis, WORLD_UP).cross(axis);
    if (lift.lengthSq() < 1e-6) lift.copy(BODY_UP);
    lift.normalize();

    this.place(
      centre,
      axis.clone().multiplyScalar(distance).addScaledVector(lift, distance * TRACK_LIFT),
      bandit,
      Number.POSITIVE_INFINITY,
    );
  }

  /**
   * `framed` is how far off centre this camera may look and still hold what it
   * sees in frame, so it aims at the midpoint while the midpoint is within that
   * reach, and otherwise slides back along the line until the followed aircraft
   * is.
   */
  private placeArena(centre: THREE.Vector3, bandit: THREE.Vector3): void {
    const midpoint = centre.clone().add(bandit).multiplyScalar(0.5);
    const separation = centre.distanceTo(bandit);

    const framed = Math.tan(radians(this.camera.fov) / 2) * ARENA_FRAMED;
    const distance = clamp(separation / 2 / framed, ARENA_MIN_M, ARENA_MAX_M) * this.framing;
    const lookAt = centre.clone().add(midpoint.clone().sub(centre).clampLength(0, distance * framed));

    const broadside = new THREE.Vector3(bandit.z - centre.z, 0, centre.x - bandit.x);
    if (broadside.lengthSq() < 1e-6) broadside.set(1, 0, 0);
    broadside.normalize();

    const elevation = radians(ARENA_ELEVATION_DEG);
    const offset = broadside
      .clone()
      .multiplyScalar(distance * Math.cos(elevation))
      .addScaledVector(WORLD_UP, distance * Math.sin(elevation));
    const floor = terrainHeight(lookAt.x + offset.x, lookAt.z + offset.z) + ARENA_GROUND_CLEARANCE_M;
    offset.y = Math.max(offset.y, floor - lookAt.y);

    this.place(lookAt, offset, lookAt, ARENA_EASE);
  }

  private placeCockpit(aircraft: ViewerAircraft): void {
    const orientation = new THREE.Quaternion().fromArray(aircraft.orientation);
    // The pilot's eye in body axes, up out of the seat and forward under the canopy.
    const frame = airframe(aircraft.airframe);
    const [right, up, nose] = fromModel(frame, frame.cockpitEye);
    this.camera.position
      .set(-right, up, nose)
      .applyQuaternion(orientation)
      .add(new THREE.Vector3().fromArray(aircraft.position));
    this.camera.quaternion.copy(orientation).multiply(NOSE_FORWARD);
    this.placed = false;
  }

  private placeFree(aircraft: ViewerAircraft, centre: THREE.Vector3): void {
    if (!this.placed) {
      const orientation = new THREE.Quaternion().fromArray(aircraft.orientation);
      this.camera.position.copy(centre).add(new THREE.Vector3(18, 8, -32).applyQuaternion(orientation));
      this.camera.up.copy(WORLD_UP);
      this.placed = true;
    } else {
      this.camera.position.add(centre.clone().sub(this.controls.target));
    }
    this.controls.target.copy(centre);
  }
}

