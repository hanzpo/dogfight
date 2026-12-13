import { Box3, Group, Mesh, Quaternion, Sphere, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { STATIC_SAG, wheelCentre, wheelStations } from "../src/sim/gear-geometry";
import { createUndercarriage } from "../src/sim/landing-gear";
import { GEAR_TICKS, gearExtension, SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { LandingGear } from "../src/viewer/airfield";
import { GEAR_DOOR_LEAD, gearDoorOpening, mountGearDoors } from "../src/viewer/gear-doors";
import { mountRemoteGear, poseRemoteGear } from "../src/viewer/remote";
import { aircraftModel } from "./aircraftModel";

const level = { pitch: 0, roll: 0, yaw: 0, throttle: .6, fire: false };

function doors(model: Group) {
  return model.getObjectByName("GearDoorAssembly")!.children;
}

function opened(model: Group) {
  return doors(model).map(door => door.quaternion.angleTo(new Quaternion()));
}

describe("the gear door schedule", () => {
  it("is flush with the gear up and fully open once the gear has started down", () => {
    expect(gearDoorOpening(0)).toBe(0);
    expect(gearDoorOpening(GEAR_DOOR_LEAD)).toBe(1);
    expect(gearDoorOpening(1)).toBe(1);
    for (let e = 0; e < GEAR_DOOR_LEAD; e += .01) expect(gearDoorOpening(e + .01)).toBeGreaterThan(gearDoorOpening(e));
  });
});

describe.each(AIRFRAME_IDS)("the %s gear doors", id => {
  it("hinge a nose pair on their outer edges and each main door inboard, clear of the wheels and the ground", async () => {
    const model = await aircraftModel(id);
    model.updateMatrixWorld(true);
    const names = doors(model).map(door => door.name).sort();
    expect(names).toEqual(["GearDoorMainL", "GearDoorMainR", "GearDoorNoseL", "GearDoorNoseR"]);
    const closed = new Map(doors(model).map(door => [door.name, new Box3().setFromObject(door, true)]));
    for (const door of doors(model)) {
      expect(door.userData.travel).toBeGreaterThan(80);
      expect(door.userData.travel).toBeLessThan(95);
      door.traverse(part => {
        if (part instanceof Mesh) expect(part.geometry.morphAttributes.position).toBeUndefined();
      });
      // The hinge runs fore and aft along the door's edge: nose doors on the outside, mains inboard.
      const axis = new Vector3().fromArray(door.userData.hingeAxis).transformDirection(door.parent!.matrixWorld);
      expect(Math.abs(axis.z)).toBeGreaterThan(.99);
      const box = closed.get(door.name)!;
      const hinge = new Vector3().setFromMatrixPosition(door.matrixWorld);
      const outer = Math.abs(box.min.x) > Math.abs(box.max.x) ? box.min.x : box.max.x;
      const inner = outer === box.min.x ? box.max.x : box.min.x;
      expect(hinge.x).toBeCloseTo(door.name.startsWith("GearDoorNose") ? outer : inner, 1);
    }
    const pose = mountGearDoors(model)!;
    // The doors must not stay in the static skin baked for damage.
    expect(model.children[0]!.getObjectByName("GearDoorAssembly")).toBeUndefined();
    pose(1);
    model.updateMatrixWorld(true);
    const ground = Math.min(...wheelStations(id).map(wheel => -wheelCentre(wheel, 1, STATIC_SAG).down - wheel.radius));
    const wheels = wheelStations(id).map(wheel => {
      const centre = wheelCentre(wheel, 1, STATIC_SAG);
      return new Sphere(new Vector3(-centre.right, -centre.down, centre.forward), wheel.radius);
    });
    for (const door of doors(model)) {
      const box = new Box3().setFromObject(door, true);
      const before = closed.get(door.name)!;
      expect(box.min.y).toBeLessThan(before.min.y - .1);
      expect(box.min.y - ground).toBeGreaterThan(.25);
      for (const wheel of wheels) expect(box.intersectsSphere(wheel)).toBe(false);
    }
    // Each model copy poses its own doors.
    const copy = model.clone(true);
    pose(0);
    expect(opened(model).every(angle => angle < 1e-9)).toBe(true);
    expect(opened(copy).every(angle => angle > 1.4)).toBe(true);
  });
});

describe("the gear doors in each view", () => {
  it("follow the simulated gear on the player's jet", async () => {
    const state = createFreeFlight("f16c", [], undefined, "airborne");
    const model = await aircraftModel("f16c");
    mountGearDoors(model);
    // As the airfield poses the player's gear every frame.
    const wheels = new LandingGear("f16c");
    model.add(wheels);
    let seen = 0, travel = 0;
    // Press the gear switch to lower it, then again to raise it.
    for (const press of [false, true, true]) {
      for (let i = 0; i < 3 * SORTIE_HZ; i++) {
        stepSortie(state, level, { gear: press && i === 0, brake: false });
        wheels.update(state.sortie);
        const want = gearDoorOpening(gearExtension(state.sortie));
        for (const [i, door] of doors(model).entries()) {
          expect(opened(model)[i]).toBeCloseTo(want * door.userData.travel * Math.PI / 180, 6);
        }
        if (want > 0 && want < 1) seen++;
        travel = Math.max(travel, want);
      }
    }
    expect(seen).toBeGreaterThan(2);
    expect(travel).toBe(1);
    expect(gearExtension(state.sortie)).toBe(0);
    expect(opened(model).every(angle => angle < 1e-9)).toBe(true);
  });

  it("follow the gear another player sends", async () => {
    const model = await aircraftModel("su27s");
    mountGearDoors(model);
    mountRemoteGear(model, "su27s");
    const gear = createUndercarriage();
    for (const ticks of [0, GEAR_TICKS * GEAR_DOOR_LEAD / 2, GEAR_TICKS]) {
      gear.gearTicks = ticks;
      poseRemoteGear(model, gear, false);
      const want = gearDoorOpening(ticks / GEAR_TICKS);
      expect(opened(model).every(angle => angle > 0 === want > 0)).toBe(true);
      for (const [i, door] of doors(model).entries()) {
        expect(opened(model)[i]).toBeCloseTo(want * door.userData.travel * Math.PI / 180, 6);
      }
    }
  });
});
