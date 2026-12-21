import { clamp } from "../math";

type Point = [x:number, z:number];

export const ROAD_HALF_WIDTH = 6;

// Keep the existing alignment through the valley and past the apron.
// The vehicles use this continuous stretch of the road, in world metres.
export function roadX(z:number) {
  const t = clamp((z + 850) / 1100, 0, 1);
  const bend = t*t*(3 - 2*t);
  return (-3790 - .16*z)*(1 - bend) - 3620*bend + 105*Math.sin(z/355);
}

// Round the bends between consecutive midpoints. Subdivide more tightly
// as the deviation from the chord grows, down to 36 cm on a hairpin.
function curves(points:Point[]):Point[] {
  const path:Point[] = [];
  for (let i=0; i<points.length; i++) {
    const [x,z] = points[i]!;
    const a = points[i-1] ?? points[i]!;
    const b = points[i+1] ?? points[i]!;
    const x0 = (a[0]+x)/2, z0 = (a[1]+z)/2;
    const x1 = (b[0]+x)/2, z1 = (b[1]+z)/2;
    const bend = i===0 || i===points.length-1 ? 0 : Math.hypot(x-(x0+x1)/2,z-(z0+z1)/2);
    const steps = Math.ceil(Math.max(1,Math.sqrt(bend/.72),Math.hypot(x1-x0,z1-z0)/85));
    for (let j=0; j<steps; j++) {
      const t = j/steps, s = 1-t;
      path.push([s*s*x0 + 2*s*t*x + t*t*x1, s*s*z0 + 2*s*t*z + t*t*z1]);
    }
  }
  path.push(points.at(-1)!);
  return path;
}

function routes() {
  const at = (z:number):Point => [roadX(z),z];
  const valley:Point[] = [];
  for (let z=-4200; z<=2850; z+=25) valley.push(at(z));
  const junction = at(-2675);

  // The peninsula and the west shore meet at the same crossroads.
  const peninsula = curves([
    valley[0]!, [-3000,-4660], [-2880,-4730], [-2490,-5200], [-2410,-5800],
    [-2360,-6200], [-2450,-6880], [-2420,-8040], [-2180,-8750], [-1730,-9120],
    [-1030,-9220], [-420,-9040], [560,-8480], [1310,-7950], [1280,-7250],
    [710,-6640], [-330,-6600], [-940,-6290], [-1570,-6850], [-1940,-6200],
    [-2010,-5210], [-2260,-4460], [-2730,-3590], [-2870,-3070], [-3190,-2750], junction,
  ]);
  const perimeter = curves([
    valley.at(-1)!, [-3550,3190], [-3710,3450], [-4030,3510], [-4370,3500],
    [-4600,3430], [-4710,3200], [-4820,2470], [-4910,1530], [-5000,1030],
    [-5150,740], [-5360,245], [-5490,-441], [-5540,-1360], [-5770,-2070],
    [-5500,-2670], [-4820,-2900], [-4170,-2680], junction,
  ]);
  const bay = curves([
    [-5700,-1913], [-6160,-2100], [-6650,-2180], [-7080,-2040], [-6940,-1700],
    [-6670,-1520], [-6190,-1210], [-6150,-800], [-6230,-300], [-6000,300],
    [-5860,1060], [-5610,1180], [-5430,1050], [-5180,1540], [-5000,2170], [-4787,2685],
  ]);
  const coast = curves([
    [-5892,850], [-5950,1910], [-6160,2420], [-6390,3210], [-6590,3510],
    [-7210,3640], [-8090,3590], [-8970,3520], [-9510,3690], [-9990,4480],
    [-10530,5350], [-11080,5810], [-11430,6290], [-12040,6690], [-12750,7580],
    [-13570,8040], [-14330,8200], [-15240,8380], [-16210,8300], [-16640,8590],
    [-15700,8650], [-14820,8610], [-14150,8670], [-13460,8280], [-12440,7750],
    [-11840,6920], [-11020,6300], [-10320,5550], [-10171,4771],
  ]);
  const access = curves([[-3872,1183],[-3736,1183],at(1225)]);
  return [valley, peninsula, perimeter, bay, coast, access].map(points => ({
    points, halfWidth: points === access ? 4 : ROAD_HALF_WIDTH,
  }));
}

// A spatial index shared with the terrain material. Include a margin so
// pixels straddling a cell boundary can filter both sides of the road.
export const ROAD_GRID = { x:-17280, z:-10240, spacing:160, side:128, margin:24 } as const;

type Segment = {
  x:number; z:number; dx:number; dz:number;
  length:number; offset:number; halfWidth:number;
};

const col = (x:number) => Math.floor((x-ROAD_GRID.x)/ROAD_GRID.spacing);
const row = (z:number) => Math.floor((z-ROAD_GRID.z)/ROAD_GRID.spacing);

function indexRoads() {
  const paths = routes();
  const { side, margin } = ROAD_GRID;
  const cells: (Segment[] | undefined)[] = new Array(side * side);
  for (const {points,halfWidth} of paths) {
    let offset = 0;
    for (let i=1; i<points.length; i++) {
      const [x,z] = points[i-1]!, [u,v] = points[i]!;
      const length = Math.hypot(u-x,v-z);
      const segment = { x,z, dx:(u-x)/length, dz:(v-z)/length, length,offset,halfWidth };
      offset += length;
      const left = col(Math.min(x,u)-margin), right = col(Math.max(x,u)+margin);
      const top = row(Math.min(z,v)-margin), bottom = row(Math.max(z,v)+margin);
      for (let j=top; j<=bottom; j++) for (let k=left; k<=right; k++)
        (cells[j*side+k] ??= []).push(segment);
    }
  }
  return { paths, cells };
}

let roads:ReturnType<typeof indexRoads> | undefined;
export function roadNetwork() {
  return roads ??= indexRoads();
}

export function onRoad(x:number,z:number) {
  const i = col(x), j = row(z), side = ROAD_GRID.side;
  if (i<0 || j<0 || i>=side || j>=side) return false;
  const segments = roadNetwork().cells[i+j*side];
  if (!segments) return false;
  for (const seg of segments) {
    const u = x-seg.x, v = z-seg.z;
    const t = clamp(u*seg.dx+v*seg.dz,0,seg.length);
    if ((u-t*seg.dx)**2 + (v-t*seg.dz)**2 <= seg.halfWidth**2) return true;
  }
  return false;
}
