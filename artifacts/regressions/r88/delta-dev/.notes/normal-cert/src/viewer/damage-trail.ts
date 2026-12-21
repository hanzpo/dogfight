import * as T from "three";
import type { Condition } from "../sim/damage";
import type { Section } from "../sim/structure";

const CAPACITY = 1536;

export function leakSource(info: Condition): Section {
  const [left,right,,engine,body] = info;
  const weakest = Math.min(left,right,engine,body);
  if (weakest === engine) return "aft";
  if (weakest === body) return "body";
  return weakest === left ? "left" : "right";
}

// Each puff starts with the moving surface's velocity. Entrainment in the
// surrounding air slows it, then the hot plume rises and disperses.
const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float seconds;
  attribute vec4 originTime;
  attribute vec4 flow;
  attribute vec4 shape;
  varying vec2 coord;
  varying vec4 plume;
  void main() {
    float age = seconds - originTime.w;
    if (age < 0. || age > shape.x) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float t = age/shape.x;
    float heat = shape.y;
    float seed = shape.w;
    float angle = seed + age*(seed*.34 - 1.);
    float width = flow.w * (.68 + .34*sin(seed*3.7));
    float radius = width * (.52 + 1.63*sqrt(t) + .8*t);
    float trail = .061 * (1. - exp(-age/.061));
    vec3 centre = originTime.xyz + flow.xyz*trail;
    centre += vec3(.67+sin(seed)*.65,.22+heat*3.05,cos(seed)*.72) * age;
    vec4 eye = viewMatrix * vec4(centre,1.);
    // Fade near the eye so close inspection cannot fill the view with a single card.
    float proximity = smoothstep(.24,1.8,-eye.z/radius);
    eye.xy += position.xy * radius * 2.;
    gl_Position = projectionMatrix * eye;
    coord = mat2(cos(angle),-sin(angle),sin(angle),cos(angle)) * (uv*2.-1.);
    plume = vec4(t,heat,shape.z * proximity,seed);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform highp sampler3D turbulence;
  varying vec2 coord;
  varying vec4 plume;
  void main() {
    #include <logdepthbuf_fragment>
    float r2 = dot(coord,coord);
    if (r2 > 1.) discard;
    float t = plume.x;
    float heat = plume.y;
    vec3 p = vec3(coord*.48,plume.w+t*.41);
    float n = texture(turbulence,p).r;
    float fine = texture(turbulence,p*2.7).r;
    float edge = r2 + (.52 - n)*.63 + (.48 - fine)*.32;
    float cloud = 1. - smoothstep(.02,1.,edge);
    float opacity = plume.z*cloud*(1.-t)*(1.-t);
    float flame = heat * (1.-smoothstep(.0,.071,t)) * (1.-smoothstep(.01,.55,edge));
    vec3 smoke = mix(vec3(.67,.7,.71),vec3(.052,.043,.038),smoothstep(.0,.53,heat));
    smoke *= .6 + .56*n + .36*fine + .12*coord.y;
    vec3 fire = mix(vec3(2.4,.25,.025),vec3(5.3,2.,.27),smoothstep(.24,.84,flame));
    gl_FragColor = vec4(mix(smoke,fire,flame),min(1.,opacity*(1.+flame)));
  }
`;

// All of the aircraft share one fixed-size instanced draw, with no
// allocations of new sprite materials while a damaged aircraft flies.
export class DamageTrail extends T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial> {
  private readonly origin = attribute();
  private readonly flow = attribute();
  private readonly shape = attribute();
  private readonly last = new Map<string,{time:number; position:T.Vector3}>();
  private next = 0;
  private end = 0;
  private readonly at = new T.Vector3();
  private readonly velocity = new T.Vector3();

  constructor(noise: T.Data3DTexture) {
    const plane = new T.PlaneGeometry();
    const geo = new T.InstancedBufferGeometry();
    geo.setIndex(plane.index);
    geo.setAttribute("position",plane.getAttribute("position"));
    geo.setAttribute("uv",plane.getAttribute("uv"));
    super(geo,new T.ShaderMaterial({
      uniforms:{seconds:{value:0}, turbulence:{value:noise}},
      vertexShader,fragmentShader,transparent:true,depthWrite:false,
    }));
    geo.setAttribute("originTime",this.origin);
    geo.setAttribute("flow",this.flow);
    geo.setAttribute("shape",this.shape);
    this.frustumCulled = false;
    this.reset();
  }

  reset() {
    this.visible = false;
    this.geometry.instanceCount = this.next = this.end = 0;
    this.last.clear();
  }

  update(time: number) {
    if (this.visible && time > this.end) this.reset();
    this.material.uniforms["seconds"]!.value = time;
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
      this.geometry.instanceCount = Math.max(this.geometry.instanceCount,j+1);
    }
    this.visible = true;
    this.end = Math.max(this.end,time+life);
    this.origin.needsUpdate = this.flow.needsUpdate = this.shape.needsUpdate = true;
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
  return new T.InstancedBufferAttribute(new Float32Array(CAPACITY*4),4).setUsage(T.DynamicDrawUsage);
}
