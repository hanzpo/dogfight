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
 const [main, nose, half]=({
 f16c:[-.95,4.34,1.18],mig29a:[-1.1,5.05,1.68],fa18c:[-1.24,5.02,1.56],f15c:[-1.32,5.74,1.73],su27s:[-1.46,6.25,2.1],m2000c:[-.88,4.19,1.54],f5e:[-.96,4.24,1.57],jas39c:[-.82,4.11,1.21]})[id]!
 console.log(id,main,nose,half,'nose',vertical(0,nose),'main',vertical(half,main),vertical(.7*half,main),vertical(.5*half,main))
 let set=new Set<string>()
 for(const [a,b,c] of [[0,1,0],[0,1,.15],[0,1,.24],[0,1,.4],[0,1,1],[0,1,-.2],[0,1,-1],[.24,1,0],[.7,1,0],[1,0,0],[1,-1,0],[0,-1,0],[0,-1,-.5],[.4,1,.5],[.4,1,-.5]]) set.add(minPt(a,b,c))
 console.log([...set].join(' / '))
}
