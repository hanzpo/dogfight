import * as T from "three";
import { BASE, HANGAR, TOWER } from "../sim/airfield";
import { APPROACH_LIGHTS } from "./field-lights";

// Artwork and UV rectangles are in pixels on tools/models/apron.svg.
// Quad order is bottom left, bottom right, top right, top left as seen
// from outside. Each face keeps its own normal at the folded sheet edges.
type Point = [x:number, y:number, z:number];
type Tile = [left:number, top:number, right:number, bottom:number];
const white:Tile = [935,393,935,393];
const leaf:Tile = [12,16,236,264];
const pocket:Tile = [268,16,436,280];
const siding:Tile = [496,18,1008,273];
const roof:Tile = [16,316,544,665];
const wall:Tile = [16,708,514,1004];
const cab:Tile = [592,323,816,465];
const shaft:Tile = [578,521,768,1005];

export class Batch {
  x = 0;
  z = 0;
  private positions: number[] = [];
  private colours: number[] = [];
  private coords: number[] = [];
  private index: number[] = [];
  private colour = new T.Color();

  face(a:Point, b:Point, c:Point, d:Point, tint:number, tile=white, topLeft=tile[1], topRight=tile[1]) {
    const i = this.positions.length/3;
    const [l,,r,t] = tile;
    const col = this.colour.setHex(tint);
    for (const pt of [a,b,c,d]) {
      this.positions.push(this.x+pt[0],pt[1],this.z+pt[2]);
      this.colours.push(col.r,col.g,col.b);
    }
    this.coords.push(l/1024,1-t/1024, r/1024,1-t/1024, r/1024,1-topRight/1024, l/1024,1-topLeft/1024);
    this.index.push(i,i+1,i+2, i,i+2,i+3);
  }

  box(x:number,y:number,z:number,w:number,h:number,d:number,tint:number) {
    const l=x-w/2, r=x+w/2, a=z-d/2, b=z+d/2, t=y+h/2, o=y-h/2;
    this.face([l,o,a],[l,o,b],[l,t,b],[l,t,a],tint);
    this.face([r,o,b],[r,o,a],[r,t,a],[r,t,b],tint);
    this.face([r,o,a],[l,o,a],[l,t,a],[r,t,a],tint);
    this.face([l,o,b],[r,o,b],[r,t,b],[l,t,b],tint);
    this.face([l,t,b],[r,t,b],[r,t,a],[l,t,a],tint);
    this.face([l,o,a],[r,o,a],[r,o,b],[l,o,b],tint);
  }

  finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(this.colours,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(this.coords,2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    return geometry;
  }
}

const fascia = 0x454d54;
const frame = 0x596978;
const paint = 0xf7f9ff;
const inside = 0x454541;

export function hangar(p:Batch, number:number, open:boolean) {
  const front = (x:number, a:number,b:number, bottom:number,top:number, tint:number, tile=white) =>
    p.face([x,bottom,a],[x,bottom,b],[x,top,b],[x,top,a],tint,tile);
  const height = (z:number) => 12 + .12*(38-Math.abs(z));
  const trim = number===2 || number===6 ? 0xebe4d6 : paint;
  // Each end follows the two inclines up to the ridge. The underside
  // extends past all four walls, with its own fascia and shadowed soffit.
  for (const s of [-1,1]) {
    const a = s<0 ? -39 : 0, b = a+39;
    const l = -27.3, r = 26.8, ha = height(a), hb = height(b);
    p.face([l,hb+.34,b],[r,hb+.34,b],[r,ha+.34,a],[l,ha+.34,a],trim,roof);
    p.face([l,ha,a],[r,ha,a],[r,hb,b],[l,hb,b],open ? inside : fascia);
    p.face([l,ha,a],[l,hb,b],[l,hb+.34,b],[l,ha+.34,a],fascia);
    p.face([r,hb,b],[r,ha,a],[r,ha+.34,a],[r,hb+.34,b],fascia);
    const z = 39*s, x = s<0 ? r : l, y = height(z);
    const x1 = s<0 ? l : r;
    p.face([x,y,z],[x1,y,z],[x1,y+.34,z],[x,y+.34,z],fascia);

    const u = s<0 ? -38 : 0, v=u+38;
    p.face([-26,10.4,u],[-26,10.4,v],[-26,height(v),v],[-26,height(u),u],trim,siding,
      260-20*(height(u)-10.4),260-20*(height(v)-10.4));
    p.face([26,0,v],[26,0,u],[26,height(u),u],[26,height(v),v],trim,siding,
      273-15*height(v),273-15*height(u));
    for (const x of [-26,0]) {
      const a = s<0 ? x+26 : x, b = s<0 ? x : x+26;
      p.face([a,0,s*38],[b,0,s*38],[b,12,s*38],[a,12,s*38],trim,wall);
    }
    for (const x of [-25.85,0,25.85]) p.box(x,5.96,38.1*s,.24,11.92,.23,0x656b6a);
    p.box(0,11.85,38.85*s,54.36,.35,.39,frame);
    const az = 34*s;
    front(-26,az-4,az+4,0,10.4,paint,pocket);
    const left = 822+102*((number-1)%2), top = 530+120*Math.floor((number-1)/2);
    p.box(-26.052,7.16,az,.116,3.36,2.91,0xbdc1ba);
    front(-26.118,az-1.39,az+1.39,5.54,8.78,trim,[left,top,left+80,top+94]);
    p.box(-26.12,5.25,30.06*s,.54,10.5,.28,frame);
    p.box(-27.12,.63,30.34*s,.21,1.26,.21,0xd8a238);
  }
  p.box(-26.31,10.48,0,.93,.36,61.1,frame);
  p.box(-26.32,10.29,0,.95,.09,61.14,0x282d32);
  for (const z of [-22,0,22]) {
    p.box(-26.34,11.73,z,.79,.26,1.06,0x364049);
    p.box(-26.63,11.59,z,.35,.08,.78,0xe2dfc3);
  }
  // Six sliding leaves on three tracks. Leave a bay open on two units.
  for (const side of [-1,1]) for (let i=0; i<3; i++) {
    const centre = (25 - (open? 2.55:10)*i)*side;
    const x = -25.84+i*.21;
    const w = i===2 ? 5 : 5.04;
    front(x,centre-w,centre+w,0,10.45,trim,leaf);
    if (i!==2 || side===1 || open) {
      p.box(x+.05,5.2,centre-side*w,.14,10.39,.094,0x474f55);
    }
  }
  if (open) {
    // A darker inner skin, wall bays and roof beams. The
    // concrete floor is supplied by the terrain, with no overlapping faces.
    front(25.9,-24,24,.6,7,0x494d51,siding);
    for (const s of [-1,1]) {
      const u = s<0 ? -38 : 0, v=u+38;
      p.face([25.99,0,u],[25.99,0,v],[25.99,11.89,v],[25.99,11.89,u],inside,wall);
      p.face([25.99,11.89,u],[25.99,11.89,v],[25.99,height(v),v],[25.99,height(u),u],inside,siding);
      p.face([-25.1,10.3,v],[-25.1,10.3,u],[-25.1,height(u),u],[-25.1,height(v),v],inside,siding);
      const x = 25.98*s;
      p.face([x,0,37.98*s],[-x,0,37.98*s],[-x,12,37.98*s],[x,12,37.98*s],inside,wall);
      for (const a of [-21,-9,3,15,25]) p.box(a,5.96,37.5*s,.35,11.95,.91,0x2a2f35);
      const a = s===1?14.9:-38, b = s===1?38:-14.9;
      p.face([-25.18,0,b],[-25.18,0,a],[-25.18,10.31,a],[-25.18,10.31,b],inside,siding);
      p.box(-25.35,5.2,14.9*s,.38,10.4,.14,0x32363a);
    }
    for (const a of [-21,-9,3,15,25]) p.box(a,11.89,0,.38,.31,76,0x222529);
  }
}

export function tower(p:Batch) {
  // Control cab silhouette, tapered panes and two access walks after
  // the renovated Barkley tower in the FAA's 2025 PAH photos, B-20/21.
  const steel = 0x40474a;
  for (const s of [-1,1]) {
    const d=5.75*s;
    p.face([-d,0,-d],[-d,0,d],[-d,29.1,d],[-d,29.1,-d],paint,shaft);
    p.face([-d,0,d],[d,0,d],[d,29.1,d],[-d,29.1,d],paint,shaft);
    p.box(-d,14.5,d,.22,29,.22,0x989a95);
    p.box(d,14.5,d,.22,29,.22,0x989a95);
  }
  p.box(0,29.3,0,12.86,.59,12.86,0xb9b6ac);
  p.box(13.04,2.25,3.4,14.6,4.5,24,0xaa9f8e);
  p.box(13.04,4.64,3.4,15.12,.31,24.52,0x656d70);
  for (const s of [-1,1]) {
    const z=3.4+s*12.02;
    const a=s>0?5.74:20.34,b=s>0?20.34:5.74;
    p.face([a,0,z],[b,0,z],[b,4.53,z],[a,4.53,z],paint,wall);
    p.box(13,5.17,s*5.3,3.2,.97,3.6,0x898f91);
    p.box(13,5.66,s*5.3,2.7,.24,2.8,0x495052);
  }
  p.face([5.7,0,5.73],[5.7,0,15.4],[5.7,4.52,15.4],[5.7,4.52,5.73],paint,wall);

  for (const z of [-4,-2,2,4,7,9,11,13]) {
    p.box(z<6?-7:4.77,.57,z,.17,1.14,.17,0xd79935);
  }

  const rim = (i:number,y:number,r:number):Point => {
    const a = (i+.5)*Math.PI/4;
    return [Math.cos(a)*r, y, Math.sin(a)*r];
  };
  const band = (h:number,r:number,y:number,t:number,ink:number,tile=white) => {
    for (let i=0;i<8;i++)
      p.face(rim(i+1,h,r),rim(i,h,r),rim(i,y,t),rim(i+1,y,t),ink,tile);
  };
  const slab = (h:number,r:number,y:number,t:number,ink:number) => {
    band(h,r,y,t,ink);
    for (let i=0;i<8;i+=2) {
      p.face([0,y,0],rim(i+2,y,t),rim(i+1,y,t),rim(i,y,t),ink);
      p.face([0,h,0],rim(i,h,r),rim(i+1,h,r),rim(i+2,h,r),ink);
    }
  };
  slab(29.54,6.72,30.35,8.75,steel);
  band(30.34,5.87,31.87,5.87,0x242a2f);
  band(31.87,5.87,36.7,7.29,paint,cab);
  slab(36.7,7.29,38,7.29,steel);
  slab(37.96,7.47,38.15,7.47,0x969d9c);
  for (let i=0;i<8;i++) {
    p.face(rim(i-.026,31.8,5.91),rim(i-.055,31.8,5.91),
      rim(i-.055,36.8,7.37),rim(i-.026,36.8,7.37),steel);
    p.face(rim(i+.026,31.8,5.94),rim(i-.026,31.8,5.94),
      rim(i-.026,36.8,7.38),rim(i+.026,36.8,7.38),0x8d9395);
  }
  for (const [height,radius] of [[30.35,8.57],[38.15,7.15]] as const) {
    for (const top of [height+.58,height+1.13]) {
      band(top-.098,radius,top,radius,steel);
      for (let i=0;i<8;i++) {
        const r=radius-.07;
        p.face(rim(i,top-.098,r),rim(i+1,top-.098,r),rim(i+1,top,r),rim(i,top,r),steel);
        p.face(rim(i+1,top,radius),rim(i,top,radius),rim(i,top,r),rim(i+1,top,r),steel);
      }
    }
    for (let i=0;i<8;i++) {
      const [x,y,z]=rim(i,height+.57,radius);
      p.box(x,y,z,.114,1.19,.114,steel);
      p.box(...rim(i+.5,height+.57,radius*Math.cos(Math.PI/8)),.086,1.19,.086,steel);
    }
  }
  p.box(0,38.6,0,3.84,1,3.94,0x7e827c);
  for (const [x,z,h] of [[1.1,-.9,6.1],[-3.65,3.82,3.2],[2.8,3.62,2.21]] as const) {
    p.box(x,38.12+h*.5,z,.14,h,.14,0x777f81);
    p.box(x,38.17+h,z,.22,.21,.22,0xb45137);
  }
}

function fixtures(p:Batch) {
  p.x=p.z=0;
  for (let z=-1440;z<=1440;z+=60) for (const side of [-1,1]) {
    p.box(side*40,.24,z,.65,.48,.65,0xffe4a6);
    p.box(side*42,.55,z,.22,1.1,.22,0xd2c5a3);
  }
  for (const light of APPROACH_LIGHTS) {
    const x = light.x-BASE.x, z = light.z-BASE.z;
    p.box(x,.29,z,.15,.58,.15,0x8a8c87);
    p.box(x,.73,z,1.2,.45,.82,0xddddcf);
    p.box(x,.73,z-.43,1.14,.31,.06,0x262525);
  }
}

export function apronGeometry() {
  const p = new Batch();
  p.x=HANGAR.x;
  for(let i=-3;i<=3;i++) {
    p.z=i*HANGAR.pitch;
    hangar(p,i+4,HANGAR.open.includes(i));
  }
  p.x=TOWER.x;
  p.z=TOWER.z;
  tower(p);
  fixtures(p);
  return p.finish();
}

export function buildings() {
  const map=new T.TextureLoader().load(new URL("./apron.webp",import.meta.url).href);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const mesh=new T.Mesh(apronGeometry(), new T.MeshStandardMaterial({ map,vertexColors:true,roughness:.76 }));
  mesh.name="Airfield structures";
  mesh.position.set(BASE.x,BASE.height,BASE.z);
  return mesh;
}
