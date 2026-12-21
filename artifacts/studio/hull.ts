import {Vector3,Triangle} from "three";import {ConvexHull} from "three/examples/jsm/math/ConvexHull.js";
// Maximum distance to the convex hull, in metres. A linear functional
// (signed clearance above a plane) has the same extrema on a mesh as on
// its convex hull. By Cauchy-Schwarz the two directed distances bound
// clearance error for every pitch and bank, including inverted attitudes.
function maxGap(from: Vector3[], to: Vector3[]) {
  const hull = new ConvexHull().setFromPoints(to);
  const faces = hull.faces.map(({edge}) => new Triangle(
    edge.vertex.point, edge.next.vertex.point, edge.prev.vertex.point,
  ));
  const closest = new Vector3();
  let worst = 0;
  for (const p of from) {
    if (hull.containsPoint(p)) continue;
    let d = Infinity;
    for (const f of faces) d = Math.min(d, p.distanceToSquared(f.closestPointToPoint(p, closest)));
    worst = Math.max(worst, d);
  }
  return Math.sqrt(worst);
}
import {GEAR_LAYOUT} from "../../src/sim/gear-geometry"
import {readFileSync} from "node:fs"; import {AIRFRAMES, type Airframe} from "../../src/sim/airframes";
type Point = [number, number, number];

/**
 * Every vertex and triangle of a model in body axes -- right, up, nose -- as
 * the airframe says to read it: the file turned by its yaw.
 */
function modelMesh(frame: Airframe): { vertices: Point[]; triangles: [number, number, number][] } {
  const facing = frame.modelYawDeg === 180 ? -1 : 1;
  const buffer = readFileSync(`public${frame.model}`);
  const jsonLength = buffer.readUInt32LE(12);
  const gltf = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString("utf8")) as {
    scenes: Array<{ nodes: number[] }>;
    nodes: Array<{ mesh?: number; translation?: [number, number, number]; children?: number[] }>;
    meshes: Array<{ primitives: Array<{ attributes: { POSITION: number }; indices?: number }> }>;
    accessors: Array<{ bufferView: number; byteOffset?: number; count: number; componentType: number }>;
    bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
  };
  const start = 20 + jsonLength + 8;
  const vertices: Point[] = [];
  const triangles: [number, number, number][] = [];
  const visit = (index: number, at: Point) => {
    const node = gltf.nodes[index]!;
    const t = node.translation ?? [0, 0, 0];
    const here: Point = [at[0] + t[0], at[1] + t[1], at[2] + t[2]];
    for (const primitive of node.mesh === undefined ? [] : gltf.meshes[node.mesh]!.primitives) {
      const first = vertices.length;
      const accessor = gltf.accessors[primitive.attributes.POSITION]!;
      const view = gltf.bufferViews[accessor.bufferView]!;
      const offset = start + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      const stride = view.byteStride ?? 12;
      for (let i = 0; i < accessor.count; i += 1) {
        const x = buffer.readFloatLE(offset + i * stride) + here[0];
        const y = buffer.readFloatLE(offset + i * stride + 4) + here[1];
        const z = buffer.readFloatLE(offset + i * stride + 8) + here[2];
        // Model +x is left, so right is -x; the yaw flips x and z together.
        vertices.push([-x * facing, y, z * facing]);
      }
      if (primitive.indices === undefined) continue;
      const indices = gltf.accessors[primitive.indices]!;
      const indexView = gltf.bufferViews[indices.bufferView]!;
      const indexOffset = start + (indexView.byteOffset ?? 0) + (indices.byteOffset ?? 0);
      const wide = indices.componentType === 5125;
      const read = (i: number) => (wide ? buffer.readUInt32LE(indexOffset + i * 4) : buffer.readUInt16LE(indexOffset + i * 2));
      for (let i = 0; i + 2 < indices.count; i += 3) triangles.push([first + read(i), first + read(i + 1), first + read(i + 2)]);
    }
    for (const child of node.children ?? []) visit(child, here);
  };
  for (const root of gltf.scenes[0]!.nodes) visit(root, [0, 0, 0]);
  return { vertices, triangles };
}

for (const [id,frame] of Object.entries(AIRFRAMES)){
 const {vertices:v,triangles:t}=modelMesh(frame);
 v.forEach(p=>p.forEach((x,i)=>p[i]=x-frame.cg[i]!))
 function minPt(l:number,u:number,z:number){
 const dot=(p:Point)=>p[0]*l+p[1]*u+p[2]*z
 const p=v.reduce((best,p)=>dot(p)<dot(best)?p:best)
 return p.map(n=>+n.toFixed(2)).join(',')
 }
 function vertical(x:number,z:number){
 let h=Infinity,top=-Infinity
 for(const [i,j,k] of t){
  const [a,b,c]=[v[i]!,v[j]!,v[k]!]
  const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2]
  const det=dx*ez-dz*ex
  if(Math.abs(det)<1e-10)continue
  const s=((x-a[0])*ez-(z-a[2])*ex)/det
  const r=((z-a[2])*dx-(x-a[0])*dz)/det
  if(s<0||r<0||s+r>1)continue
  const y=a[1]+(b[1]-a[1])*s+(c[1]-a[1])*r
  h=Math.min(h,y);top=Math.max(top,y)
 }
 return h.toFixed(2)+'..'+top.toFixed(2)
 }
 const points=v.map(p=>new Vector3(...p))
 const probes=GEAR_LAYOUT[id].probes.map(p=>new Vector3(...p))
 const nearPts=probes.map(p=>Math.min(...points.map(a=>p.distanceTo(a))))
 const high=Math.max(...nearPts)
 console.log(id,maxGap(points,probes).toFixed(4),high.toFixed(4),probes[nearPts.indexOf(high)]?.toArray())
 let extra=[]
 for(let i=0;i<30;i++){
  const hull=new ConvexHull().setFromPoints(probes)
  const faces=hull.faces.map(({edge})=>new Triangle(edge.vertex.point,edge.next.vertex.point,edge.prev.vertex.point))
  let max=0,worst
  const q=new Vector3()
  for (const pt of points) {
   if(hull.containsPoint(pt))continue
   let d=Infinity
   for (const f of faces)d=Math.min(d,pt.distanceTo(f.closestPointToPoint(pt,q)))
   if(d>max){max=d;worst=pt}
  }
  if(max<.045)break
  const [x,y,z]=worst.toArray().map(x=>+x.toFixed(2))
  extra.push([Math.abs(x),y,z])
  probes.push(new Vector3(Math.abs(x),y,z),new Vector3(-Math.abs(x),y,z))
 }
 console.log(JSON.stringify(extra))
}
