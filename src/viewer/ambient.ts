import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groundAt } from "../sim/airfield";
import type { AmbientState } from "../sim/ambient";
import {
  BREEZE, FLOCKS, beacons, birdAt, chimneys, lighthouseLamps, parkedAircraft, servicePose, serviceVehicles, windsocks,
  type ParkedKind, type ServiceKind,
} from "../sim/ambient/base";
import { civilPose, civilTraffic, type CivilKind } from "../sim/ambient/civil";
import { FERRY_BERTHS, HULLS, fleet, shipPose, type ShipKind } from "../sim/ambient/sea";
import { pose } from "../sim/ambient/track";
import { CAR_SIZE, carPose, roadTraffic, type CarKind } from "../sim/ambient/traffic";
import { baseById, toWorld } from "../sim/world";
import { Kit } from "./kit";

const matrix = new T.Matrix4(), turn = new T.Quaternion(), spin = new T.Quaternion(), euler = new T.Euler(), at = new T.Vector3(), size = new T.Vector3();
const UP = new T.Vector3(0, 1, 0);
const tint = new T.Color();

class Instances extends T.InstancedMesh {
  private n = 0;
  constructor(geometry: T.BufferGeometry, material: T.Material, capacity: number) {
    super(geometry, material, Math.max(1, capacity));
    this.frustumCulled = false;
    this.count = 0;
  }
  begin() {
    this.n = 0;
  }
  put(x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
    turn.setFromEuler(euler.set(-pitch, yaw, -roll, "YXZ"));
    this.setMatrixAt(this.n++, matrix.compose(at.set(x, y, z), turn, size.set(sx, sy, sz)));
    return this.n - 1;
  }
  orient(x: number, y: number, z: number, q: T.Quaternion) {
    this.setMatrixAt(this.n++, matrix.compose(at.set(x, y, z), q, size.set(1, 1, 1)));
  }
  end() {
    this.count = this.n;
    this.instanceMatrix.needsUpdate = true;
    if (this.instanceColor) this.instanceColor.needsUpdate = true;
  }
}

const along = (geometry: T.BufferGeometry) => geometry.rotateX(Math.PI / 2);
const place = (x: number, y: number, z: number, yaw = 0) => matrix.makeRotationY(yaw).setPosition(x, y, z);

function wing(kit: Kit, root: [number, number, number], tip: [number, number, number], chord: number, thick: number, colour: number) {
  for (const side of [1, -1]) {
    kit.beam(new T.Vector3(root[0] * side, root[1], root[2]), new T.Vector3(tip[0] * side, tip[1], tip[2]), chord, thick, colour);
  }
}

const HULL = {
  container: [0x2c3236, 0x8b3a2e, 0xe8e6df],
  tanker: [0x5b2a24, 0x34393c, 0xe9e6dd],
  ferry: [0xf0efea, 0x1f3f6b, 0xf0efea],
  coaster: [0x2f4a3a, 0x7a2b22, 0xe8e6df],
  fishing: [0x2a5d8a, 0xb23a2a, 0xf1efe8],
  sail: [0xf3f2ee, 0x1f3f6b, 0xf3f2ee],
} as const satisfies Record<ShipKind, readonly number[]>;

function shipModel(kind: ShipKind) {
  const kit = new Kit();
  const { length: l, beam: b } = HULLS[kind];
  const [hull, band, house] = HULL[kind];
  const box = (z: number, y: number, w: number, h: number, d: number, colour: number) => kit.box(0, y, z, w, h, d, colour);
  const bow = (top: number, colour: number, aft = false) => {
    const s = aft ? -1 : 1, z0 = s * (l / 2 - l * .09), z1 = s * l / 2;
    kit.triangles([
      -b / 2, top, z0, 0, top, z1, b / 2, top, z0,
      -b / 2, -3, z0, b / 2, -3, z0, 0, -3, z1,
      -b / 2, -3, z0, 0, -3, z1, 0, top, z1, -b / 2, -3, z0, 0, top, z1, -b / 2, top, z0,
      b / 2, -3, z0, b / 2, top, z0, 0, top, z1, b / 2, -3, z0, 0, top, z1, 0, -3, z1,
    ].map((v, i) => aft && i % 3 === 0 ? -v : v), colour);
  };
  if (kind === "container" || kind === "tanker" || kind === "coaster") {
    const deck = kind === "coaster" ? 4.5 : kind === "container" ? 10 : 9;
    const bodyLength = l * .91 - l * .04;
    box(-l * .045, (deck - 3) / 2, b, deck + 3, bodyLength, hull);
    box(-l * .045, .8, b + .2, 1.6, bodyLength, band);
    bow(deck, hull);
    box(-l * .4, deck + 7, b * .9, 14 * (kind === "coaster" ? .55 : 1), l * .08, house);
    box(-l * .43, deck + (kind === "coaster" ? 10 : 18), b * .22, 8, l * .03, 0x2d2d2d);
    if (kind === "container") {
      const colours = [0x3b6e8f, 0xb2532f, 0x6b7c3a, 0xc9a23d, 0x7a7d80, 0x8a1f1c, 0x2f5d6b];
      for (let i = 0; i < 8; i++) box(-l * .28 + i * l * .085, deck + 4 + (i % 3) * 1.3, b * .92, 8 + (i % 3) * 2.6, l * .075, colours[i % colours.length]!);
    } else if (kind === "tanker") {
      box(0, deck + .6, 2, 1.2, l * .7, 0x9a9c98);
      for (let i = 0; i < 5; i++) box(-l * .2 + i * l * .1, deck + 1.6, b * .6, .5, 1.2, 0x9a9c98);
      box(l * .37, deck + 1.5, b * .5, 3, l * .05, hull);
    } else {
      for (let i = 0; i < 2; i++) box(-l * .05 + i * l * .26, deck + 1.2, b * .85, 2.4, l * .24, 0x3f4c55);
      box(l * .3, deck + 5, .5, 10, .5, 0x2d2d2d);
    }
  } else if (kind === "ferry") {
    box(0, 1.5, b, 9, l * .82, hull);
    box(0, .8, b + .2, 1.6, l * .82, band);
    bow(6, hull);
    bow(6, hull, true);
    box(0, 7, b * .95, 2.4, l * .62, 0xd9d8d2);
    box(0, 7.4, b * .96, 1, l * .6, 0x2b3a46);
    box(0, 10.5, b * .85, 4.6, l * .55, house);
    box(0, 10.8, b * .86, 1.1, l * .53, 0x2b3a46);
    box(0, 14.5, b * .45, 3.4, l * .12, house);
    box(0, 16.5, b * .4, 1, l * .1, 0x2b3a46);
    box(l * .06, 17.5, 2.2, 5, 2.2, 0x1f3f6b);
    box(-l * .06, 17.5, 2.2, 5, 2.2, 0x1f3f6b);
  } else if (kind === "fishing") {
    box(-.6, .4, b, 3.2, l * .82, hull);
    box(-.6, 1.6, b + .1, .5, l * .82, band);
    bow(2.2, hull);
    box(3, 3.6, 3.2, 2.8, 4, house);
    box(3, 4.4, 3.3, .7, 4.1, 0x2b3a46);
    kit.cylinder(0, 6, -3, .14, .14, 7.5, 0x3a3d3f, 6);
    kit.beam(new T.Vector3(0, 8.5, -3), new T.Vector3(0, 3, -8.5), .14, .14, 0x3a3d3f);
    box(-6, 2.6, 2.6, .6, 2.2, 0xd8a13a);
  } else {
    box(-.5, .2, b, 1.8, l * .82, hull);
    box(-.5, 1.15, b * .6, .5, l * .35, 0xd8d0b8);
    bow(1.1, hull);
    kit.cylinder(0, 8, .8, .09, .12, 14, 0x9ea4a8, 6);
    kit.triangles([0, 2.2, .7, 0, 14.6, .7, 0, 2.4, -4.6, 0, 2.2, .7, 0, 2.4, -4.6, 0, 14.6, .7], 0xf4f3ef);
    kit.triangles([0, 2, 1, 0, 12, 1, 0, 2, 5.6, 0, 2, 1, 0, 2, 5.6, 0, 12, 1], 0xeeede8);
  }
  return kit.finish();
}

function wakeModel() {
  const position: number[] = [], colour: number[] = [];
  const strip = (side: number, x0: number, x1: number, w0: number, w1: number, z0: number, z1: number, a0: number) => {
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps, f1 = (i + 1) / steps;
      const ca = x0 + (x1 - x0) * f0, cb = x0 + (x1 - x0) * f1;
      const wa = w0 + (w1 - w0) * f0, wb = w0 + (w1 - w0) * f1;
      const za = z0 + (z1 - z0) * f0, zb = z0 + (z1 - z0) * f1;
      const aa = a0 * (1 - f0) ** 2, ab = a0 * (1 - f1) ** 2;
      const quad: [number, number, number][] = [
        [side * (ca - wa), za, aa], [side * (ca + wa), za, aa], [side * (cb + wb), zb, ab],
        [side * (ca - wa), za, aa], [side * (cb + wb), zb, ab], [side * (cb - wb), zb, ab],
      ];
      const flip = side < 0;
      for (const k of flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]) {
        const [x, z, a] = quad[k]!;
        position.push(x, 0, z);
        colour.push(.93, .95, .95, a);
      }
    }
  };
  for (const side of [1, -1]) {
    strip(side, .07, .07 + .5, .01, .05, -.48, -1.9, .22);
    strip(side, .03, .07, .03, .05, -.48, -2.2, .3);
    strip(side, .0, .09, .01, .03, .5, .28, .28);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colour, 4));
  geometry.computeVertexNormals();
  return geometry;
}

export function carModel(kind: CarKind) {
  const kit = new Kit();
  const { length: l, width: w, height: h } = CAR_SIZE[kind];
  const glass = 0x30363b, tyre = 0x1c1d1f;
  for (const x of [-w / 2 + .15, w / 2 - .15]) for (const z of [l * .32, -l * .32]) kit.box(x, .35, z, .3, .7, .7, tyre);
  if (kind === "car") {
    kit.box(0, .65, 0, w, .65, l, 0xffffff);
    kit.box(0, 1.2, -.25, w * .9, .5, l * .52, glass);
    kit.box(0, 1.47, -.3, w * .88, .06, l * .46, 0xffffff);
  } else if (kind === "van") {
    kit.box(0, 1.25, -.3, w, 1.9, l * .8, 0xffffff);
    kit.box(0, .9, l * .4, w, 1, l * .2, 0xffffff);
    kit.box(0, 1.65, l * .28, w * .94, .7, .4, glass);
  } else if (kind === "truck") {
    kit.box(0, 1.6, l / 2 - 1.2, w, 2.4, 2.4, 0xffffff);
    kit.box(0, 2.3, l / 2 - .05, w * .9, .8, .12, glass);
    kit.box(0, 2.1, -1.3, w, 2.9, l - 3, 0xdedbd2);
    kit.box(0, .8, -1.3, w * .8, .4, l - 3, 0x3a3c3e);
  } else {
    kit.box(0, 1.75, 0, w, 2.8, l, 0xffffff);
    kit.box(0, 2.25, 0, w + .04, .9, l * .92, glass);
    kit.box(0, 2.1, l / 2, w * .9, 1.3, .06, glass);
  }
  return kit.finish();
}

const AIR_WHITE = 0xf1f1ee, AIR_GREY = 0xb7bcc0, AIR_TAIL = 0x1f3f6b;

function airlinerModel() {
  const kit = new Kit();
  kit.add(along(new T.CylinderGeometry(2, 2, 26, 12)), AIR_WHITE, place(0, 3.4, 1));
  kit.add(along(new T.CylinderGeometry(.5, 2, 6, 12)), AIR_WHITE, place(0, 3.2, 17));
  kit.add(along(new T.CylinderGeometry(2, .5, 9, 12)), AIR_WHITE, place(0, 3.9, -16));
  kit.box(0, 4.3, 16.4, 2.4, .45, 1.4, 0x2b3a46);
  kit.add(along(new T.CylinderGeometry(2.02, 2.02, 25, 12, 1, true)).scale(1, .12, 1).translate(0, 2.55, 0), AIR_TAIL, place(0, 0, 1));
  wing(kit, [1.5, 2.3, 3], [17, 3.4, -5], 4.4, .5, AIR_GREY);
  for (const side of [1, -1]) kit.add(along(new T.CylinderGeometry(1.1, .95, 4, 10)), 0xd6d8d8, place(side * 5.8, 1.6, 4.8));
  wing(kit, [.5, 5.2, -15.5], [6.2, 5.6, -19], 2.2, .3, AIR_GREY);
  kit.beam(new T.Vector3(0, 5, -13.5), new T.Vector3(0, 11.2, -18.2), .5, 3.2, AIR_TAIL);
  return kit.finish();
}

function airlinerGear() {
  const kit = new Kit();
  kit.box(0, 1, 13.5, .25, 2, .25, 0xb0b4b6);
  kit.add(new T.CylinderGeometry(.4, .4, .7, 8).rotateZ(Math.PI / 2), 0x1c1d1f, place(0, .4, 13.5));
  for (const side of [1, -1]) {
    kit.box(side * 3.2, 1.1, -.5, .35, 2.2, .35, 0xb0b4b6);
    for (const z of [-1.1, .1]) kit.add(new T.CylinderGeometry(.55, .55, 1.2, 8).rotateZ(Math.PI / 2), 0x1c1d1f, place(side * 3.2, .55, z));
  }
  return kit.finish();
}

function lightModel() {
  const kit = new Kit();
  kit.box(0, 1.4, .6, 1.15, 1.3, 4.4, AIR_WHITE);
  kit.box(0, 1.25, -2.8, .6, .8, 3, AIR_WHITE);
  kit.box(0, 1.85, .9, 1.17, .5, 1.6, 0x2b3a46);
  kit.box(0, 2.45, .5, 11, .14, 1.5, AIR_WHITE);
  kit.box(0, 1.35, -4.1, 3.4, .1, .9, AIR_WHITE);
  kit.beam(new T.Vector3(0, 1.4, -3.4), new T.Vector3(0, 2.9, -4.3), .12, 1, 0x8a1f1c);
  kit.box(0, 1.15, 2.9, .7, .7, .3, 0x3a3d3f);
  kit.box(0, 1.15, 3.1, .1, 1.7, .06, 0x2a2b2d);
  for (const side of [1, -1]) kit.box(side * 1.1, .55, .2, .4, 1.1, .1, 0x8d9295);
  for (const [x, z] of [[1.3, 0], [-1.3, 0], [0, 2.4]] as const) kit.add(new T.CylinderGeometry(.3, .3, .2, 8).rotateZ(Math.PI / 2), 0x1c1d1f, place(x, .3, z));
  return kit.finish();
}

function turbopropModel() {
  const kit = new Kit();
  kit.add(along(new T.CylinderGeometry(1.35, 1.35, 18, 10)), AIR_WHITE, place(0, 2.4, 0));
  kit.add(along(new T.CylinderGeometry(.4, 1.35, 4, 10)), AIR_WHITE, place(0, 2.3, 11));
  kit.add(along(new T.CylinderGeometry(1.35, .35, 6, 10)), AIR_WHITE, place(0, 2.9, -12));
  kit.box(0, 2.9, 12.2, 1.3, .4, .7, 0x2b3a46);
  kit.box(0, 4.3, 1, 27, .45, 2.4, AIR_GREY);
  for (const side of [1, -1]) {
    kit.add(along(new T.CylinderGeometry(.6, .7, 4.5, 8)), 0xd6d8d8, place(side * 4.5, 3.7, 2.5));
    kit.box(side * 4.5, 3.7, 4.9, 3.4, .2, .1, 0x2a2b2d);
    kit.box(side * 2, .6, -.3, .3, 1.2, .3, 0xb0b4b6);
    kit.add(new T.CylinderGeometry(.45, .45, .5, 8).rotateZ(Math.PI / 2), 0x1c1d1f, place(side * 2, .45, -.3));
  }
  kit.beam(new T.Vector3(0, 3.6, -10.5), new T.Vector3(0, 8.6, -13.8), .4, 2.4, AIR_TAIL);
  kit.box(0, 8.8, -13.4, 8, .25, 1.8, AIR_GREY);
  kit.box(0, .9, 9, .25, 1.6, .25, 0xb0b4b6);
  kit.add(new T.CylinderGeometry(.35, .35, .3, 8).rotateZ(Math.PI / 2), 0x1c1d1f, place(0, .35, 9));
  return kit.finish();
}

function helicopterModel() {
  const kit = new Kit();
  kit.box(0, 1.8, .6, 2.1, 2, 3.6, 0xc23a2c);
  kit.add(along(new T.CylinderGeometry(.55, 1, 1.2, 8)), 0x55636c, place(0, 2, 2.9));
  kit.box(0, 2.95, 0, 1.2, .5, 2.4, 0xc23a2c);
  kit.beam(new T.Vector3(0, 2.2, -1.2), new T.Vector3(0, 2.4, -6.6), .45, .45, 0xc23a2c);
  kit.beam(new T.Vector3(0, 2.3, -6.2), new T.Vector3(0, 3.6, -7.2), .2, .8, 0xf1efe8);
  kit.cylinder(0, 3.3, 0, .15, .15, .7, 0x3a3d3f, 6);
  for (const side of [1, -1]) {
    kit.box(side * 1.05, .1, .5, .12, .12, 4.4, 0x3a3d3f);
    kit.box(side * .9, .45, -.3, .1, .7, .1, 0x3a3d3f);
    kit.box(side * .9, .45, 1.5, .1, .7, .1, 0x3a3d3f);
  }
  return kit.finish();
}

function rotorModel() {
  const kit = new Kit();
  kit.box(0, 0, 0, .35, .06, 11.5, 0x2a2b2d);
  kit.box(0, 0, 0, 11.5, .06, .35, 0x2a2b2d);
  return kit.finish();
}

export function serviceModel(kind: ServiceKind) {
  const kit = new Kit();
  for (const x of [-1, 1]) for (const z of [-1.6, 1.6]) kit.box(x, .4, z, .3, .8, .8, 0x1c1d1f);
  if (kind === "fuel") {
    kit.box(0, 1.6, 2.6, 2.4, 2.2, 1.8, 0xe2b13c);
    kit.box(0, 2.1, 3.5, 2.2, .7, .08, 0x30363b);
    kit.add(along(new T.CylinderGeometry(1.2, 1.2, 5.2, 10)), 0xeeede8, place(0, 2, -1.2));
    kit.box(0, .9, -.4, 2.2, .4, 6.6, 0x3a3c3e);
  } else if (kind === "tug") {
    kit.box(0, .85, 0, 2.4, 1.1, 4.6, 0xe2b13c);
    kit.box(0, 1.8, -1.2, 1.6, .9, 1.2, 0x30363b);
  } else {
    kit.box(0, 1.3, -.3, 2, 1.9, 4.2, 0xeeede8);
    kit.box(0, .9, 2.2, 2, 1, 1, 0xeeede8);
    kit.box(0, 1.1, -.3, 2.04, .3, 4.2, 0xd8742a);
    kit.box(0, 1.65, 1.68, 1.9, .7, .1, 0x30363b);
  }
  return kit.finish();
}

function birdModel() {
  const kit = new Kit();
  kit.triangles([0, 0, .25, .55, .12, -.05, 0, 0, -.15, 0, 0, .25, 0, 0, -.15, -.55, .12, -.05], 0xe9e9e4);
  kit.triangles([0, 0, .25, 0, 0, -.15, .55, .12, -.05, 0, 0, .25, -.55, .12, -.05, 0, 0, -.15], 0xc9ccce);
  kit.box(0, 0, .05, .1, .1, .5, 0xe9e9e4);
  return kit.finish();
}

function sockModel() {
  const kit = new Kit();
  for (let i = 0; i < 4; i++) {
    const r0 = .45 - i * .07, r1 = .45 - (i + 1) * .07;
    kit.add(along(new T.CylinderGeometry(r1, r0, .9, 8, 1, true)), i % 2 ? 0xf1efe8 : 0xe0662a, place(0, 0, -.45 - i * .9));
  }
  return kit.finish();
}

function shutterModel() {
  const kit = new Kit();
  for (const side of [1, -1]) kit.add(new T.CylinderGeometry(2.75, 2.75, 3.1, 12, 1, true, side > 0 ? .4 : .4 + Math.PI, 2.2), 0x2b2f31, place(0, 0, 0));
  return kit.finish();
}

function beaconModel() {
  const kit = new Kit();
  kit.cylinder(0, .2, 0, .35, .35, .4, 0x2b2f31, 8);
  kit.box(.16, .6, 0, .3, .4, .4, 0x3f9a5a);
  kit.box(-.16, .6, 0, .3, .4, .4, 0xf4f3ea);
  return kit.finish();
}

function puffModel() {
  return new T.IcosahedronGeometry(1, 1);
}

/** What never moves: chimney stacks, windsock masts, ferry ramps and the highway barriers. */
function fixtures() {
  const kit = new Kit();
  for (const c of chimneys()) kit.box(c.x, c.y - 1.6, c.z, 1.2, 3.2, 1.2, 0x8a5a44);
  for (const s of windsocks()) {
    kit.cylinder(s.x, s.y + 3.5, s.z, .08, .1, 7, 0xd6d8d8, 6);
    kit.box(s.x, s.y + .1, s.z, 1, .2, 1, 0xa9aca9);
  }
  const [a, b] = FERRY_BERTHS as [readonly [number, number], readonly [number, number]];
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const dx = p[0] - q[0], dz = p[1] - q[1], l = Math.hypot(dx, dz);
    const ux = dx / l, uz = dz / l, yaw = Math.atan2(ux, uz);
    for (let i = 0; i < 4; i++) {
      const x = p[0] + ux * (60 + i * 22), z = p[1] + uz * (60 + i * 22);
      const top = Math.max(1.6, groundAt(x, z) + .4);
      kit.box(x, top / 2 - 1.5, z, 16, top + 3, 24, 0x9c988e, yaw);
    }
    for (const side of [1, -1]) kit.box(p[0] + ux * 52 + uz * side * 9, 1.2, p[1] + uz * 52 - ux * side * 9, 1.2, 2.4, 1.2, 0x56636b, yaw);
  }
  const kell = baseById("kell");
  for (const v of [kell.halfLength + 100, -kell.halfLength - 100]) {
    for (const u of [-kell.halfWidth - 1.5, kell.halfWidth + 1.5]) {
      const p = toWorld(kell, u, v);
      kit.box(p.x, kell.height + .6, p.z, .5, 1.2, .5, 0x56636b);
    }
    for (let i = -3; i <= 3; i++) {
      const p = toWorld(kell, i * kell.halfWidth / 3.5, v);
      kit.box(p.x, kell.height + 1, p.z, kell.halfWidth * 2 / 7, .25, .25, i % 2 ? 0xc23a2c : 0xf1efe8, kell.yaw + Math.PI / 2);
    }
  }
  return kit.finish();
}

const SHIP_KINDS = Object.keys(HULLS) as ShipKind[];
const CAR_KINDS = Object.keys(CAR_SIZE) as CarKind[];
const SERVICE_KINDS: ServiceKind[] = ["fuel", "tug", "van"];
const SMOKE_PUFFS = 18;
const SHIP_RANGE = 30000, BOAT_RANGE = 9000, CAR_RANGE = 4500, APRON_RANGE = 5000, BIRD_RANGE = 2600, SMOKE_RANGE = 9000;

/** The traffic, boats, birds and small moving things of the world. Built once, positioned from sim time. */
export class Ambient extends T.Group {
  private paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  private ships = new Map<ShipKind, Instances>();
  private wakes: Instances;
  private cars = new Map<CarKind, Instances>();
  private aircraft = new Map<CivilKind | ParkedKind, Instances>();
  private gear: Instances;
  private rotors: Instances;
  private service = new Map<ServiceKind, Instances>();
  private birds: Instances;
  private smoke: Instances;
  private socks: Instances;
  private shutters: Instances;
  private beacons: Instances;
  private pose = pose();
  private back = pose();
  private eye = new T.Vector3();
  private far = (x: number, z: number, range: number) => (x - this.eye.x) ** 2 + (z - this.eye.z) ** 2 > range * range;
  private chimneys = chimneys();
  private sockSites = windsocks();
  private lamps = lighthouseLamps();
  private beaconSites = beacons();

  constructor() {
    super();
    const paint = this.paint;
    const fleetKinds = fleet();
    for (const kind of SHIP_KINDS) this.ships.set(kind, new Instances(shipModel(kind), paint, fleetKinds.filter(s => s.kind === kind).length));
    this.wakes = new Instances(wakeModel(), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), fleetKinds.length);
    const cars = roadTraffic();
    for (const kind of CAR_KINDS) {
      const mesh = new Instances(carModel(kind), paint, cars.filter(c => c.kind === kind).length);
      mesh.setColorAt(0, tint.setHex(0xffffff));
      this.cars.set(kind, mesh);
    }
    const civil = civilTraffic(), parked = parkedAircraft();
    const count = (kind: CivilKind | ParkedKind) => civil.filter(c => c.kind === kind).length + parked.filter(p => p.kind === kind).length;
    this.aircraft.set("airliner", new Instances(airlinerModel(), paint, count("airliner")));
    this.aircraft.set("light", new Instances(lightModel(), paint, count("light")));
    this.aircraft.set("turboprop", new Instances(turbopropModel(), paint, count("turboprop")));
    this.aircraft.set("helicopter", new Instances(helicopterModel(), paint, count("helicopter")));
    this.gear = new Instances(airlinerGear(), paint, count("airliner"));
    this.rotors = new Instances(rotorModel(), paint, count("helicopter"));
    const service = serviceVehicles();
    for (const kind of SERVICE_KINDS) this.service.set(kind, new Instances(serviceModel(kind), paint, service.filter(v => v.kind === kind).length));
    this.birds = new Instances(birdModel(), paint, FLOCKS.reduce((n, f) => n + f.count, 0));
    this.smoke = new Instances(puffModel(), new T.MeshLambertMaterial({ color: 0xc9cbcb, transparent: true, opacity: .26, depthWrite: false }),
      this.chimneys.length * SMOKE_PUFFS);
    this.socks = new Instances(sockModel(), paint, this.sockSites.length);
    this.shutters = new Instances(shutterModel(), paint, this.lamps.length);
    this.beacons = new Instances(beaconModel(), paint, this.beaconSites.length);
    this.add(...this.ships.values(), this.wakes, ...this.cars.values(), ...this.aircraft.values(), this.gear, this.rotors,
      ...this.service.values(), this.birds, this.smoke, this.socks, this.shutters, this.beacons, new T.Mesh(fixtures(), paint));
  }

  update(state: AmbientState, time: number, eye: T.Vector3) {
    const p = this.pose;
    this.eye.copy(eye);
    const far = this.far;

    for (const mesh of this.ships.values()) mesh.begin();
    this.wakes.begin();
    const ships = fleet();
    for (let i = 0; i < ships.length; i++) {
      const ship = ships[i]!;
      shipPose(ship, time, p);
      const hull = HULLS[ship.kind];
      if (far(p.x, p.z, hull.length > 50 ? SHIP_RANGE : BOAT_RANGE)) continue;
      const sway = hull.length < 30 ? .05 : .012;
      const heel = ship.kind === "sail" ? .16 * Math.sign(Math.sin(p.yaw) * BREEZE.z - Math.cos(p.yaw) * BREEZE.x || 1) : 0;
      this.ships.get(ship.kind)!.put(p.x, p.y, p.z, p.yaw, sway * .5 * Math.sin(time * 1.1 + i), heel + sway * Math.sin(time * .8 + i * 1.7));
      const pace = Math.min(1, p.speed / hull.speed);
      if (pace < .08) continue;
      shipPose(ship, time - 1, this.back);
      const astern = (p.x - this.back.x) * Math.sin(p.yaw) + (p.z - this.back.z) * Math.cos(p.yaw) < 0;
      this.wakes.put(p.x, .3, p.z, p.yaw + (astern ? Math.PI : 0), 0, 0, hull.length, 1, hull.length * pace);
    }
    for (const mesh of this.ships.values()) mesh.end();
    this.wakes.end();

    for (const mesh of this.cars.values()) mesh.begin();
    for (const car of roadTraffic()) {
      carPose(car, time, p);
      if (far(p.x, p.z, CAR_RANGE)) continue;
      const mesh = this.cars.get(car.kind)!;
      mesh.setColorAt(mesh.put(p.x, p.y, p.z, p.yaw, p.pitch), tint.setHex(car.tint));
    }
    for (const mesh of this.cars.values()) mesh.end();

    for (const mesh of this.aircraft.values()) mesh.begin();
    this.gear.begin();
    this.rotors.begin();
    const civil = civilTraffic();
    for (let i = 0; i < civil.length; i++) {
      const c = civil[i]!;
      civilPose(c, i, time, state, p);
      this.aircraft.get(c.kind)!.put(p.x, p.y, p.z, p.yaw, p.pitch, p.roll);
      if (c.kind === "airliner" && p.y - c.base.height < 320) this.gear.put(p.x, p.y, p.z, p.yaw, p.pitch, p.roll);
      if (c.kind === "helicopter") {
        turn.setFromEuler(euler.set(-p.pitch, p.yaw, -p.roll, "YXZ"));
        at.set(0, 3.9, 0).applyQuaternion(turn);
        this.rotors.orient(p.x + at.x, p.y + at.y, p.z + at.z, turn.multiply(spin.setFromAxisAngle(UP, time * 23 % (2 * Math.PI))));
      }
    }
    for (const parked of parkedAircraft()) {
      if (far(parked.x, parked.z, APRON_RANGE)) continue;
      this.aircraft.get(parked.kind)!.put(parked.x, parked.y, parked.z, parked.yaw);
    }
    for (const mesh of this.aircraft.values()) mesh.end();
    this.gear.end();
    this.rotors.end();

    for (const mesh of this.service.values()) mesh.begin();
    const service = serviceVehicles();
    for (let i = 0; i < service.length; i++) {
      servicePose(service[i]!, time, state.service[i]!, p);
      if (!far(p.x, p.z, APRON_RANGE)) this.service.get(service[i]!.kind)!.put(p.x, p.y, p.z, p.yaw);
    }
    for (const mesh of this.service.values()) mesh.end();

    this.birds.begin();
    for (const flock of FLOCKS) {
      if (far(flock.x, flock.z, BIRD_RANGE + flock.radius)) continue;
      for (let i = 0; i < flock.count; i++) {
        birdAt(flock, i, time, p);
        const beat = Math.sin(time * (6 + i % 3) + i * 1.3), glide = Math.sin(time * .4 + i) > .2;
        this.birds.put(p.x, p.y, p.z, p.yaw, p.pitch, p.roll, 1.6, glide ? .5 : .9 + .7 * beat, 1.6);
      }
    }
    this.birds.end();

    this.smoke.begin();
    const wind = Math.atan2(BREEZE.x, BREEZE.z);
    for (let c = 0; c < this.chimneys.length; c++) {
      const chimney = this.chimneys[c]!;
      if (far(chimney.x, chimney.z, SMOKE_RANGE)) continue;
      for (let i = 0; i < SMOKE_PUFFS; i++) {
        const age = ((time / 20 + i / SMOKE_PUFFS + c * .31) % 1 + 1) % 1;
        const drift = age * 95, rise = age * 22 + Math.sqrt(age) * 10;
        const r = 1.1 + age * 10 * (1 - age * .4);
        this.smoke.put(chimney.x + BREEZE.x * drift, chimney.y + rise, chimney.z + BREEZE.z * drift, wind + i, i * .7, i * 1.3, r * (age > .85 ? (1 - age) / .15 : 1));
      }
    }
    this.smoke.end();

    this.socks.begin();
    for (let i = 0; i < this.sockSites.length; i++) {
      const s = this.sockSites[i]!;
      this.socks.put(s.x, s.y + 6.6, s.z, wind + Math.PI + .14 * Math.sin(time * .7 + i), -.1 - .06 * Math.sin(time * 1.3 + i * 2));
    }
    this.socks.end();
    this.shutters.begin();
    for (const lamp of this.lamps) this.shutters.put(lamp.x, lamp.y, lamp.z, time * .9);
    this.shutters.end();
    this.beacons.begin();
    for (const b of this.beaconSites) this.beacons.put(b.x, b.y, b.z, time * 2.6);
    this.beacons.end();
  }
}
