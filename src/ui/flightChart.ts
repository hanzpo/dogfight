import { clamp } from "../math";
import { BASE, fieldElevation, HANGAR, TOWER } from "../sim/airfield";
import { roadNetwork } from "../sim/roads";
import { FEATURES } from "../sim/landforms";
import { AIRBASES, designators, LANDMARKS, MAIN_BASE, toWorld, WORLD } from "../sim/world";
import { FLIGHT_RADIUS, type MapPoint } from "../sim/practice";
import { TERRAIN_EXTENT_M, TERRAIN_GRID_STEP_M } from "../sim/terrain";

export type MapSize = { width:number; height:number };
export type ChartView = MapPoint & { span:number };
export type Pixel = { x:number; y:number };
export const MIN_SPAN = 240;
export const MAX_SPAN = FLIGHT_RADIUS * 2.25;
export const FIELD_VIEW: ChartView = { x:BASE.x, z:BASE.z-2000, span:10000 };

export const AIRPORT_VIEW: ChartView = { x:BASE.x+100,z:BASE.z,span:3600 };

export function centreOnPlane(plane:MapPoint,span:number,onGround:boolean) {
  return frameChart(plane,Math.min(span,onGround ? 530 : 10000));
}

// The smaller dimension sets the scale. A metre runs the same number of
// pixels in either direction, even as a phone turns between orientations.
export function scale(view: ChartView, size: MapSize) {
  return Math.max(1, Math.min(size.width,size.height)) / view.span;
}

export function onChart(view: ChartView, size: MapSize, point: MapPoint): Pixel {
  const k = scale(view,size);
  return { x:size.width/2+(point.x-view.x)*k, y:size.height/2+(point.z-view.z)*k };
}

export function worldPoint(view: ChartView, size: MapSize, pixel: Pixel): MapPoint {
  const k = scale(view,size);
  return { x:view.x+(pixel.x-size.width/2)/k, z:view.z+(pixel.y-size.height/2)/k };
}

export function frameChart(centre: MapPoint, span:number): ChartView {
  return {
    x:clamp(centre.x,WORLD.x-FLIGHT_RADIUS,WORLD.x+FLIGHT_RADIUS),
    z:clamp(centre.z,WORLD.z-FLIGHT_RADIUS,WORLD.z+FLIGHT_RADIUS),
    span:clamp(span, MIN_SPAN, MAX_SPAN),
  };
}

export function zoomChart(view: ChartView, size: MapSize, factor: number, anchor: Pixel) {
  const pivot = worldPoint(view,size,anchor);
  const span = clamp(view.span*factor,MIN_SPAN,MAX_SPAN);
  return frameChart({
    x:pivot.x+(view.x-pivot.x)*span/view.span,
    z:pivot.z+(view.z-pivot.z)*span/view.span,
  }, span);
}

// Both fingers control one transform. Keep the original midpoint under the
// moving midpoint while their separation controls zoom.
export function pinchChart(view: ChartView, size:MapSize, a:Pixel, b:Pixel, c:Pixel, d:Pixel) {
  const centre = {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const ratio = Math.max(8,Math.hypot(a.x-b.x,a.y-b.y))/Math.max(8,Math.hypot(c.x-d.x,c.y-d.y));
  const next = zoomChart(view,size,ratio,centre);
  const k=scale(next,size);
  return frameChart({
    x:next.x+(centre.x-(c.x+d.x)/2)/k,
    z:next.z+(centre.y-(c.y+d.y)/2)/k,
  },next.span);
}

export function frameAll(points: readonly MapPoint[]): ChartView {
  let left = FIELD_VIEW.x-5000, right = FIELD_VIEW.x+5000;
  let top = FIELD_VIEW.z-5000, bottom = FIELD_VIEW.z+5000;
  for (const p of points) {
    left = Math.min(left,p.x-1200);
    right = Math.max(right,p.x+1200);
    top = Math.min(top,p.z-1200);
    bottom = Math.max(bottom,p.z+1200);
  }
  const span = Math.max(right-left,bottom-top);
  return frameChart({x:(left+right)/2,z:(top+bottom)/2}, Math.max(span,(span-2400)*1.17));
}

export function chartStep(pxPerMetre: number) {
  const unit = 10**Math.floor(Math.log10(80/pxPerMetre));
  return [1,2,5,10].find(i=>unit*i*pxPerMetre >= 80)! * unit;
}

// Keep the scale clear of the chart tools even when they wrap onto two rows.
export function scaleBar(k:number,width:number) {
  const max = Math.max(40,width-124)/k;
  const step = chartStep(k);
  if (step<=max) return step;
  const unit = 10**Math.floor(Math.log10(max));
  return unit*(max>=5*unit ? 5 : max>=2*unit ? 2 : 1);
}

export const ROADS = roadNetwork().paths.map(({points, halfWidth}) => ({
  d: "M" + points.map(([x,z]) => Math.round(x) + " " + Math.round(z)).join("L"),
  width: 2*halfWidth,
}));

// Store one height per terrain vertex. Reuse this small array between edits.
// Each chart sample uses the same triangle diagonal as the 3D terrain.
const half = TERRAIN_EXTENT_M / 2;
const step = TERRAIN_GRID_STEP_M;
const cells = Math.round(TERRAIN_EXTENT_M / step);
const stride = cells+1;
let heights: Float64Array | undefined;
let shading: Float32Array | undefined;

function elevationGrid() {
  if (heights) return heights;
  const data = new Float64Array(stride*stride);
  for (let j=0;j<=cells;j++) for (let i=0;i<=cells;i++) {
    data[j*stride+i] = fieldElevation(i*step-half,j*step-half);
  }
  // Interpolate the lighting across shared vertices. The actual elevations
  // and contour lines still use the exact face under the pointer.
  shading = new Float32Array(data.length);
  for (let j=1;j<cells;j++) for (let i=1;i<cells;i++) {
    const v=j*stride+i;
    shading[v]=clamp((data[v+1]!-data[v-1]!+data[v+stride]!-data[v-stride]!)*.19,-39,51);
  }
  heights = data;
  return data;
}

interface ReliefSample {
  h: number;
  slope: number;
  light: number;
}

function sample(data: Float64Array, i:number, j:number, out:ReliefSample) {
  const x = Math.floor(i), z = Math.floor(j);
  if (x<0 || z<0 || x>=cells || z>=cells) {
    out.h = NaN;
    return;
  }
  const fx=i-x, fz=j-z, near=fx+fz <= 1;
  const a = z*stride+x;
  const corner = data[near ? a : a+stride+1]!;
  const dx=data[a+1]!-corner, dz=data[a+stride]!-corner;
  out.h = corner+dx*(near ? fx : 1-fz)+dz*(near ? fz : 1-fx);
  out.slope = Math.abs(dx)+Math.abs(dz);
  const shade = shading!;
  const row = shade[a]!*(1-fx)+shade[a+1]!*fx;
  const next = shade[a+stride]!*(1-fx)+shade[a+stride+1]!*fx;
  out.light = row*(1-fz)+next*fz;
}

export function chartElevation({x,z}: MapPoint) {
  const out = {h:0,slope:0,light:0};
  sample(elevationGrid(),(x+half)/step,(z+half)/step,out);
  return out.h;
}

// A shaded relief chart. Contours follow terrain height, with subpixel
// lines suppressed at the wider scales. The water has its own depth ramp.
export function drawRelief(rgba: Uint8ClampedArray, width:number, height:number, view: ChartView) {
  const data = elevationGrid();
  const s = {h:0,slope:0,light:0};
  const cell = view.span/Math.min(width,height)/step;
  const x0 = (view.x+half)/step-cell*(width-1)*.5;
  const z0 = (view.z+half)/step-cell*(height-1)*.5;
  let at=0;
  for (let y=0;y<height;y++) {
    const j=z0+y*cell;
    for (let x=0;x<width;x++) {
      sample(data,x0+x*cell,j,s);
      if (!Number.isFinite(s.h)) {
        rgba[at++]=10; rgba[at++]=25; rgba[at++]=36;
      } else if (s.h <= 0) {
        const shore = 1 / (1-s.h/50);
        rgba[at++]=13+shore*14;
        rgba[at++]=50+shore*43;
        rgba[at++]=71+shore*43;
      } else {
        const t = Math.min(1,s.h*.00085);
        const change = s.slope*cell;
        const contour = Math.abs(s.h - Math.round(s.h/100)*100);
        const ink = change > 0 && change < 40 ? Math.max(0,1-contour/(change*.82))*13 : 0;
        const light = s.light-ink;
        rgba[at++]=51+t*98+light;
        rgba[at++]=80+t*64+light;
        rgba[at++]=77+t*48+light;
      }
      rgba[at++]=255;
    }
  }
}

/** Named landforms and landmarks. Broad ones show on the overview, the rest from about 50 km across. */
export const PLACES: readonly (MapPoint & { name:string; scale:number })[] = [
  ...FEATURES.flatMap(f => f.name && f.label ? [{
    name:f.name, x:f.label[0], z:f.label[1],
    scale:["volcano","fjord","plateau","canyon","reservoir"].includes(f.kind) ? .0045 : .011,
  }] : []),
  ...LANDMARKS.flatMap(m => m.name && ["town","bridge","windfarm"].includes(m.kind) ? [{
    name:m.name, x:m.x, z:m.z, scale:m.kind === "town" ? .0045 : .011,
  }] : []),
];

export interface ChartMarker extends Pixel {
  id:number;
  index:number;
  selected:boolean;
}

interface Box extends Pixel { width:number; height:number }

// Text labels follow the pins. At overview scales omit any number that
// would hide another pin, the aircraft, the airfield label or a control.
export function chartLabels(size: MapSize, markers: ChartMarker[], own: Pixel | undefined, base: Pixel, k:number, reserved?: Box) {
  const occupied: Box[] = [
    {x:0,y:0,width:43,height:53},
    {x:size.width-96,y:size.height-190,width:96,height:190},
    {x:0,y:size.height-41,width:Math.max(65,scaleBar(k,size.width)*k+21),height:41},
    {x:size.width/2-12,y:size.height/2-12,width:24,height:24},
  ];
  if (reserved) occupied.push(reserved);
  if (own) occupied.push({x:own.x-16,y:own.y-16,width:32,height:32});
  for (const p of markers) {
    const r=p.selected ? 18 : 11;
    occupied.push({x:p.x-r,y:p.y-r,width:2*r,height:2*r});
  }
  const overlaps = (a:Box,b:Box) => a.x < b.x+b.width && a.x+a.width > b.x && a.y < b.y+b.height && a.y+a.height > b.y;
  const airport: (Box & {text:string; key:string})[] = [];
  const places: (Box & {text:string; key:string})[] = [];
  const name = (text:string, positions: Pixel[], key=text, into=airport, glyph=7) => {
    const width = text.length*glyph+6, height = 16;
    for(const pos of positions) {
      const box = {x:pos.x-width/2,y:pos.y-height/2,width,height,text,key};
      if (box.x<2 || box.y<2 || box.x+width>size.width-2 || box.y+height>size.height-2 ||
          occupied.some(b=>overlaps(b,box))) continue;
      into.push(box);
      occupied.push(box);
      break;
    }
  };
  const project=(x:number,z:number)=>({x:base.x+x*k,y:base.y+z*k});
  const at=(b:typeof MAIN_BASE,u:number,v:number)=>{
    const p=toWorld(b,u,v);
    return project(p.x-BASE.x,p.z-BASE.z);
  };
  if (k<.04) {
    for (const b of AIRBASES) {
      const c=at(b,0,0), half=(b.name.length*7+6)/2+14;
      name(b.name,[{x:c.x+half,y:c.y},{x:c.x-half,y:c.y},{x:c.x,y:c.y+22},{x:c.x,y:c.y-22}]);
    }
  } else {
    for (const b of AIRBASES) {
      if (b===MAIN_BASE) continue;
      const [landing,reciprocal]=designators(b);
      for (const [text,v] of [[landing,-1],[reciprocal,1]] as const) {
        const end=at(b,0,v*(b.halfLength+14/k));
        name(text,[end],b.id+text);
      }
      const c=at(b,(b.apron.u1+90+14/k),(b.apron.v0+b.apron.v1)/2);
      name(b.name,[c,at(b,-(b.halfWidth+80+40/k),0)]);
    }
    for (const side of [-1,1]) {
      const end=project(-BASE.halfWidth,side*(BASE.halfLength-94));
      const off=project(0,side*BASE.halfLength);
      // On narrow landscape phones the lower threshold can be behind
      // the scale bar. Try the margin along the strip before dropping it.
      const left=end.x-17;
      name(side<0?"18":"36",[
        {x:left,y:end.y},{x:off.x,y:off.y+side*14},
        {x:left,y:end.y-side*19},{x:left,y:end.y-side*37},
        {x:base.x+260*k+17,y:end.y},
      ]);
    }
    if (k>=.15) {
      const tower=project(TOWER.x+20,TOWER.z);
      name("TWR",[{x:tower.x+20,y:tower.y}]);
    }
    if (k>=.30) for (let i=-3;i<=3;i++) name(String(i+4),[project(HANGAR.x,i*HANGAR.pitch)]);
  }
  const labels = new Map<number,Box>();
  for (const p of markers.slice().sort((a,b)=>Number(b.selected)-Number(a.selected))) {
    if (p.x<0 || p.x>size.width || p.y<0 || p.y>size.height) continue;
    const gap=p.selected ? 20 : 12;
    for (const [dx,dy] of [[gap,-17],[-gap-20,-17],[gap,1],[-gap-20,1],[-10,-gap-16],[-10,gap]] as const) {
      const box = {x:p.x+dx,y:p.y+dy,width:20,height:16};
      if (box.x<2 || box.y<2 || box.x+22>size.width || box.y+18>size.height || occupied.some(b=>overlaps(b,box))) continue;
      occupied.push(box);
      labels.set(p.id,box);
      break;
    }
  }
  for (const place of PLACES) {
    if (k < place.scale) continue;
    const c = project(place.x-BASE.x,place.z-BASE.z), side = place.name.length*3+12;
    name(place.name,[c,{x:c.x,y:c.y-20},{x:c.x,y:c.y+20},{x:c.x+side,y:c.y},{x:c.x-side,y:c.y}],place.name,places,6);
  }
  return {airport, numbers:labels, places};
}
