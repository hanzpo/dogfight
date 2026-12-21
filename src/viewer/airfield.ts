import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Sortie, RoadVehicle } from "../sim/sortie";
import { PracticeField } from "./practice";
import { hornetNose } from "./hornet-gear";
import { poseGearDoors } from "./gear-doors";
import { launchLink, type CarrierState } from "../sim/carrier-gear";
import { CarrierDeck } from "../sim/carrier-motion";
import { fieldLights } from "./field-lights";
import { buildings } from "./apron";
import { outstations, scenery, spin } from "./scenery";
import { Ambient } from "./ambient";
import { groundAt, roadX } from "../sim/airfield";
import { SCENARIOS } from "../sim/scenarios";
import { offerRing } from "../sim/scenarios/runner";
import { gearExtension } from "../sim/runway";
import { wheelCentre, wheelStations } from "../sim/gear-geometry";
import type { Undercarriage } from "../sim/landing-gear";
import type { AirframeId } from "../sim/airframes";

// Bake the colour into the vertices so a wheel or vehicle takes one draw.
class Parts {
  private pieces: T.BufferGeometry[] = [];
  add(geo: T.BufferGeometry, colour: number, x: number, y: number, z: number) {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    flat.translate(x,y,z);
    const attr = new T.BufferAttribute(new Float32Array(flat.getAttribute("position").count * 3), 3);
    const c = new T.Color(colour);
    for (let i=0; i<attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b);
    flat.setAttribute("color", attr);
    this.pieces.push(flat);
  }
  box(x:number, y:number, z:number, w:number, h:number, d:number, c:number) {
    this.add(new T.BoxGeometry(w,h,d), c,x,y,z);
  }
  finish() {
    const geometry = mergeGeometries(this.pieces);
    return new T.Mesh(geometry, new T.MeshStandardMaterial({vertexColors:true, roughness:.82}));
  }
}

function vehicle(kind: RoadVehicle["kind"]) {
  const p = new Parts();
  const olive = kind === "Tank" ? 0x63684c : 0x866e48;
  p.box(0,1,0,3.4,1.7,7.7,olive);
  for (const x of [-1.7,1.7]) {
    p.box(x,.64,0,.77,1.3,7.4,0x272824);
    for (let i=-3; i<=3; i++)
      p.add(new T.CylinderGeometry(.48,.48,.85,10).rotateZ(Math.PI/2),0x424338,x,.6,i);
  }
  if (kind === "SAM" || kind === "MANPADS") {
    p.box(0,2.5,2.5,3.25,1.65,2.5,olive);
    p.box(0,2.9,3.8,2.9,.6,.1,0x252c31);
    for (const x of [-1,0,1]) p.add(new T.BoxGeometry(.88,1.2,5).rotateX(-.44),0x666f56,x,3.4,-1);
  } else {
    p.add(new T.CylinderGeometry(1.28,1.83,1.3,8),olive,0,2.22,.1);
    if (kind === "Tank") p.box(0,2.44,3.6,.28,.28,5.2,0x474d3b);
    else for (const x of [-.72,.72]) p.add(new T.BoxGeometry(.22,.22,4).rotateX(-.65),0x393936,x,3.45,1.4);
  }
  return p.finish();
}

const LEG_AXIS = new T.Vector3(0, -1, 0);
const OFFER_RINGS = SCENARIOS.flatMap(scenario => offerRing(scenario) ?? []).map((ring, i) => ({...ring, id: -1 - i}));

function strut(radius: number) {
  const p = new Parts();
  const pipe = (r: number, a: number, b: number, colour: number) =>
    p.add(new T.CylinderGeometry(r, r, b-a, 12), colour, 0, -(a+b)/2, 0);
  pipe(.19*radius, 0, .58, 0xb3b9b8);
  pipe(.23*radius, .51, .59, 0x656e72);
  pipe(.125*radius, .59, .91, 0xd6dedf);
  pipe(.18*radius, .88, 1, 0x8b9499);
  const leg = p.finish();
  leg.material.metalness = .4;
  leg.material.roughness = .38;
  return leg;
}

// Rounded shoulders, a recessed hub and bolts that turn with the wheel.
// Spin and steering are independent of strut travel.
function tyre(radius: number) {
  const p = new Parts();
  const section = [
    [.5,-.26], [.61,-.32], [.82,-.32], [.95,-.26], [1,-.17],
    [1,.17], [.95,.26], [.82,.32], [.61,.32], [.5,.26], [.5,-.26],
  ].map(([r,y]) => new T.Vector2(r!*radius, y!*radius));
  p.add(new T.LatheGeometry(section,24).rotateZ(Math.PI/2),0x202023,0,0,0);
  const disc = (r: number, depth: number, x: number, y: number, z: number, colour: number) =>
    p.add(new T.CylinderGeometry(radius*r, radius*r, radius*depth, 20).rotateZ(Math.PI/2),
      colour, x*radius, y*radius, z*radius);
  disc(.54,.55,0,0,0,0xbcbfb9);
  disc(.43,.56,0,0,0,0x5d6466);
  disc(.18,.68,0,0,0,0x9fa29f);
  for (let i=0; i<8; i++) {
    const a = Math.PI*i/4;
    p.add(new T.CylinderGeometry(.05*radius,.05*radius,.59*radius,6).rotateZ(Math.PI/2),
      0xa8aba7,0,.32*radius*Math.sin(a),.32*radius*Math.cos(a));
  }
  const mesh = p.finish();
  mesh.name = "tyre";
  mesh.material.roughness = .66;
  return mesh;
}

export class LandingGear extends T.Group {
  private readonly legs;
  private readonly direction = new T.Vector3();

  constructor(id: AirframeId) {
    super();
    this.name = "landing-gear";
    this.legs = wheelStations(id).map(station => {
      const nose = id === "fa18c" && station.steerable ? hornetNose(station.radius) : undefined;
      const wheel = nose?.wheel ?? tyre(station.radius);
      const leg = nose?.leg ?? strut(station.radius);
      leg.position.set(-station.mountRight, station.mountUp, station.forward);
      this.add(leg, wheel);
      return {station, wheel, leg, poseNose:nose?.pose, folded: undefined as T.Vector3 | undefined};
    });
  }

  // After an impact only, fold the strut about its mount so the tyre
  // rests on the terrain plane. Preserve length, and keep the bend when
  // the wreck bounces. This pose never feeds back into the flight model.
  private foldAtGround(body: T.Object3D, mount: T.Vector3, axis: T.Vector3, radius: number) {
    const axle = mount.clone().add(axis).applyQuaternion(body.quaternion).add(body.position);
    const slope = {dx:0, dz:0};
    const ground = groundAt(axle.x,axle.z,slope);
    const normal = new T.Vector3(-slope.dx,1,-slope.dz).normalize();
    const gap = (axle.y - ground)*normal.y - radius;
    if (gap >= -1e-7) return false;
    normal.applyQuaternion(body.quaternion.clone().invert());
    const length = axis.length();
    const height = T.MathUtils.clamp(axis.dot(normal) - gap,-length,length);
    axis.projectOnPlane(normal);
    // With no lateral offset (upright nose wheel), fold aft.
    if (axis.lengthSq() < 1e-8) axis.set(0,0,-1).projectOnPlane(normal);
    if (axis.lengthSq() < 1e-8) axis.set(1,0,0).projectOnPlane(normal);
    axis.setLength(Math.sqrt(Math.max(0,length*length - height*height))).addScaledVector(normal,height);
    return true;
  }

  update(gear: Undercarriage & { carrier?: Pick<CarrierState,"bar"|"shuttle"> & {time?:number} }, wreck?: T.Object3D, noseLost = false) {
    const extension = gearExtension(gear);
    if (this.parent) poseGearDoors(this.parent, extension);
    const op = gear.carrier;
    const link = op?.shuttle && op.time !== undefined && this.parent && !wreck
      ? launchLink(new CarrierDeck(op.time),this.parent.position,this.parent.quaternion) : undefined;
    this.visible = extension > 0;
    this.legs.forEach((part, i) => {
      const {station, wheel, leg} = part;
      if (!wreck) part.folded = undefined;
      leg.visible = wheel.visible = !noseLost || !station.steerable;
      if (!this.visible || !leg.visible) return;
      const sag = station.steerable && link ? link.compression : gear.compression[i]!;
      const centre = wheelCentre(station, extension, sag);
      wheel.position.set(-centre.right, -centre.down, centre.forward);
      wheel.rotation.set(gear.wheelAngle[i]!, station.steerable ? gear.steering : 0, 0, "YXZ");
      this.direction.subVectors(wheel.position, leg.position);
      if (wreck) {
        if (part.folded) this.direction.copy(part.folded);
        if (this.foldAtGround(wreck,leg.position,this.direction,station.radius)) {
          (part.folded ??= new T.Vector3()).copy(this.direction);
        }
        wheel.position.copy(leg.position).add(this.direction);
      }
      leg.scale.y = this.direction.length();
      leg.quaternion.setFromUnitVectors(LEG_AXIS, this.direction.normalize());
      part.poseNose?.(extension,gear.steering,op?.bar ?? 0,link?.angle);
    });
  }
}

export class Airfield extends T.Group {
  private practice?: PracticeField;
  readonly structures = buildings();
  private landmarks = scenery();
  private units: T.Mesh[] = [];
  readonly life = new Ambient();
  constructor() {
    super();
    this.add(this.structures, outstations(this.structures.material), this.landmarks, fieldLights(), this.life);
  }
  update(s: Sortie, jet: T.Object3D | undefined, time: number, impacted = false, noseLost = false) {
    spin(this.landmarks, time);
    if (s.freeFlight && !this.practice) {
      this.practice = new PracticeField();
      this.add(this.practice);
    }
    this.practice?.update(s.freeFlight && !s.scenario ? [...s.vehicles, ...OFFER_RINGS] : s.vehicles);
    let count = 0;
    for (const v of s.vehicles) {
      if ("id" in v) continue;
      const index = count++;
      let mesh = this.units[index];
      if (!mesh || mesh.userData["kind"] !== v.kind) {
        if (mesh) this.remove(mesh);
        mesh = this.units[index] = vehicle(v.kind);
        mesh.userData["kind"] = v.kind;
        this.add(mesh);
      }
      mesh.visible = true;
      mesh.position.set(v.x,v.y,v.z);
      const turn = v.heading ?? Math.atan2(roadX(v.z+1)-roadX(v.z-1),2);
      const dx = 2*Math.sin(turn), dz = 2*Math.cos(turn);
      const rise = (groundAt(v.x+dx,v.z+dz)-groundAt(v.x-dx,v.z-dz)) / 4;
      mesh.rotation.set(-Math.atan(rise),turn,0,"YXZ");
      mesh.scale.y = v.cleared === undefined ? 1 : .47;
      (mesh.material as T.MeshStandardMaterial).color.setHex(v.cleared === undefined ? 0xffffff : 0x47423d);
    }
    for (let i = count; i < this.units.length; i++) this.units[i]!.visible = false;
    if (!jet) return;
    const existing = jet.getObjectByName("landing-gear");
    const wheels = existing instanceof LandingGear ? existing : new LandingGear(jet.userData["airframe"]);
    if (!existing) jet.add(wheels);
    wheels.update(s, impacted ? jet : undefined, noseLost);
  }
}

