import { Quaternion, Vector3 } from "three";
import type { FlightState } from "./protocol";

/** How far behind the room's present other jets are drawn: a little over two updates. */
export const INTERPOLATION_DELAY_MS = 120;
/** The longest a jet is flown on from its last update before it is held where it is. */
export const MAX_EXTRAPOLATION_MS = 500;
/** Updates further apart than this are a pause, not a path: the jet is held, then moves on. */
export const MAX_GAP_MS = 1_000;
/** A correction smaller than this is eased in; a bigger one is a jump the eye should see. */
export const SNAP_M = 40;
export const SNAP_RAD = 0.8;
/** How quickly a correction fades. */
const SMOOTHING_S = 0.15;
const CAPACITY = 32;

export interface Pose {
  position: Vector3;
  orientation: Quaternion;
  velocity: Vector3;
}

interface Sample {
  t: number;
  position: Vector3;
  orientation: Quaternion;
  velocity: Vector3;
  rotation: Vector3;
  state?: FlightState;
}

const IDENTITY = new Quaternion();
const axis = new Vector3();
const before: Pose = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() };
const after: Pose = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() };

/** A body rate vector (roll, pitch, yaw, as the simulation keeps them) as a rotation in the world. */
function worldRotation(rates: readonly number[], orientation: Quaternion, out: Vector3): Vector3 {
  return out.set(-rates[1]!, -rates[2]!, rates[0]!).applyQuaternion(orientation);
}

/** A rotation vector, over `seconds`, applied to `orientation`. */
function turn(orientation: Quaternion, rotation: Vector3, seconds: number, out: Quaternion): Quaternion {
  const angle = rotation.length() * seconds;
  if (angle < 1e-9) return out.copy(orientation);
  axis.copy(rotation).normalize();
  return out.setFromAxisAngle(axis, angle).multiply(orientation).normalize();
}

/**
 * Where another player's jet is drawn: a short buffer of its updates, read a
 * little behind the present so there is nearly always one on either side.
 * Between two it follows a curve through both positions with both
 * velocities, so the path has no corners; past the newest it flies on
 * straight for a moment, then holds.
 *
 * When an update arrives that disagrees with what is on screen, the
 * difference is kept and faded out over a fraction of a second rather than
 * jumped, unless it is too big to hide.
 */
export class RemoteTrack {
  private readonly samples: Sample[] = Array.from({ length: CAPACITY }, () => ({
    t: 0, position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), rotation: new Vector3(),
  }));
  private start = 0;
  private count = 0;
  private life = -1;
  private readonly offset = new Vector3();
  private readonly twist = new Quaternion();
  private lastTime?: number;

  get empty(): boolean {
    return this.count === 0;
  }

  get newest(): FlightState | undefined {
    return this.count ? this.at(this.count - 1).state : undefined;
  }

  private at(index: number): Sample {
    return this.samples[(this.start + index) % CAPACITY]!;
  }

  clear(): void {
    this.count = 0;
    this.offset.set(0, 0, 0);
    this.twist.identity();
  }

  /** Takes an update in; false when it is out of order or from an earlier life. */
  push(state: FlightState): boolean {
    if (state.life < this.life) return false;
    if (state.life !== this.life) {
      this.life = state.life;
      this.clear();
    }
    if (this.count && state.t <= this.at(this.count - 1).t) return false;
    const shown = this.count && this.lastTime !== undefined ? this.raw(this.lastTime, before) : undefined;
    if (this.count === CAPACITY) {
      this.start = (this.start + 1) % CAPACITY;
      this.count -= 1;
    }
    const sample = this.at(this.count);
    this.count += 1;
    sample.t = state.t;
    sample.position.fromArray(state.p);
    sample.orientation.fromArray(state.q).normalize();
    sample.velocity.fromArray(state.v);
    worldRotation(state.w, sample.orientation, sample.rotation);
    sample.state = state;
    if (shown && this.lastTime !== undefined) {
      this.raw(this.lastTime, after);
      this.offset.add(shown.position.sub(after.position));
      this.twist.multiply(shown.orientation.multiply(after.orientation.invert())).normalize();
      if (this.offset.length() > SNAP_M || this.twist.angleTo(IDENTITY) > SNAP_RAD) {
        this.offset.set(0, 0, 0);
        this.twist.identity();
      }
    }
    return true;
  }

  /** The update in force at `time`: the newest at or before it. */
  stateAt(time: number): FlightState | undefined {
    for (let index = this.count - 1; index >= 0; index -= 1) {
      const sample = this.at(index);
      if (sample.t <= time) return sample.state;
    }
    return this.count ? this.at(0).state : undefined;
  }

  /** Fades the correction; once per drawn frame. */
  decay(seconds: number): void {
    const keep = Math.exp(-Math.max(0, seconds) / SMOOTHING_S);
    this.offset.multiplyScalar(keep);
    this.twist.slerp(IDENTITY, 1 - keep);
  }

  /** The pose at `time`, as drawn: the buffer's curve plus what is left of any correction. */
  sample(time: number, out: Pose): Pose | undefined {
    if (!this.count) return undefined;
    this.lastTime = time;
    this.raw(time, out);
    out.position.add(this.offset);
    out.orientation.premultiply(this.twist).normalize();
    return out;
  }

  private raw(time: number, out: Pose): Pose {
    const last = this.at(this.count - 1);
    if (time >= last.t) return this.extrapolate(last, time, out);
    let index = this.count - 2;
    while (index >= 0 && this.at(index).t > time) index -= 1;
    if (index < 0) {
      const first = this.at(0);
      out.position.copy(first.position);
      out.orientation.copy(first.orientation);
      out.velocity.copy(first.velocity);
      return out;
    }
    const a = this.at(index);
    const b = this.at(index + 1);
    const span = (b.t - a.t) / 1000;
    if (b.t - a.t > MAX_GAP_MS) return this.extrapolate(a, time, out);
    const s = (time - a.t) / (b.t - a.t);
    const s2 = s * s;
    const s3 = s2 * s;
    out.position
      .copy(a.position).multiplyScalar(2 * s3 - 3 * s2 + 1)
      .addScaledVector(a.velocity, (s3 - 2 * s2 + s) * span)
      .addScaledVector(b.position, -2 * s3 + 3 * s2)
      .addScaledVector(b.velocity, (s3 - s2) * span);
    out.velocity
      .copy(a.position).multiplyScalar((6 * s2 - 6 * s) / span)
      .addScaledVector(a.velocity, 3 * s2 - 4 * s + 1)
      .addScaledVector(b.position, (-6 * s2 + 6 * s) / span)
      .addScaledVector(b.velocity, 3 * s2 - 2 * s);
    out.orientation.slerpQuaternions(a.orientation, b.orientation, s);
    return out;
  }

  private extrapolate(sample: Sample, time: number, out: Pose): Pose {
    const seconds = Math.min(Math.max(0, time - sample.t), MAX_EXTRAPOLATION_MS) / 1000;
    out.position.copy(sample.position).addScaledVector(sample.velocity, seconds);
    out.velocity.copy(sample.velocity);
    turn(sample.orientation, sample.rotation, seconds, out.orientation);
    return out;
  }
}
