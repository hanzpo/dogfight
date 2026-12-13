import { groundAt } from "../airfield";

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Sim yaw: the nose points along (sin yaw, cos yaw) in x and z. */
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
}

export const pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 });

const FIELDS = 7;
const TAU = Math.PI * 2;
const GRAVITY = 9.81;

function wrap(angle: number) {
  return angle - TAU * Math.round(angle / TAU);
}

/** Poses at a fixed time step, looked up and blended in constant time. */
export class Track {
  readonly duration: number;
  readonly marks: Record<string, number>;
  constructor(readonly data: Float64Array, readonly dt: number, readonly loop: boolean, marks: Record<string, number>) {
    this.duration = (data.length / FIELDS - 1) * dt;
    this.marks = marks;
  }

  mark(name: string) {
    const t = this.marks[name];
    if (t === undefined) throw new Error("No mark " + name);
    return t;
  }

  at(time: number, out: Pose) {
    let t = time;
    if (this.loop) t = ((t % this.duration) + this.duration) % this.duration;
    else t = t < 0 ? 0 : t > this.duration ? this.duration : t;
    const f = t / this.dt;
    const last = this.data.length / FIELDS - 1;
    const i = Math.min(last - 1, Math.floor(f));
    const k = f - i;
    const d = this.data, a = i * FIELDS, b = a + FIELDS;
    out.x = d[a]! + (d[b]! - d[a]!) * k;
    out.y = d[a + 1]! + (d[b + 1]! - d[a + 1]!) * k;
    out.z = d[a + 2]! + (d[b + 2]! - d[a + 2]!) * k;
    out.yaw = d[a + 3]! + wrap(d[b + 3]! - d[a + 3]!) * k;
    out.pitch = d[a + 4]! + (d[b + 4]! - d[a + 4]!) * k;
    out.roll = d[a + 5]! + (d[b + 5]! - d[a + 5]!) * k;
    out.speed = d[a + 6]! + (d[b + 6]! - d[a + 6]!) * k;
    return out;
  }
}

interface Node {
  x: number;
  z: number;
  y: number;
  speed: number;
  radius: number;
  ground: boolean;
  reverse: boolean;
  wait: number;
  marks: string[];
}

export interface CourseOptions {
  /** Height follows the terrain, plus this offset, instead of the waypoints. */
  terrain?: number;
  /** Bank into turns, as an aircraft does. */
  bank?: boolean;
  /** Nose-up incidence in flight, in radians, at the reference speed. */
  incidence?: [radians: number, speed: number];
  /** Seconds of smoothing on pitch and bank. */
  smooth?: number;
  /** A helicopter: the nose dips with speed, up to this cruise speed, instead of following the path. */
  hover?: number;
  /** A hull alike at both ends, so it can sail either way without turning. */
  ends?: 1 | 2;
}

/** Waypoints joined by straight legs and round turns. Height and the square
 * of speed vary linearly along each leg, which gives a steady acceleration. */
export class Course {
  private nodes: Node[] = [];

  constructor(x: number, z: number, y: number, speed: number) {
    this.nodes.push({ x, z, y, speed, radius: 0, ground: false, reverse: false, wait: 0, marks: [] });
  }

  get last() {
    return this.nodes.at(-1)!;
  }

  /** Go to a point. `radius` rounds the corner at this point. */
  to(x: number, z: number, y: number, speed: number, radius = 0, ground = false) {
    this.nodes.push({ x, z, y, speed, radius, ground, reverse: false, wait: 0, marks: [] });
    return this;
  }

  /** Back up to a point, nose first the other way, on the ground. */
  back(x: number, z: number, y: number, speed: number, radius = 0) {
    this.nodes.push({ x, z, y, speed, radius, ground: true, reverse: true, wait: 0, marks: [] });
    return this;
  }

  wait(seconds: number) {
    this.last.wait += seconds;
    return this;
  }

  mark(name: string) {
    this.last.marks.push(name);
    return this;
  }

  build(dt: number, loop: boolean, options: CourseOptions = {}) {
    const nodes = this.nodes;
    if (loop) {
      const a = nodes[0]!, b = nodes.at(-1)!;
      if (Math.hypot(a.x - b.x, a.z - b.z) > 1e-6) throw new Error("A loop must end where it starts");
    }
    const xs: number[] = [], zs: number[] = [], ys: number[] = [], vs: number[] = [], grounds: boolean[] = [], reverses: boolean[] = [];
    let reversing = false;
    const waits = new Map<number, number>();
    const marks = new Map<number, string[]>();
    const push = (x: number, z: number, y: number, v2: number, ground: boolean) => {
      xs.push(x); zs.push(z); ys.push(y); vs.push(v2); grounds.push(ground); reverses.push(reversing);
    };
    const n = nodes.length;
    const corner = (i: number) => {
      const p = nodes[i]!;
      const prev = nodes[i - 1] ?? (loop ? nodes[n - 2] : undefined);
      const next = nodes[i + 1] ?? (loop ? nodes[1] : undefined);
      if (!prev || !next || !p.radius) return undefined;
      const ax = p.x - prev.x, az = p.z - prev.z, bx = next.x - p.x, bz = next.z - p.z;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 1e-6 || lb < 1e-6) return undefined;
      const turn = wrap(Math.atan2(bx, bz) - Math.atan2(ax, az));
      if (Math.abs(turn) < 1e-4) return undefined;
      const reach = Math.min(p.radius * Math.tan(Math.abs(turn) / 2), la / 2, lb / 2);
      return { ax: ax / la, az: az / la, bx: bx / lb, bz: bz / lb, turn, reach, radius: reach / Math.tan(Math.abs(turn) / 2) };
    };
    const corners = nodes.map((_, i) => corner(i));
    if (loop) corners[n - 1] = corners[0];
    for (let i = 0; i + 1 < n; i++) {
      const a = nodes[i]!, b = nodes[i + 1]!;
      const ca = corners[i], cb = corners[i + 1];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const lerp = (s: number) => {
        const t = length > 0 ? s / length : 1;
        return {
          y: a.y + (b.y - a.y) * t,
          v2: a.speed ** 2 + (b.speed ** 2 - a.speed ** 2) * t,
        };
      };
      const ux = length > 0 ? (b.x - a.x) / length : 0, uz = length > 0 ? (b.z - a.z) / length : 0;
      reversing = a.reverse && i === 0;
      const s0 = ca ? ca.reach : 0;
      const s1 = cb ? length - cb.reach : length;
      if (i === 0) {
        const h = lerp(s0);
        push(a.x + ux * s0, a.z + uz * s0, h.y, h.v2, b.ground && a.ground);
      }
      if (a.wait) waits.set(xs.length - 1, (waits.get(xs.length - 1) ?? 0) + a.wait);
      if (a.marks.length) marks.set(xs.length - 1, [...(marks.get(xs.length - 1) ?? []), ...a.marks]);
      reversing = b.reverse;
      const steps = Math.max(1, Math.ceil((s1 - s0) / 25));
      for (let j = 1; j <= steps; j++) {
        const s = s0 + (s1 - s0) * j / steps;
        const h = lerp(s);
        push(a.x + ux * s, a.z + uz * s, h.y, h.v2, b.ground);
      }
      if (cb) {
        const sign = Math.sign(cb.turn);
        const cx = b.x - cb.ax * cb.reach + cb.az * cb.radius * sign;
        const cz = b.z - cb.az * cb.reach - cb.ax * cb.radius * sign;
        const start = Math.atan2(b.x - cb.ax * cb.reach - cx, b.z - cb.az * cb.reach - cz);
        const arc = Math.max(2, Math.ceil(Math.abs(cb.turn) / (Math.PI / 90)));
        const c = nodes[i + 2] ?? (loop ? nodes[1]! : b);
        for (let j = 1; j <= arc; j++) {
          const f = j / arc;
          const angle = start + cb.turn * f;
          const before = f < .5;
          const along = before ? length - cb.reach + cb.reach * 2 * f : (2 * f - 1) * cb.reach;
          const h = before ? lerp(along) : {
            y: b.y + (c.y - b.y) * along / Math.max(1e-6, Math.hypot(c.x - b.x, c.z - b.z)),
            v2: b.speed ** 2 + (c.speed ** 2 - b.speed ** 2) * along / Math.max(1e-6, Math.hypot(c.x - b.x, c.z - b.z)),
          };
          push(cx + Math.sin(angle) * cb.radius, cz + Math.cos(angle) * cb.radius, h.y, h.v2, b.ground && (before || c.ground));
        }
      }
    }
    const last = nodes[n - 1]!;
    if (last.wait) waits.set(xs.length - 1, (waits.get(xs.length - 1) ?? 0) + last.wait);
    if (last.marks.length) marks.set(xs.length - 1, [...(marks.get(xs.length - 1) ?? []), ...last.marks]);

    const count = xs.length;
    const times = new Float64Array(count);
    const headings = new Float64Array(count);
    const markTimes: Record<string, number> = {};
    let t = 0;
    for (let i = 0; i < count; i++) {
      if (i > 0) {
        const ds = Math.hypot(xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!, ys[i]! - ys[i - 1]!);
        const v = Math.sqrt(Math.max(0, vs[i - 1]!)) + Math.sqrt(Math.max(0, vs[i]!));
        if (ds > 0) {
          if (v <= 1e-9) throw new Error("Stopped between two points");
          t += 2 * ds / v;
        }
      }
      for (const name of marks.get(i) ?? []) markTimes[name] = t;
      times[i] = t;
      t += waits.get(i) ?? 0;
    }
    const total = t;
    const period = options.ends === 2 ? Math.PI : TAU;
    for (let i = 0; i < count; i++) {
      const j = i === 0 ? 1 : i, k = j - 1;
      const dx = xs[j]! - xs[k]!, dz = zs[j]! - zs[k]!;
      const flip = reverses[j] ? Math.PI : 0;
      headings[i] = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) + flip : i > 0 ? headings[i - 1]! : 0;
    }
    for (let i = 1; i < count; i++) {
      let d = headings[i]! - headings[i - 1]!;
      d -= period * Math.round(d / period);
      headings[i] = headings[i - 1]! + d;
    }

    const samples = Math.max(2, Math.ceil(total / dt) + 1);
    const step = total / (samples - 1);
    const data = new Float64Array(samples * FIELDS);
    const air = new Uint8Array(samples);
    let seg = 0;
    for (let s = 0; s < samples; s++) {
      const time = s * step;
      while (seg + 1 < count - 1 && times[seg + 1]! + (waits.get(seg + 1) ?? 0) <= time) seg++;
      const leave = times[seg]! + (waits.get(seg) ?? 0);
      let x: number, y: number, z: number, yaw: number, v: number;
      if (time <= leave) {
        x = xs[seg]!; y = ys[seg]!; z = zs[seg]!; yaw = headings[seg]!;
        v = waits.has(seg) ? 0 : Math.sqrt(Math.max(0, vs[seg]!));
      } else {
        const span = times[seg + 1]! - leave;
        const k = span > 0 ? Math.min(1, (time - leave) / span) : 1;
        x = xs[seg]! + (xs[seg + 1]! - xs[seg]!) * k;
        y = ys[seg]! + (ys[seg + 1]! - ys[seg]!) * k;
        z = zs[seg]! + (zs[seg + 1]! - zs[seg]!) * k;
        yaw = headings[seg]! + (headings[seg + 1]! - headings[seg]!) * k;
        v = Math.sqrt(Math.max(0, vs[seg]! + (vs[seg + 1]! - vs[seg]!) * k));
      }
      if (options.terrain !== undefined) y = groundAt(x, z) + options.terrain;
      const o = s * FIELDS;
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = yaw; data[o + 6] = v;
      air[s] = grounds[Math.min(count - 1, seg + 1)] ? 0 : 1;
    }
    const raw = new Float64Array(samples * 2);
    for (let s = 0; s < samples; s++) {
      const a = Math.max(0, s - 1), b = Math.min(samples - 1, s + 1);
      const o = s * FIELDS;
      const span = (b - a) * step;
      const dx = data[b * FIELDS]! - data[a * FIELDS]!, dz = data[b * FIELDS + 2]! - data[a * FIELDS + 2]!;
      const dy = data[b * FIELDS + 1]! - data[a * FIELDS + 1]!;
      const flat = Math.hypot(dx, dz);
      let pitch = flat > 1e-3 ? Math.atan2(dy, flat) : 0;
      let roll = 0;
      const v = data[o + 6]!;
      if (air[s] && options.incidence) {
        const [alpha, ref] = options.incidence;
        pitch += Math.min(alpha * 2, alpha * (ref / Math.max(v, ref * .5)) ** 2);
      }
      if (air[s] && options.bank && span > 0) {
        const rate = wrap(data[b * FIELDS + 3]! - data[a * FIELDS + 3]!) / span;
        roll = Math.max(-.6, Math.min(.6, Math.atan(v * rate / GRAVITY)));
      }
      if (options.terrain !== undefined) pitch = flat > 1e-3 ? Math.atan2(dy, flat) : 0;
      if (options.hover) {
        const accel = span > 0 ? (data[b * FIELDS + 6]! - data[a * FIELDS + 6]!) / span : 0;
        pitch = -.09 * Math.min(1, v / options.hover) - .025 * accel;
      }
      raw[s * 2] = pitch;
      raw[s * 2 + 1] = roll;
    }
    const half = Math.round((options.smooth ?? 0) / step);
    for (let s = 0; s < samples; s++) {
      let p = 0, r = 0, w = 0;
      for (let j = -half; j <= half; j++) {
        let k = s + j;
        if (loop) k = (k + samples - 1) % (samples - 1);
        else k = Math.max(0, Math.min(samples - 1, k));
        p += raw[k * 2]!;
        r += raw[k * 2 + 1]!;
        w++;
      }
      data[s * FIELDS + 4] = p / w;
      data[s * FIELDS + 5] = r / w;
    }
    return new Track(data, step, loop, markTimes);
  }
}

/** Offset a polyline sideways, to the right of travel for positive `by`. */
export function offsetLine(points: readonly (readonly [number, number])[], by: number): [number, number][] {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - dz / l * by, p[1] + dx / l * by];
  });
}
