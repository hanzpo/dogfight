import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groundAt } from "../sim/airfield";
import { MAX_MARKERS, RING_RADIUS, type PracticeKind, type PracticeObject } from "../sim/practice";
import type { Vehicle } from "../sim/sortie";

const ORANGE = 0xf45620, CANVAS = 0xf5ebd0, STEEL = 0x354046, SEAM = 0x9e3716;
type Paint = number | ((x:number, y:number, z:number) => number);

// Split the vertices at paint edges so contrasting panels meet on a single
// surface. There are no overlapping transparent decals or extra draw calls.
function painted(source: T.BufferGeometry, paint: Paint) {
  const geo = source.index ? source.toNonIndexed() : source;
  const v = geo.getAttribute("position");
  const colours = new T.BufferAttribute(new Float32Array(v.count * 3),3);
  const ink = new T.Color();
  for (let i=0; i<v.count; i+=3) {
    ink.setHex(typeof paint === "number" ? paint : paint(
      (v.getX(i)+v.getX(i+1)+v.getX(i+2))/3,
      (v.getY(i)+v.getY(i+1)+v.getY(i+2))/3,
      (v.getZ(i)+v.getZ(i+1)+v.getZ(i+2))/3,
    ));
    for (let j=i;j<i+3;j++) colours.setXYZ(j,ink.r,ink.g,ink.b);
  }
  geo.deleteAttribute("uv");
  geo.setAttribute("color",colours);
  return geo;
}

function bullseye() {
  // The shallow drum works as a floating marker over open water.
  const pieces = [painted(new T.CylinderGeometry(17,18,3,48,1,true).translate(0,-.6,0),STEEL)];
  const radii = [0,3.7,7.5,11,14.5,17];
  for (let i=1;i<radii.length;i++) {
    const face = i === 1 ? new T.CircleGeometry(radii[i],48)
      : new T.RingGeometry(radii[i-1],radii[i],48);
    pieces.push(painted(face.rotateX(-Math.PI/2).translate(0,.9,0),i%2 ? ORANGE : CANVAS));
  }
  return mergeGeometries(pieces);
}

function balloon() {
  const envelope = new T.SphereGeometry(12,32,16);
  const pos = envelope.getAttribute("position");
  for (let i=0;i<pos.count;i++) {
    const y = pos.getY(i);
    const seam = i%33%4 === 0 ? .968 : 1;
    const radius = seam * (1 + .022 * Math.min(y,0));
    pos.setXYZ(i,pos.getX(i)*radius,y*1.17,pos.getZ(i)*radius);
  }
  envelope.computeVertexNormals();
  return mergeGeometries([
    painted(envelope,(x,y,z) => {
      if (y < -12.5) return SEAM;
      if (Math.abs(y) < 3) return ORANGE;
      const sector = Math.floor(Math.atan2(z,x) * 4 / Math.PI);
      return Math.abs(sector)%2 ? ORANGE : CANVAS;
    }),
    painted(new T.CylinderGeometry(3,1,3,16).translate(0,-14,0),SEAM),
    painted(new T.CylinderGeometry(.7,1,2,8).translate(0,-16.5,0),STEEL),
    painted(new T.BoxGeometry(1.2,10,.3).rotateX(-.5).translate(0,-21,2.4),CANVAS),
  ]);
}

function ring() {
  // Local +Z is the plane normal, just as in the swept crossing test.
  const tube = 2.6;
  return painted(new T.TorusGeometry(RING_RADIUS+tube,tube,8,96),(x,y) => {
    const sector = Math.floor(Math.atan2(y,x)*48/Math.PI+96)%24;
    return sector === 0 || sector === 23 ? STEEL : Math.floor(sector/4)%2 ? ORANGE : CANVAS;
  });
}

function instance(kind: PracticeKind) {
  const geometry = kind === "Ring" ? ring() : kind === "Balloon" ? balloon() : bullseye();
  const material = new T.MeshStandardMaterial({vertexColors:true, roughness:.74, metalness:.04});
  const mesh = new T.InstancedMesh(geometry,material,MAX_MARKERS);
  mesh.name = kind;
  mesh.count = 0;
  return mesh;
}

const up = new T.Vector3(0,1,0);

export class PracticeField extends T.Group {
  private batches = new Map<PracticeKind,T.InstancedMesh>();
  private previous: PracticeObject[] = [];
  private pose = new T.Object3D();

  // Snapshot objects change each frame, but the transforms only change on
  // map edits, resets and hits. Keep the GPU buffers intact between those.
  update(objects: readonly Vehicle[]) {
    const visible = objects.filter((v): v is PracticeObject => "id" in v && v.cleared === undefined);
    if (visible.length === this.previous.length && visible.every((v,i) => {
      const p = this.previous[i]!;
      return v.kind === p.kind && v.x === p.x && v.y === p.y && v.z === p.z && v.yaw === p.yaw;
    })) return;
    this.previous = visible;
    for (const mesh of this.batches.values()) mesh.count = 0;
    const pose = this.pose;
    for (const v of visible) {
      let mesh = this.batches.get(v.kind);
      if (!mesh) {
        mesh = instance(v.kind);
        this.batches.set(v.kind,mesh);
        this.add(mesh);
      }
      pose.position.set(v.x,v.y,v.z);
      if (v.kind === "Bullseye") {
        const slope = {dx:0,dz:0};
        groundAt(v.x,v.z,slope);
        pose.quaternion.setFromUnitVectors(up,new T.Vector3(-slope.dx,1,-slope.dz).normalize());
      } else pose.rotation.set(0,v.yaw,0);
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++,pose.matrix);
    }
    for (const mesh of this.batches.values()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
}
