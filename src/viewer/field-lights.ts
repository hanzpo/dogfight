import * as T from "three";
import { BASE, TOUCHDOWN } from "../sim/airfield";
import { AIRBASES, toWorld } from "../sim/world";
import { FINAL_SLOPE } from "../sim/flight-start";

// The coast-facing end is the only one with an unobstructed approach.
// List from the outboard lamp to the one nearest the runway centreline.
export const APPROACH_LIGHTS = [-.0087, -.0029, .0029, .0087].map((offset,i)=>({
  x:BASE.x + BASE.halfWidth + 16 + 9*(3-i), z:BASE.z - TOUCHDOWN, slope: FINAL_SLOPE + offset,
}));

const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec2 lamp;
  attribute vec2 axis;
  varying vec4 ink;

  void main() {
    vec3 world = cameraPosition - position;
    vec3 delta = vec3(dot(world.xz, vec2(axis.y, -axis.x)), world.y, dot(world.xz, axis));
    float range = max(1., length(delta));
    float along = abs(delta.z)/range;
    float fade = smoothstep(.45, .94, along) * (1. - smoothstep(5800., 9400., range));
    vec3 warm = vec3(1., .84, .58);
    vec3 red = vec3(1., .017, .001);
    float power = 1.65;
    float diameter = 2.7;
    // One paired fixture at each runway end. Colour depends on which
    // face is visible, even with the pilot looking back down the strip.
    if (lamp.x == 1.) {
      warm = delta.z*lamp.y > 0. ? vec3(.05,1.,.36) : red;
      power = 2.3;
      diameter = 3.6;
    } else if (lamp.x == 2.) {
      float front = max(1., -delta.z);
      float slope = delta.y / front;
      warm = mix(red, vec3(1.,.97,.84), smoothstep(lamp.y-.00035,lamp.y+.00035,slope));
      fade *= smoothstep(0.,50.,-delta.z) * (1. - smoothstep(.19,.25,abs(delta.x)/front));
      power = 6.;
      diameter = 5.;
    }
    float size = 490. * projectionMatrix[1][1]/range;
    ink = vec4(warm * power, fade);
    gl_PointSize = clamp(diameter + size*.55, 1., 18.);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = `
  #include <logdepthbuf_pars_fragment>
  varying vec4 ink;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 uv = gl_PointCoord*2.-1.;
    float r2 = dot(uv,uv);
    float lens = .84*(1.-smoothstep(.01,.21,r2)) + .16*exp(-3.*r2);
    if (r2>1. || ink.a<.01) discard;
    gl_FragColor = vec4(ink.rgb, ink.a*lens);
  }
`;

export function fieldLights() {
  const vertices: number[] = [];
  const types: number[] = [];
  const axes: number[] = [];
  let height: number = BASE.height, axis = [0, 1];
  const add = (x:number,z:number,kind:number,value:number) => {
    vertices.push(x,height+.75,z);
    types.push(kind,value);
    axes.push(axis[0]!, axis[1]!);
  };
  for (const side of [-1,1]) {
    for (let z=-1440;z<=1440;z+=60) add(BASE.x+side*40,BASE.z+z,0,side);
    for (let x=-35;x<=35;x+=5) add(BASE.x+x,BASE.z+side*BASE.halfLength,1,side);
  }
  // Sit in front of the opaque lens housing, even at a grazing angle.
  for (const light of APPROACH_LIGHTS) add(light.x,light.z-.52,2,light.slope);
  for (const base of AIRBASES) {
    if (base.kind === "main") continue;
    height = base.height;
    axis = [base.sin, base.cos];
    const at = (u: number, v: number, kind: number, value: number) => {
      const p = toWorld(base, u, v);
      add(p.x, p.z, kind, value);
    };
    const edge = base.halfWidth + 2, l = base.halfLength;
    const count = Math.round(2 * l / 60);
    for (const side of [-1, 1]) {
      for (let i = 0; i <= count; i++) at(side * edge, -l + 2 * l * i / count, 0, side);
      for (let u = -base.halfWidth + 3; u <= base.halfWidth - 3; u += 5) at(u, side * (l + 1), 1, side);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("lamp",new T.Float32BufferAttribute(types,2));
  geometry.setAttribute("axis",new T.Float32BufferAttribute(axes,2));
  const material = new T.ShaderMaterial({
    vertexShader, fragmentShader, transparent:true, depthWrite:false,
  });
  const lights = new T.Points(geometry,material);
  lights.name = "Runway lights";
  return lights;
}
