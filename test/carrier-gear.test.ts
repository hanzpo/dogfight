import { Box3, Group, Mesh, type Object3D, Texture, Vector3 } from "three";
import { expect, it } from "vitest";
import { BAR, BAR_REACH, HOOK, LAUNCH_TRACKS, SHUTTLE_END, SHUTTLE_START, barDimensions, hookTip } from "../src/sim/carrier-layout";
import { STATIC_SAG, STRUT_TRAVEL, wheelStations } from "../src/sim/gear-geometry";
import { createUndercarriage } from "../src/sim/landing-gear";
import { GEAR_TICKS } from "../src/sim/runway";
import { LandingGear } from "../src/viewer/airfield";
import { mountCarrierGear } from "../src/viewer/carrier-gear";
import { carrierState, launchLink } from "../src/sim/carrier-gear";
import { CarrierDeck } from "../src/sim/carrier-motion";
import { FLIGHT_HZ } from "../src/sim/config";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { DeckEquipment } from "../src/viewer/carrier-equipment";
import { Deflector } from "../src/viewer/carrier-deflector";
import { aircraftModel, loadModel } from "./aircraftModel";

function skinFaces(jet: Object3D) {
  return jet.getObjectByName("Airframe_Static")!.children.reduce((count, child) =>
    count + (child instanceof Mesh ? child.geometry.index.count / 3 : 0), 0);
}

it("moves the Hornet GLB's own shoe through the contact arc without altering the template", async () => {
  const template = await aircraftModel("fa18c");
  const original = skinFaces(template);
  const jet = template.clone();
  const update = mountCarrierGear(jet, "fa18c")!;
  // Six material groups make up the shaft, bands, shoe, pin and bore.
  expect(original - skinFaces(jet)).toBe(1004);
  expect(skinFaces(template)).toBe(original);
  expect(template.getObjectByName("Tailhook")).toBeUndefined();
  const hook = jet.getObjectByName("Tailhook") as Mesh;
  const pos = hook.geometry.getAttribute("position");
  const p = new Vector3();
  let contact = -1;
  for (let i = 0; i < pos.count; ++i) {
    p.fromBufferAttribute(pos, i);
    if (Math.hypot(p.x, p.y, p.z + HOOK.length) < 1e-6) contact = i;
  }
  expect(contact).toBeGreaterThanOrEqual(0);
  for (const fraction of [0, .25, .75, 1, .55, 0]) {
    const angle = HOOK.up + fraction * (HOOK.down - HOOK.up);
    update(angle);
    jet.updateMatrixWorld(true);
    const tip = hookTip(angle);
    p.fromBufferAttribute(pos, contact).applyMatrix4(hook.matrixWorld);
    expect(Math.hypot(p.x, p.y - tip.y, p.z - tip.z)).toBeLessThan(1e-6);
    if (fraction >= .5) {
      let bottom = Infinity;
      for (let i = 0; i < pos.count; ++i) {
        bottom = Math.min(bottom, p.fromBufferAttribute(pos, i).applyMatrix4(hook.matrixWorld).y);
      }
      expect(bottom).toBeCloseTo(tip.y, 6);
    }
  }
  const hinge = hook.parent!;
  update(HOOK.up, true);
  expect(hinge.visible).toBe(false);
  update(HOOK.up);
  expect(hinge.visible).toBe(true);
  const second = template.clone();
  mountCarrierGear(second, "fa18c")!(HOOK.down);
  expect(skinFaces(second)).toBe(skinFaces(jet));
  expect(hook.rotation.x).toBeCloseTo(-HOOK.up);
  expect(mountCarrierGear(template, "f16c")).toBeUndefined();
  expect(mountCarrierGear(new Group(), "fa18c")).toBeUndefined();
});

it("carries two turning Hornet nose tyres on a steering axle at the simulated contact", () => {
  const wheels = new LandingGear("fa18c");
  const gear = createUndercarriage();
  const stations = wheelStations("fa18c");
  const slot = stations.findIndex(s => s.steerable);
  const {radius} = stations[slot]!;
  const wheel = wheels.children.filter(c => c.name === "tyre")[slot] as Mesh;
  const fork = wheels.getObjectByName("LaunchFork")!;
  const pos = wheel.geometry.getAttribute("position");
  const p = new Vector3();
  const left = new Box3(), right = new Box3();
  for (let i = 0; i < pos.count; ++i) {
    p.fromBufferAttribute(pos, i);
    (p.x < 0 ? left : right).expandByPoint(p);
  }
  expect(right.min.x).toBeGreaterThan(.14);
  expect(left.max.x).toBeCloseTo(-right.min.x, 6);
  expect(left.min.x).toBeCloseTo(-right.max.x, 6);
  for (const side of [left,right]) {
    expect(side.min.y).toBeCloseTo(-radius,6);
    expect(side.max.y).toBeCloseTo(radius,6);
  }
  gear.steering = .23;
  gear.wheelAngle[slot] = 2.1;
  for (const fraction of [.05,.5,1]) {
    gear.gearTicks = Math.round(fraction * GEAR_TICKS);
    gear.compression[slot] = fraction === 1 ? STATIC_SAG : 0;
    wheels.update(gear);
    wheels.updateMatrixWorld(true);
    const relative = fork.matrixWorld.clone().invert().multiply(wheel.matrixWorld);
    expect(p.set(0,0,0).applyMatrix4(relative).length()).toBeLessThan(1e-8);
    expect(p.set(1,0,0).applyMatrix4(relative).distanceTo(new Vector3(1,0,0))).toBeLessThan(1e-8);
    expect(p.set(0,1,0).applyMatrix4(relative).z).toBeCloseTo(Math.sin(2.1), 8);
  }
  expect(new LandingGear("f16c").getObjectByName("LaunchFork")).toBeUndefined();
});

it("keeps the launch bar between the tyres and its toe on the shuttle through strut travel", () => {
  const wheels = new LandingGear("fa18c");
  const gear = {...createUndercarriage(), carrier: {bar:0}};
  const stations = wheelStations("fa18c");
  const slot = stations.findIndex(s => s.steerable);
  const { radius } = stations[slot]!;
  const wheel = wheels.children.filter(child => child.name === "tyre")[slot]!;
  const bar = wheels.getObjectByName("LaunchBar") as Mesh;
  const pos = bar.geometry.getAttribute("position");
  const p = new Vector3();
  for (const [sag, steering] of [[0, -.2], [STATIC_SAG, 0], [STRUT_TRAVEL, .25]] as const) {
    gear.compression[slot] = sag;
    gear.steering = steering;
    for (const fraction of [0, .5, 1]) {
      gear.carrier.bar = fraction;
      wheels.update(gear);
      wheels.updateMatrixWorld(true);
      const relative = wheel.matrixWorld.clone().invert().multiply(bar.matrixWorld);
      let halfWidth = 0, bottom = Infinity, reach = 0;
      for (let i = 0; i < pos.count; ++i) {
        p.fromBufferAttribute(pos, i).applyMatrix4(relative);
        halfWidth = Math.max(halfWidth, Math.abs(p.x));
        if (p.y < bottom) { bottom = p.y; reach = p.z; }
      }
      expect(halfWidth).toBeLessThan(.14);
      if (fraction === 0) expect(new Box3().setFromObject(bar, true).max.y).toBeLessThan(-.64);
      if (fraction === 1) {
        expect(bottom).toBeCloseTo(BAR.bed-radius, 6);
        expect(reach).toBeCloseTo(BAR_REACH, 6);
      } else expect(bottom).toBeGreaterThan(0);
    }
  }
  gear.carrier.bar = 0;
  gear.compression[slot] = 0;
  gear.steering = 0;
  gear.gearTicks = 1;
  wheels.update(gear);
  wheels.updateMatrixWorld(true);
  expect(new Box3().setFromObject(bar, true).min.y).toBeGreaterThan(-.61);
  wheels.update(gear, undefined, true);
  wheels.traverseVisible(part => expect(part).not.toBe(bar));
  gear.gearTicks = 0;
  wheels.update(gear);
  expect(wheels.visible).toBe(false);
});

it("keeps the loaded nose gear and visible pin on the shuttle until the end of the rail", () => {
  const rig = new DeckEquipment(), jet = new Group(), wheels = new LandingGear("fa18c");
  jet.add(wheels);
  const bar = wheels.getObjectByName("LaunchBar")!;
  const shuttle = rig.getObjectByName("Shuttle1")!;
  const radius = wheelStations("fa18c").find(w => w.steerable)!.radius;
  const {length} = barDimensions(radius);
  const state = createFreeFlight("fa18c",[],{preset:"clean",fuel:55},"runway","kestrel");
  const s = state.sortie, ops = s.carrier!, body = state.aircraft[0]!;
  const controls = {...body.controls, throttle:1, pitch:1, yaw:1};
  const switches = {gear:false,brake:false};
  for (let i=0; i<4*FLIGHT_HZ; ++i) stepSortie(state,controls,switches);
  let gap = 0, error = 0, travel = 0;
  for (let i=0; i<5*FLIGHT_HZ && ops.shuttle; ++i) {
    stepSortie(state,controls,{...switches,catapult:i===0});
    const deck = new CarrierDeck(state.time);
    jet.position.copy(body.position);
    jet.quaternion.copy(body.orientation);
    const link = launchLink(deck,jet.position,jet.quaternion);
    if (!ops.shuttle) {
      expect(link.toe.z).toBeGreaterThanOrEqual(SHUTTLE_END);
      break;
    }
    wheels.update(s);
    jet.updateMatrixWorld(true);
    rig.update(ops,deck,jet);
    const pin = deck.local(bar.localToWorld(new Vector3(0,0,length)));
    const seat = shuttle.position.clone();
    seat.y += BAR.bed+BAR.pinRadius;
    error = Math.max(error,pin.distanceTo(seat),Math.abs(ops.shuttle.travel+SHUTTLE_START-pin.z));
    gap = Math.max(gap,link.gap);
    travel = ops.shuttle.travel;
  }
  expect(ops.reset?.track).toBe(0);
  expect(travel).toBeGreaterThan(SHUTTLE_END-SHUTTLE_START-1);
  expect(gap).toBeLessThan(.001);
  expect(error).toBeLessThan(.005);
  for (let i=0;i<FLIGHT_HZ/2;++i) stepSortie(state,controls,switches);
  expect(launchLink(new CarrierDeck(state.time),body.position,body.orientation).gap).toBeGreaterThan(.25);
});

it("folds both links to the pins on the moving deflector, including after disconnection", async () => {
  const scene = await loadModel("/models/kestrel.glb");
  const screen = new Deflector(scene,new Texture());
  expect(scene.getObjectByName("Deflector")).toBeUndefined();
  expect(screen.plate.count).toBe(6);
  const arm = screen.getObjectByName("DeflectorArm")!;
  const ram = screen.getObjectByName("DeflectorRam")!;
  const ops = carrierState();
  for (const [track,x] of LAUNCH_TRACKS.entries()) {
    ops.barTrack = track;
    for (let tick=0;tick<64;tick++) {
      ops.bar = 1-tick/64;
      screen.update(ops);
      screen.updateMatrixWorld(true);
      expect(screen.position.x).toBe(x);
      const knee = new Vector3(0,0,-1.62).applyMatrix4(arm.matrixWorld);
      const eye = new Vector3(0,0,-1.33).applyMatrix4(ram.matrixWorld);
      const pin = new Vector3(0,-.265,-2.04).applyMatrix4(screen.plate.matrixWorld);
      expect(knee.distanceTo(ram.getWorldPosition(new Vector3()))).toBeLessThan(1e-9);
      expect(pin.distanceTo(eye)).toBeLessThan(1e-9);
    }
    ops.bar = 0;
    screen.update(ops);
    expect(screen.visible).toBe(false);
  }
});
