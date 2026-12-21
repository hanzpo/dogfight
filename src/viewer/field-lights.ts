import * as T from "three";
import { BASE, TOUCHDOWN } from "../sim/airfield";
import { AIRBASES, toWorld } from "../sim/world";
import { FINAL_SLOPE } from "../sim/flight-start";
import { SPRITE_KIND } from "./wgsl/index";

// The coast-facing end is the only one with an unobstructed approach.
// List from the outboard lamp to the one nearest the runway centreline.
export const APPROACH_LIGHTS = [-.0087, -.0029, .0029, .0087].map((offset,i)=>({
  x:BASE.x + BASE.halfWidth + 16 + 9*(3-i), z:BASE.z - TOUCHDOWN, slope: FINAL_SLOPE + offset,
}));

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
  const material = new T.Material();
  material.transparent = true;
  material.depthWrite = false;
  const lamp = geometry.getAttribute("lamp"), turn = geometry.getAttribute("axis");
  material.userData["rho"] = {
    kind:SPRITE_KIND.fieldLight,
    sprite:(_geometry:T.BufferGeometry, i:number) => [lamp.getX(i), lamp.getY(i), turn.getX(i), turn.getY(i)],
  };
  const lights = new T.Points(geometry,material);
  lights.name = "Runway lights";
  return lights;
}
