import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { Vector3 } from "three";
import { BASE, groundAt } from "../src/sim/airfield";
import { CARRIER_ID } from "../src/sim/carrier-layout";
import { cloneFlight } from "../src/sim/flight-log";
import {
  createVehicle, fits, stepVehicle, vehicleCentre, vehicleOrientation, vehicleSpeed, water,
  VEHICLE_KINDS, VEHICLES, type DriveWorld, type GroundVehicle, type VehicleKind,
} from "../src/sim/ground-vehicle";
import { SORTIE_HZ } from "../src/sim/runway";
import { canDrive, createFreeFlight, DRIVE_REACH_M, jetDistance, stepSortie, type SortieState } from "../src/sim/sortie";
import { snapshotFromMatch } from "../src/viewer";

const DT = 1 / SORTIE_HZ;
const G = 9.81;

function plane(dx = 0, dz = 0, paved = true): DriveWorld {
  return {
    height(x, z, slope) {
      if (slope) {
        slope.dx = dx;
        slope.dz = dz;
      }
      return 100 + dx * x + dz * z;
    },
    paved: () => paved,
    closed: () => false,
    strikes: () => false,
  };
}

function run(v: GroundVehicle, seconds: number, pedal: number, steer = 0, world = plane(), handbrake = false) {
  for (let i = 0; i < seconds * SORTIE_HZ; i++) stepVehicle(v, { pedal, steer, handbrake }, DT, world);
}

function moving(kind: VehicleKind, speed: number, world = plane()) {
  const v = createVehicle(kind, 0, 0, 0, world);
  v.vz = speed;
  return v;
}

describe("ground vehicle", () => {
  it.each(VEHICLE_KINDS)("the %s reaches its top speed on pavement and no more", kind => {
    const v = createVehicle(kind, 0, 0, 0, plane());
    let fastest = 0;
    for (let i = 0; i < 240 * SORTIE_HZ; i++) {
      stepVehicle(v, { pedal: 1, steer: 0, handbrake: false }, DT, plane());
      fastest = Math.max(fastest, vehicleSpeed(v));
    }
    const top = VEHICLES[kind].topSpeedMps;
    expect(fastest).toBeLessThanOrEqual(top);
    expect(vehicleSpeed(v)).toBeGreaterThan(top * .98);
  });

  it("is slower off pavement", () => {
    const road = createVehicle("car", 0, 0, 0, plane());
    const grass = createVehicle("car", 0, 0, 0, plane(0, 0, false));
    run(road, 60, 1);
    run(grass, 60, 1, 0, plane(0, 0, false));
    expect(vehicleSpeed(grass)).toBeLessThan(vehicleSpeed(road) * .65);
  });

  it("takes about the textbook distance to stop from 100 km/h", () => {
    const stop = (kind: VehicleKind) => {
      const v = moving(kind, 100 / 3.6);
      let ticks = 0;
      while (vehicleSpeed(v) > 0 && ticks++ < 60 * SORTIE_HZ) {
        stepVehicle(v, { pedal: vehicleSpeed(v) > .5 ? -1 : 0, steer: 0, handbrake: false }, DT, plane());
      }
      run(v, 2, 0);
      expect(vehicleSpeed(v)).toBe(0);
      return v.z;
    };
    const car = stop("car");
    expect(car).toBeGreaterThan(38);
    expect(car).toBeLessThan(48);
    expect(stop("truck")).toBeGreaterThan(car);
  });

  it.each(VEHICLE_KINDS)("the %s turns on its published circle at walking pace", kind => {
    const spec = VEHICLES[kind];
    const v = createVehicle(kind, 0, 0, 0, plane());
    const wheels: Array<[number, number]> = [];
    for (let i = 0; i < 90 * SORTIE_HZ; i++) {
      const pedal = Math.max(-.2, Math.min(.3, (2 - vehicleSpeed(v)) * .5));
      stepVehicle(v, { pedal, steer: 1, handbrake: false }, DT, plane());
      if (i < 10 * SORTIE_HZ || i % 12) continue;
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      wheels.push([v.x + s * spec.wheelbaseM + c * spec.trackM / 2, v.z + c * spec.wheelbaseM - s * spec.trackM / 2]);
    }
    let diameter = 0;
    for (const a of wheels) for (const b of wheels) diameter = Math.max(diameter, Math.hypot(a[0] - b[0], a[1] - b[1]));
    expect(diameter).toBeGreaterThan(spec.turningCircleM * .99);
    expect(diameter).toBeLessThan(spec.turningCircleM * 1.01);
  });

  it("turns right for a right steer and slides wide when the corner is too fast", () => {
    const v = moving("car", 25);
    const course = () => Math.atan2(v.vx, v.vz);
    let slid = false, distance = 0, before = course();
    let turned = 0, heaviest = 0;
    for (let i = 0; i < 1.5 * SORTIE_HZ; i++) {
      const vx = v.vx, vz = v.vz;
      stepVehicle(v, { pedal: 0, steer: 1, handbrake: false }, DT, plane());
      slid ||= v.sliding;
      distance += Math.hypot(v.vx, v.vz) * DT;
      const now = course();
      turned += Math.atan2(Math.sin(now - before), Math.cos(now - before));
      before = now;
      heaviest = Math.max(heaviest, Math.hypot(v.vx - vx, v.vz - vz) / DT);
    }
    expect(turned).toBeLessThan(0);
    expect(v.vx).toBeLessThan(0);
    expect(slid).toBe(true);
    const commanded = VEHICLES.car.wheelbaseM / Math.tan(v.steer);
    expect(distance / Math.abs(turned)).toBeGreaterThan(2.5 * commanded);
    expect(heaviest).toBeLessThan(VEHICLES.car.grip * G * 1.02);

    const slow = moving("car", 5);
    run(slow, 1, 0, 1);
    expect(slow.sliding).toBe(false);
  });

  it("climbs slower uphill than it runs downhill", () => {
    const speedAfter = (kind: VehicleKind, rise: number, seconds: number) => {
      const v = createVehicle(kind, 0, 0, 0, plane(0, rise));
      run(v, seconds, 1, 0, plane(0, rise));
      return vehicleSpeed(v);
    };
    expect(speedAfter("car", .1, 6)).toBeLessThan(speedAfter("car", 0, 6));
    expect(speedAfter("car", 0, 6)).toBeLessThan(speedAfter("car", -.1, 6));
    expect(speedAfter("truck", .1, 120)).toBeLessThan(VEHICLES.truck.topSpeedMps * .7);
    const parked = createVehicle("truck", 0, 0, 0, plane(0, .1));
    run(parked, 10, 0, 0, plane(0, .1));
    expect(parked.vz).toBe(0);
  });

  it("stands on the slope it is on", () => {
    const world = plane(.08, -.12);
    const v = createVehicle("van", 0, 0, .7, world);
    run(v, 4, .5, .3, world);
    const centre = vehicleCentre(v);
    expect(centre.y).toBeCloseTo(world.height(centre.x, centre.z), 6);
    const up = new Vector3(0, 1, 0).applyQuaternion(vehicleOrientation(v));
    const normal = new Vector3(-.08, 1, .12).normalize();
    expect(up.angleTo(normal)).toBeLessThan(1e-6);
  });

  it("follows the real ground across the hills", () => {
    const v = createVehicle("car", BASE.x + 700, BASE.z, Math.PI / 2);
    let lowest = Infinity, highest = -Infinity;
    for (let i = 0; i < 30 * SORTIE_HZ; i++) {
      stepVehicle(v, { pedal: 1, steer: .1, handbrake: false }, DT);
      const centre = vehicleCentre(v);
      expect(Math.abs(centre.y - groundAt(centre.x, centre.z))).toBeLessThan(.5);
      lowest = Math.min(lowest, centre.y);
      highest = Math.max(highest, centre.y);
    }
    expect(Math.hypot(v.x - BASE.x - 700, v.z - BASE.z)).toBeGreaterThan(200);
    expect(highest - lowest).toBeGreaterThan(1);
  });

  it("stops at the shore", () => {
    let shore: { x: number; z: number; heading: number } | undefined;
    for (let a = 0; a < 64 && !shore; a++) {
      const heading = a / 64 * 2 * Math.PI;
      for (let d = 1600; d < 30_000; d += 10) {
        const x = BASE.x + Math.sin(heading) * d, z = BASE.z + Math.cos(heading) * d;
        if (!water(x, z)) continue;
        shore = { x, z, heading };
        break;
      }
    }
    expect(shore).toBeDefined();
    const { x, z, heading } = shore!;
    const v = createVehicle("car", x - Math.sin(heading) * 60, z - Math.cos(heading) * 60, heading);
    expect(fits("car", v.x, v.z, v.heading)).toBe(true);
    for (let i = 0; i < 40 * SORTIE_HZ; i++) stepVehicle(v, { pedal: 1, steer: 0, handbrake: false }, DT);
    expect(vehicleSpeed(v)).toBe(0);
    const nose = vehicleCentre(v);
    const reach = VEHICLES.car.lengthM / 2;
    const front = { x: nose.x + Math.sin(v.heading) * reach, z: nose.z + Math.cos(v.heading) * reach };
    expect(water(front.x, front.z)).toBe(false);
    expect(Math.hypot(front.x - x, front.z - z)).toBeLessThan(15);
    for (let i = 0; i < 3 * SORTIE_HZ; i++) stepVehicle(v, { pedal: -1, steer: 0, handbrake: false }, DT);
    expect(vehicleSpeed(v)).toBeLessThan(0);
  });
});

const idle = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false };
const hold = { gear: false, brake: true };

function parked(): SortieState {
  const state = createFreeFlight("f16c");
  for (let i = 0; i < 3 * SORTIE_HZ; i++) stepSortie(state, idle, hold);
  return state;
}

function tick(state: SortieState, seconds: number, input = idle, switches: Parameters<typeof stepSortie>[2] = { gear: false, brake: false }) {
  for (let i = 0; i < seconds * SORTIE_HZ; i++) stepSortie(state, input, switches);
}

describe("getting in and out", () => {
  it("parks a car beside a stopped jet and leaves the jet on its brakes", () => {
    const state = parked();
    expect(canDrive(state)).toBe(true);
    const jet = state.aircraft[0]!;
    const where = jet.position.clone();
    const ammo = jet.ammo;
    stepSortie(state, idle, { ...hold, drive: true });
    const car = state.sortie.drive!;
    expect(car.kind).toBe("car");
    expect(jetDistance(state)).toBeLessThan(DRIVE_REACH_M);
    expect(jetDistance(state)).toBeGreaterThan(5);
    tick(state, 8, { ...idle, pitch: -1, throttle: 1, fire: true });
    expect(vehicleSpeed(car)).toBeGreaterThan(10);
    expect(jet.position.distanceTo(where)).toBeLessThan(.5);
    expect(jet.commandedControls.throttle).toBe(0);
    expect(jet.ammo).toBe(ammo);
    expect(state.projectiles).toHaveLength(0);
    expect(state.finished).toBe(false);
  });

  it("refuses while the jet moves", () => {
    const state = createFreeFlight("f16c");
    state.aircraft[0]!.velocity.set(0, 0, 5);
    expect(canDrive(state)).toBe(false);
    stepSortie(state, idle, { gear: false, brake: false, drive: true });
    expect(state.sortie.drive).toBeUndefined();
  });

  it("refuses on the carrier", () => {
    const state = createFreeFlight("fa18c", [], undefined, "runway", CARRIER_ID);
    for (let i = 0; i < 3 * SORTIE_HZ; i++) stepSortie(state, idle, hold);
    expect(canDrive(state)).toBe(false);
  });

  it("only lets the pilot out near the jet and stopped", () => {
    const state = parked();
    stepSortie(state, idle, { ...hold, drive: true });
    tick(state, 1, { ...idle, pitch: -1 });
    stepSortie(state, idle, { gear: false, brake: false, drive: true });
    expect(state.sortie.drive).toBeDefined();
    tick(state, 10, { ...idle, pitch: -1 });
    tick(state, 8, idle, hold);
    expect(vehicleSpeed(state.sortie.drive!)).toBe(0);
    expect(jetDistance(state)).toBeGreaterThan(DRIVE_REACH_M);
    stepSortie(state, idle, { gear: false, brake: false, drive: true });
    expect(state.sortie.drive).toBeDefined();

    const near = parked();
    stepSortie(near, idle, { ...hold, drive: true });
    tick(near, 1);
    stepSortie(near, idle, { gear: false, brake: false, drive: true });
    expect(near.sortie.drive).toBeUndefined();
  });

  it("changes vehicle only while stopped", () => {
    const state = parked();
    stepSortie(state, idle, { ...hold, drive: true });
    tick(state, 2, { ...idle, pitch: -1 });
    stepSortie(state, idle, { gear: false, brake: false, selection: "next" });
    expect(state.sortie.drive!.kind).toBe("car");
    tick(state, 4, idle, hold);
    stepSortie(state, idle, { gear: false, brake: false, selection: "next" });
    expect(state.sortie.drive!.kind).toBe("van");
    expect(state.sortie.stores.selected).toBe(createFreeFlight("f16c").sortie.stores.selected);
  });

  it("keeps the vehicle through a checkpoint and in the snapshot", () => {
    const state = parked();
    stepSortie(state, idle, { ...hold, drive: true });
    tick(state, 3, { ...idle, pitch: -1, roll: .4 });
    const saved = cloneFlight(state);
    const at = { ...state.sortie.drive! };
    tick(state, 3, { ...idle, pitch: -1 });
    const restored = cloneFlight(saved);
    expect(restored.sortie.drive).toEqual(at);
    expect(restored.sortie.drive).not.toBe(saved.sortie.drive);
    tick(restored, 3, { ...idle, pitch: -1 });
    expect(restored.sortie.drive).toEqual(state.sortie.drive);
    const snapshot = snapshotFromMatch(state);
    expect(snapshot.sortie!.drive).toEqual(state.sortie.drive);
    expect(snapshot.sortie!.drive).not.toBe(state.sortie.drive);
  });
});

describe("drive controls", () => {
  it("gets in on the drive key and turns the throttle keys into pedals", () => {
    const input = new PilotInput(DEFAULT_SETTINGS);
    input.reset(.3);
    input.setKey(DEFAULT_SETTINGS.bindings.drive, true);
    input.sample(DT);
    expect(input.groundControls().drive).toBe(true);
    expect(input.groundControls().drive).toBeUndefined();
    input.driving = true;
    input.setKey(DEFAULT_SETTINGS.bindings.powerUp, true);
    const controls = input.sample(DT);
    expect(controls.throttle).toBe(.3);
    expect(input.groundControls().pedal).toBe(1);
  });

  it("uses LB and D-pad right on a gamepad, without cycling or dropping chaff", () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    vi.stubGlobal("navigator", { getGamepads: () => [{ connected: true, index: 0, id: "pad", axes: [0, 0, 0, 0], buttons }] });
    try {
      const input = new PilotInput(DEFAULT_SETTINGS);
      input.scheme = "gamepad";
      buttons[4] = { pressed: true, value: 1 };
      input.sample(DT);
      buttons[15] = { pressed: true, value: 1 };
      input.sample(DT);
      const ground = input.groundControls();
      expect(ground.drive).toBe(true);
      expect(ground.selection).toBeUndefined();
      buttons[4] = { pressed: false, value: 0 };
      expect(input.sample(DT).chaff).toBe(false);
      expect(input.groundControls()).not.toHaveProperty("selection");
      buttons[15] = { pressed: false, value: 0 };
      input.sample(DT);
      input.groundControls();
      buttons[15] = { pressed: true, value: 1 };
      input.sample(DT);
      expect(input.groundControls().selection).toBe("next");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
