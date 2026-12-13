import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fieldElevation } from "../sim/airfield";
import {
  baseLayout, BRIDGE, BRIDGES, footing, townBuildings, TURBINE, turbines, type Bridge, type Point3,
} from "../sim/landmarks";
import { DAM, LAKE } from "../sim/landforms";
import { dam } from "./dam";
import { Kit } from "./kit";
import { AIRBASES, LANDMARKS, type Airbase, type Landmark } from "../sim/world";
import { Batch, hangar, tower } from "./apron";

function town(kit: Kit, mark: Landmark) {
  for (const b of townBuildings(mark)) {
    kit.box(b.x, b.base - 3 + (b.tall + 3) / 2, b.z, b.w, b.tall + 3, b.d, b.tint);
    kit.box(b.x, b.base + b.tall + .4, b.z, b.w - 1.5, .8, b.d - 1.5, 0x5d5a55);
  }
}

function lighthouse(kit: Kit, mark: Landmark) {
  const y = footing(mark.x, mark.z, 6);
  for (let i = 0; i < 6; i++) {
    const h0 = i * 5, r0 = 4.2 - i * .35, r1 = 4.2 - (i + 1) * .35;
    kit.cylinder(mark.x, y + h0 + 2.5, mark.z, r1, r0, 5, i % 2 ? 0xc23a2c : 0xf1efe8, 14);
  }
  kit.cylinder(mark.x, y + 31.5, mark.z, 2.6, 2.6, 3, 0xffe9a0, 12);
  kit.cylinder(mark.x, y + 33.6, mark.z, .4, 3.1, 1.4, 0x2b2f31, 12);
  kit.box(mark.x + 6, y + 2.5, mark.z, 7, 5, 9, 0xeeeae0);
}

function mast(kit: Kit, mark: Landmark) {
  const y = footing(mark.x, mark.z, 4);
  for (let i = 0; i < 8; i++) {
    const w = 2.4 - i * .2;
    kit.box(mark.x, y + i * 20 + 10, mark.z, w, 20, w, i % 2 ? 0xd4413a : 0xf0eee8);
  }
  kit.box(mark.x + 7, y + 2, mark.z + 4, 8, 4, 6, 0x9a9b94);
}

function windfarm(kit: Kit, mark: Landmark) {
  for (const p of turbines(mark)) {
    kit.cylinder(p.x, p.y + TURBINE.tower / 2, p.z, 1.3, 2.4, TURBINE.tower, 0xeef0ee, 10);
    kit.box(p.x, p.y + TURBINE.hub, p.z, 3, 3, 9, 0xe6e8e6, (mark.heading ?? 0) * Math.PI / 180);
  }
}

function rotors(mark: Landmark) {
  const blade = new T.BoxGeometry(1.4, TURBINE.blade, .5).translate(0, TURBINE.blade / 2, 0);
  const parts = [0, 1, 2].map(i => blade.clone().rotateZ(i * Math.PI * 2 / 3));
  const geometry = mergeGeometries(parts);
  const placed = turbines(mark);
  const mesh = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({ color: 0xf2f4f2, roughness: .6 }), placed.length);
  mesh.name = "Wind turbine rotors";
  const yaw = (mark.heading ?? 0) * Math.PI / 180;
  const matrix = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  const scale = new T.Vector3(1, 1, 1);
  mesh.userData["spin"] = (seconds: number) => {
    placed.forEach((p, i) => {
      e.set(0, yaw, seconds * 1.6 + i * 1.3, "YXZ");
      const hub = new T.Vector3(0, 0, -5).applyAxisAngle(new T.Vector3(0, 1, 0), yaw).add(new T.Vector3(p.x, 0, p.z)).setY(p.y + TURBINE.hub);
      mesh.setMatrixAt(i, matrix.compose(hub, q.setFromEuler(e), scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  mesh.userData["spin"](0);
  mesh.frustumCulled = false;
  return mesh;
}

function platform(kit: Kit, mark: Landmark) {
  const { x, z } = mark;
  for (const [dx, dz] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) kit.cylinder(x + dx!, 8, z + dz!, 2.2, 2.6, 40, 0xd2a03a, 10);
  kit.box(x, 30, z, 56, 4, 56, 0x6f6f6a);
  kit.box(x - 8, 38, z - 6, 30, 12, 26, 0xd9d3c4);
  kit.box(x + 14, 36, z + 14, 18, 8, 18, 0xbf4a2f);
  kit.box(x + 18, 43, z - 18, 20, 1, 20, 0x3f5a48);
  for (let i = 0; i < 5; i++) kit.box(x - 16, 44 + i * 6, z + 14, 6 - i, 6, 6 - i, 0xc9c6be);
  kit.beam(new T.Vector3(x + 26, 34, z + 26), new T.Vector3(x + 70, 58, z + 70), 1.4, 1.4, 0x8f8f8a);
}

function ship(kit: Kit, mark: Landmark) {
  const h = (mark.heading ?? 0) * Math.PI / 180, theta = Math.PI - h;
  const at = (along: number) => ({ x: mark.x + Math.sin(h) * along, z: mark.z - Math.cos(h) * along });
  const part = (along: number, y: number, w: number, height: number, d: number, tint: number) => {
    const p = at(along);
    kit.box(p.x, y, p.z, w, height, d, tint, theta);
  };
  part(0, 2, 20, 9, 130, 0x2c3236);
  part(70, 2.5, 12, 8, 12, 0x2c3236);
  part(0, 6.8, 19, .6, 128, 0x8b3a2e);
  part(-50, 13, 18, 12, 14, 0xe8e6df);
  part(-58, 22, 5, 8, 5, 0x2d2d2d);
  [0x3b6e8f, 0xb2532f, 0x6b7c3a, 0xc9a23d, 0x7a7d80].forEach((tint, i) => part(-28 + i * 16, 10, 16, 6, 13, tint));
}

function bridge(kit: Kit, centre: Landmark, layout: Bridge) {
  const { across, deck, a, b } = layout;
  const end = (d: number) => new T.Vector3(centre.x + across.x * d, deck, centre.z + across.z * d);
  const from = end(-a), to = end(b);
  kit.beam(from, to, BRIDGE.width, BRIDGE.thickness, 0x8a8a84);
  for (const side of [-1, 1]) {
    const off = new T.Vector3(-across.z, 0, across.x).multiplyScalar(side * BRIDGE.rail);
    kit.beam(from.clone().add(off).setY(deck + 1.6), to.clone().add(off).setY(deck + 1.6), .4, 1.1, 0xc9c6bd);
  }
  const point = (p: Point3) => new T.Vector3(p.x, p.y, p.z);
  for (let i = 1; i < layout.rib.length; i++) {
    kit.beam(point(layout.rib[i - 1]!), point(layout.rib[i]!), BRIDGE.rib.w, BRIDGE.rib.h, 0xb8572f);
  }
  for (const [p, q] of layout.hangers) kit.beam(point(p), point(q), BRIDGE.hanger, BRIDGE.hanger, 0xb8572f);
  const yaw = Math.atan2(across.x, across.z);
  for (const p of layout.piers) {
    kit.box(p.x, (p.ground - 8 + deck - 1) / 2, p.z, BRIDGE.pier.w, deck - 1 - p.ground + 8, BRIDGE.pier.d, 0xa29f96, yaw);
  }
}

function baseStructures(base: Airbase) {
  const p = new Batch();
  const { apron } = base;
  const { hangars, tower: control, terminal } = baseLayout(base);
  hangars.forEach(({ u, v }, i) => {
    p.x = u;
    p.z = v;
    hangar(p, i + 1, false);
  });
  if (control) {
    p.x = control.u;
    p.z = control.v;
    tower(p);
  }
  if (terminal) {
    p.x = p.z = 0;
    const { length, v: mid } = terminal;
    p.box(terminal.u, 8, mid, 48, 16, length, 0xd9dcda);
    p.box(apron.u1 + 10.8, 9, mid, .4, 6, length - 4, 0x3d5560);
    p.box(terminal.u, 16.4, mid, 50, .8, length + 2, 0x6d7275);
    for (let v = apron.v0 + 120; v < apron.v1 - 40; v += 120) p.box(apron.u1 - 8, 5, v, 22, 4, 4, 0xbfc4c6);
  }
  const geometry = p.finish();
  geometry.applyMatrix4(new T.Matrix4().makeRotationY(base.yaw).setPosition(base.x, base.height, base.z));
  return geometry;
}

/** Buildings at every base except the main field, in its materials. */
export function outstations(material: T.Material) {
  const parts = AIRBASES.filter(b => b.kind !== "main").map(baseStructures);
  const mesh = new T.Mesh(mergeGeometries(parts), material);
  mesh.name = "Outstation structures";
  return mesh;
}

function reservoir() {
  const w = LAKE.x1 - LAKE.x0, d = LAKE.z1 - LAKE.z0;
  const geometry = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(LAKE.x0 + w / 2, DAM.surface, LAKE.z0 + d / 2);
  const mesh = new T.Mesh(geometry, new T.MeshPhongMaterial({ color: 0x1d5470, specular: 0x9fb4c0, shininess: 60 }));
  mesh.name = "Ashwater Lake";
  return mesh;
}

export function scenery() {
  const kit = new Kit();
  const group = new T.Group();
  group.name = "Landmarks";
  for (const mark of LANDMARKS) {
    if (mark.kind === "town") town(kit, mark);
    else if (mark.kind === "lighthouse") lighthouse(kit, mark);
    else if (mark.kind === "mast") mast(kit, mark);
    else if (mark.kind === "platform") platform(kit, mark);
    else if (mark.kind === "ship") ship(kit, mark);
    else if (mark.kind === "windfarm") {
      windfarm(kit, mark);
      group.add(rotors(mark));
    }
  }
  for (const { mark, layout } of BRIDGES) bridge(kit, mark, layout);
  dam(kit);
  const solid = new T.Mesh(kit.finish(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }));
  solid.name = "Landmark structures";
  group.add(solid, reservoir());
  return group;
}

export function spin(group: T.Object3D, seconds: number) {
  group.traverse(node => (node.userData["spin"] as ((s: number) => void) | undefined)?.(seconds));
}
