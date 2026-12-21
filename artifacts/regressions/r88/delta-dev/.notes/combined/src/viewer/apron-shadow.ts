import * as T from "three";
import { HANGAR, TOWER } from "../sim/airfield";
import { SUN_DIRECTION } from "./weather";

// A single 128 m square holds the three footprints on separate channels.
// The light direction and the pad are fixed. Project one copy of each
// structure when the airfield loads instead of drawing a second scene.
const span = 128;
export function apronShadow(structures:T.BufferGeometry) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d",{alpha:false})!;
  const pos = structures.getAttribute("position");
  const indices = structures.index!;
  const pixels = canvas.width / span;
  const sun = SUN_DIRECTION;
  ctx.globalCompositeOperation = "lighter";
  const cast = (x:number, z:number, colour:string) => {
    const path = new Path2D();
    const a = new T.Vector2(), b = new T.Vector2(), c = new T.Vector2();
    const project = (i:number,q:T.Vector2) => {
      const k = indices.getX(i);
      const t = pos.getY(k)/sun.y;
      q.set((pos.getX(k)-x-t*sun.x+span/2)*pixels,(pos.getZ(k)-z-t*sun.z+span/2)*pixels);
    };
    for (let i=0;i<indices.count;i+=3) {
      const k=indices.getX(i);
      if (Math.abs(pos.getX(k)-x)>48 || Math.abs(pos.getZ(k)-z)>48) continue;
      project(i,a); project(i+1,b); project(i+2,c);
      // Consistent winding makes the non-zero fill a union of triangles.
      path.moveTo(a.x,a.y);
      if ((b.x-a.x)*(c.y-a.y) > (c.x-a.x)*(b.y-a.y)) {
        path.lineTo(b.x,b.y); path.lineTo(c.x,c.y);
      } else {
        path.lineTo(c.x,c.y); path.lineTo(b.x,b.y);
      }
      path.closePath();
    }
    ctx.fillStyle=colour;
    ctx.fill(path);
  };
  cast(HANGAR.x, 0, "#ff0000");
  cast(HANGAR.x, HANGAR.open[0]!*HANGAR.pitch, "#00ff00");
  cast(TOWER.x, TOWER.z, "#0000ff");
  const texture = new T.CanvasTexture(canvas);
  texture.flipY=false;
  texture.anisotropy=2;
  return texture;
}

export const apronLight = `
  uniform sampler2D structures;
  float ambientFalloff(vec2 delta,vec2 bounds) {
    vec2 v = max(vec2(0.),abs(delta)-bounds);
    return 1. - .41*exp(-1.18*length(v)) - .15*exp(-.23*length(v));
  }
  // The red, green and blue projections represent the closed bay, open
  // bay and control tower respectively. Only direct light is occluded.
  vec2 buildingLight(vec2 local, vec2 dx, vec2 dy) {
    bool tower = local.y < -530.;
    float i = round(local.y / ${HANGAR.pitch}.);
    vec2 centre = tower ? vec2(${TOWER.x}.,${TOWER.z}.) : vec2(${HANGAR.x}.,i*${HANGAR.pitch}.);
    vec2 d = local - centre;
    if ((!tower && abs(i)>3.) || max(abs(d.x),abs(d.y)) > 56.) return vec2(1.);
    vec3 shadow = textureGrad(structures,d/${span}.+.5,dx/${span}.,dy/${span}.).rgb;
    float cover = shadow.b;
    float shade;
    if (tower) {
      shade = min(ambientFalloff(d,vec2(5.75)),ambientFalloff(d-vec2(13.04,3.4),vec2(7.3,12.)));
    } else {
      bool openBay = ${HANGAR.open.map(i=>"i=="+i+".").join(" || ")};
      cover = openBay ? shadow.g : shadow.r;
      if (openBay && abs(d.y)<14.9) {
        shade = ambientFalloff(vec2(d.x,abs(d.y)-26.45),vec2(26.,11.55));
      } else shade = ambientFalloff(d,vec2(26.,38.));
      if (openBay) shade *= 1. - .41*smoothstep(-23.,19.,d.x)*(1.-smoothstep(37.,39.,abs(d.y)))
                           * (1.-smoothstep(26.,28.,d.x));
    }
    return vec2(shade, 1.-.925*cover);
  }
`;
