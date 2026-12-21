import * as T from "three";
import type { Condition } from "../sim/damage";
import type { Section } from "../sim/structure";
import { SPRITE_KIND } from "./wgsl/index";

const CAPACITY = 1536;

export function leakSource(info: Condition): Section {
  const [left,right,,engine,body] = info;
  const weakest = Math.min(left,right,engine,body);
  if (weakest === engine) return "aft";
  if (weakest === body) return "body";
  return weakest === left ? "left" : "right";
}

// Each puff starts with the moving surface's velocity. Entrainment in the
// surrounding air slows it, then the hot plume rises and disperses. The
// puffs are engine sprites; `smoke_trail_color` in `wgsl/effects.ts` draws them.
// All of the aircraft share one fixed-size list, with no allocations while
// a damaged aircraft flies.
export class DamageTrail extends T.Points<T.BufferGeometry,T.Material> {
  private readonly origin = attribute();
  private readonly flow = attribute();
  private readonly shape = attribute();
  private readonly centre = new T.BufferAttribute(new Float32Array(CAPACITY*3),3);
  private readonly sprite = new Float32Array(6);
  private readonly last = new Map<string,{time:number; position:T.Vector3}>();
  private next = 0;
  private end = 0;
  private seconds = 0;
  private puffs = 0;
  private readonly at = new T.Vector3();
  private readonly velocity = new T.Vector3();

  constructor(_noise?: T.Data3DTexture) {
    const material = new T.Material();
    material.transparent = true;
    material.depthWrite = false;
    super(new T.BufferGeometry(),material);
    this.geometry.setAttribute("position",this.centre);
    this.geometry.setAttribute("originTime",this.origin);
    material.userData["rho"] = {
      kind:SPRITE_KIND.smokeTrail,
      sprite:(_geometry:T.BufferGeometry, i:number) => this.puff(i),
    };
    this.frustumCulled = false;
    this.reset();
  }

  /** The puff's `extra`, size and turn, as `smoke_trail_color` reads them. */
  private puff(i: number) {
    const o = this.origin.array, f = this.flow.array, s = this.shape.array, out = this.sprite;
    const age = this.seconds - o[4*i+3]!;
    const life = s[4*i]!, heat = s[4*i+1]!, seed = s[4*i+3]!;
    if (age < 0 || age > life) {
      out.fill(0);
      return out;
    }
    const t = age/life;
    const width = f[4*i+3]! * (.68 + .34*Math.sin(seed*3.7));
    out[0] = t;
    out[1] = heat;
    out[2] = s[4*i+2]!;
    out[3] = seed;
    out[4] = 2 * width * (.52 + 1.63*Math.sqrt(t) + .8*t);
    out[5] = seed + age*(seed*.34 - 1);
    return out;
  }

  private place() {
    const o = this.origin.array, f = this.flow.array, s = this.shape.array, c = this.centre.array as Float32Array;
    for (let i = 0; i < this.puffs; i++) {
      const age = Math.max(0, this.seconds - o[4*i+3]!);
      const seed = s[4*i+3]!, heat = s[4*i+1]!;
      const trail = .061 * (1 - Math.exp(-age/.061));
      c[3*i] = o[4*i]! + f[4*i]!*trail + (.67+Math.sin(seed)*.65)*age;
      c[3*i+1] = o[4*i+1]! + f[4*i+1]!*trail + (.22+heat*3.05)*age;
      c[3*i+2] = o[4*i+2]! + f[4*i+2]!*trail + Math.cos(seed)*.72*age;
    }
    this.geometry.setDrawRange(0,this.puffs);
  }

  reset() {
    this.visible = false;
    this.puffs = this.next = this.end = 0;
    this.geometry.setDrawRange(0,0);
    this.last.clear();
  }

  update(time: number) {
    if (this.visible && time > this.end) this.reset();
    this.seconds = time;
    if (this.visible) this.place();
  }

  emit(id: string, point: T.Vector3, time: number, heat: number, density: number, grounded: boolean) {
    const last = this.last.get(id);
    const dt = last ? time-last.time : 0;
    if (last && !dt) return;
    const distance = last ? point.distanceTo(last.position) : 0;
    const width = .95 + 1.65*heat;
    const connected = last && dt > 0 && dt <= .25 && distance <= 120;
    if (connected && dt < .05 && distance < .58*width) return;
    const count = connected ? Math.min(48,Math.max(1,Math.ceil(distance/(.72*width)))) : 1;
    if (connected) this.velocity.subVectors(point,last.position).divideScalar(dt);
    else this.velocity.setScalar(0);
    const life = grounded ? 4.5 : 1.2+heat*2.1;
    for (let i=1; i<=count; i++) {
      const t = i/count;
      const born = connected ? last.time+dt*t : time;
      if (connected) this.at.lerpVectors(last.position,point,t);
      else this.at.copy(point);
      const j = this.next;
      const seed = (j*2.399963)%(2*Math.PI);
      this.origin.setXYZW(j,this.at.x,this.at.y,this.at.z,born);
      this.flow.setXYZW(j,this.velocity.x,this.velocity.y,this.velocity.z,width);
      this.shape.setXYZW(j,life,heat,density,seed);
      this.next = (j+1)%CAPACITY;
      this.puffs = Math.max(this.puffs,j+1);
      this.geometry.setDrawRange(0,this.puffs);
    }
    this.visible = true;
    this.end = Math.max(this.end,time+life);
    if (last) {
      last.time = time;
      last.position.copy(point);
    } else this.last.set(id,{time,position:point.clone()});
  }

  dispose() {
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

function attribute() {
  return new T.BufferAttribute(new Float32Array(CAPACITY*4),4);
}
