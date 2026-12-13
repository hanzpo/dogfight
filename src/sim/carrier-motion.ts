import { Euler, Quaternion, Vector3 } from "three";
import { radians } from "../math";
import { DECK_BOUNDS, DECK_HEIGHT, DECK_OUTLINE } from "./carrier-layout";

/** A continuous racetrack in the western bay. The turns have zero
 * curvature at the joins, so the stern doesn't jump sideways when the
 * ship begins or ends a turn. The first leg is southbound. */
const X = -17_700;
const RADIUS = 3_000;
const NORTH = -8_500;
const SOUTH = 1_900;
const INITIAL_Z = -6_000;
const LEG = SOUTH - NORTH;
const TURN = 1.5 * RADIUS;
const HALF = LEG + Math.PI * TURN;
export const SHIP_SPEED = 12.5;
export const CIRCUIT_SECONDS = 2 * HALF / SHIP_SPEED;

export function shipTrack(time: number) {
  const t = ((INITIAL_Z - NORTH + SHIP_SPEED*time) % (2*HALF) + 2*HALF) % (2*HALF);
  const direction = t < HALF ? 1 : -1;
  const u = t % HALF;
  if (u <= LEG) {
    return {
      x: X - direction * RADIUS, z: direction === 1 ? NORTH + u : SOUTH - u,
      vx: 0, vz: direction * SHIP_SPEED, yaw: direction === 1 ? 0 : Math.PI, turnRate: 0,
    };
  }
  // x' = 1.5 R sin³(a), z' = 1.5 R cos(a). Differentiate atan2(x', z')
  // for the instantaneous angular velocity of the rotating deck.
  const a = (u - LEG) / TURN;
  const s = Math.sin(a), c = Math.cos(a);
  const side = s*s*s;
  return {
    x: X - direction * RADIUS * (1.5*c - .5*c*c*c),
    z: (direction === 1 ? SOUTH : NORTH) + direction * TURN * s,
    vx: direction * SHIP_SPEED * side,
    vz: direction * SHIP_SPEED * c,
    yaw: Math.atan2(direction * side, direction * c),
    turnRate: SHIP_SPEED / TURN * (3*s*s*c*c + side*s) / (side*side + c*c),
  };
}

export function onDeck(x: number, z: number) {
  if (x < DECK_BOUNDS.starboard || x > DECK_BOUNDS.port ||
      z < DECK_BOUNDS.stern || z > DECK_BOUNDS.bow) return false;
  let inside = false;
  let [x0,z0] = DECK_OUTLINE[DECK_OUTLINE.length-1]!;
  for (const [x1,z1] of DECK_OUTLINE) {
    if ((z1 > z) !== (z0 > z) && x < (x0 - x1) * (z - z1) / (z0 - z1) + x1) inside = !inside;
    x0 = x1;
    z0 = z1;
  }
  return inside;
}

const HEAVE = 2*Math.PI / 10;
const PITCH = 2*Math.PI / 12;
const ROLL = 2*Math.PI / 15;
const PITCH_AMPLITUDE = radians(.17);
const ROLL_AMPLITUDE = radians(.56);

/** A prescribed moving rigid surface, derived from simulation time only.
 * Velocities include rotation about the hull, even on the straight legs. */
export class CarrierDeck {
  readonly origin: Vector3;
  readonly velocity: Vector3;
  readonly omega: Vector3;
  readonly orientation: Quaternion;
  readonly inverse: Quaternion;
  readonly normal: Vector3;
  readonly yaw: number;
  constructor(time: number, track = shipTrack(time)) {
    const {x,z,vx,vz,yaw,turnRate} = track;
    this.yaw = yaw;
    const heave = .24 * Math.sin(HEAVE*time);
    const pitch = PITCH_AMPLITUDE * Math.sin(PITCH*time);
    const roll = ROLL_AMPLITUDE * Math.sin(ROLL*time);
    const dp = PITCH_AMPLITUDE * PITCH * Math.cos(PITCH*time);
    const dr = ROLL_AMPLITUDE * ROLL * Math.cos(ROLL*time);
    this.orientation = new Quaternion().setFromEuler(new Euler(pitch,yaw,roll,"YXZ"));
    this.inverse = this.orientation.clone().conjugate();
    this.normal = new Vector3(0,1,0).applyQuaternion(this.orientation);
    this.omega = new Vector3(
      dp*Math.cos(yaw) + dr*Math.sin(yaw)*Math.cos(pitch),
      turnRate - dr*Math.sin(pitch),
      -dp*Math.sin(yaw) + dr*Math.cos(yaw)*Math.cos(pitch),
    );
    const lever = this.normal.clone().multiplyScalar(DECK_HEIGHT - 6);
    this.origin = new Vector3(x,6 + heave,z).add(lever);
    this.velocity = new Vector3(vx,.24 * HEAVE * Math.cos(HEAVE*time),vz)
      .add(this.omega.clone().cross(lever));
  }

  world(x: number, y: number, z: number) {
    return new Vector3(x,y,z).applyQuaternion(this.orientation).add(this.origin);
  }

  local(point: Vector3) {
    return point.clone().sub(this.origin).applyQuaternion(this.inverse);
  }

  velocityAt(point: Vector3) {
    return this.omega.clone().cross(point.clone().sub(this.origin)).add(this.velocity);
  }

  /** Height at the intersection of a world vertical and the finite deck.
   * The overhanging corners are deliberately not a rectangular runway. */
  heightAt(x: number, z: number) {
    const dx = x - this.origin.x, dz = z - this.origin.z;
    const dy = -(this.normal.x*dx + this.normal.z*dz) / this.normal.y;
    const p = new Vector3(dx,dy,dz).applyQuaternion(this.inverse);
    if (onDeck(p.x,p.z)) return this.origin.y + dy;
  }
}
