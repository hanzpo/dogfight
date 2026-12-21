import type { Vector3 } from "three";
import { fieldElevation } from "./airfield";
import { sampledElevation, TERRAIN_GRID_STEP_M as cell, TERRAIN_EXTENT_M } from "./terrain";
import type { Vehicle } from "./sortie";

/** First intersection with a game prop over a complete simulation step.
 * The balloon is an ellipsoid. Other markers use their visible footprint.
 * Rings are judged only by the aircraft crossing the hoop. */
export function propEntry(a: Vector3, b: Vector3, prop: Vehicle) {
  if (prop.kind === "Ring" || prop.cleared !== undefined) return Infinity;
  const balloon = prop.kind === "Balloon";
  const disk = prop.kind === "Bullseye";
  const radius = balloon ? 12 : disk ? 17 : 3.6;
  const height = balloon ? 14 : disk ? 1.1 : 1.8;
  const x = (a.x-prop.x)/radius, z = (a.z-prop.z)/radius;
  const y = (a.y-prop.y-(balloon || disk ? 0 : height))/height;
  const u = (b.x-a.x)/radius, v = (b.y-a.y)/height, w = (b.z-a.z)/radius;
  return unitBallEntry(x,y,z,u,v,w);
}

// Swept point against a sphere in normalized coordinates. The stable
// smaller root also handles tangency and a point starting inside.
export function unitBallEntry(x:number,y:number,z:number,u:number,v:number,w:number) {
  const c = x*x + y*y + z*z - 1;
  if (c <= 0) return 0;
  const d = x*u + y*v + z*w;
  if (d >= 0) return Infinity;
  const length = u*u + v*v + w*w;
  const disc = d*d-length*c;
  if (disc < 0) return Infinity;
  const t = c / (-d+Math.sqrt(disc));
  return t <= 1 ? t : Infinity;
}

// Cache terrain vertices shared by all objects in a frame. Cache keys are
// integral vertex indices within the field. The edge fallback for points
// outside the mesh cannot use a vertex cache.
const heights = new Map<number, number>();
const half = TERRAIN_EXTENT_M / 2;
function corner(x:number, z:number) {
  if (Math.abs(x)>half || Math.abs(z)>half) return fieldElevation(x,z);
  const key = Math.round(x/cell) * 1024 + Math.round(z/cell);
  let height = heights.get(key);
  if (height === undefined) {
    height = fieldElevation(Math.round(x/cell)*cell,Math.round(z/cell)*cell);
    if (heights.size >= 4096) heights.clear();
    heights.set(key,height);
  }
  return height;
}

// A segment can cross a ridge even when both ends are in the air. Between
// successive grid edges (including the diagonal) the height gap is affine.
export function terrainEntry(a: Vector3, b: Vector3) {
  const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z;
  const gap = (t:number) => a.y+t*dy - sampledElevation(a.x+t*dx,a.z+t*dz,corner);
  let clear=gap(0);
  if (clear<=0 || a.y<=0) return 0;
  const water=b.y<=0 ? -a.y/dy : Infinity;
  const cuts:number[]=[];
  function intersect(x:number,y:number) {
    for (let i=Math.floor(Math.min(x,y)/cell)+1;i*cell<Math.max(x,y);i++) {
      cuts.push((i*cell-x)/(y-x));
    }
  }
  intersect(a.x,b.x);
  intersect(a.z,b.z);
  intersect(a.x+a.z,b.x+b.z);
  if (cuts.length>1) cuts.sort((u,v)=>u-v);
  cuts.push(1);
  let previous=0;
  for (const t of cuts) {
    const next=gap(t);
    if (next<=0) return Math.min(water,previous+(t-previous)*clear/(clear-next));
    if (t>=water) return water;
    previous=t;
    clear=next;
  }
  return water;
}

export function sceneContact(a: Vector3, b: Vector3, props: readonly Vehicle[]) {
  let fraction = terrainEntry(a,b);
  let prop: Vehicle | undefined;
  for (const item of props) {
    const entry = propEntry(a,b,item);
    if (entry < fraction) {
      prop = item;
      fraction = entry;
    }
  }
  if (fraction <= 1) return {fraction,prop};
}
