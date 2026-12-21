import { Group, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { radians } from "../src/math";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { ReplayRecorder, parseReplay } from "../src/sim/replay";
import { neutralMerge } from "../src/sim/scenario";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { PilotInput } from "../src/ui/input/pilot-input";
import { snapshotFromMatch } from "../src/viewer";
import { AirframeDamage } from "../src/viewer/airframe-damage";
import { mountFlightSurfaces } from "../src/viewer/flight-surfaces";
import { AirframeSections } from "../src/viewer/fracture";
import { aircraftModel } from "./aircraftModel";

describe.each(AIRFRAME_IDS)("%s pitch surfaces", id => {
  const foreplane = id === "jas39c";
  const elevon = id === "m2000c";
  const prefix = foreplane ? "Canard" : elevon ? "Elevon" : "Stabilator";
  const names = [prefix + "_L", prefix + "_R"] as const;
  const pitchSign = foreplane ? -1 : 1;
  const section = foreplane ? "nose" : elevon ? "left" : "aft";

  it("keeps both pivots fixed and moves the rear edges in aircraft coordinates", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(id);
    const update = mountFlightSurfaces(model, frame)!;
    model.updateMatrixWorld(true);
    const { elevatorMaxRad, elevatorDownRad = elevatorMaxRad, aileronMaxRad } = frame.surfaces;
    const panels = names.map(name => {
      const part = model.getObjectByName(name) as Mesh;
      const pivot = part.getWorldPosition(new Vector3());
      const pos = part.geometry.getAttribute("position");
      const points = Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i));
      const edge = points.reduce((a, b) =>
        a.clone().applyMatrix4(part.matrixWorld).z < b.clone().applyMatrix4(part.matrixWorld).z ? a : b);
      // Independent of the GLB extras, from the two ends of the hinge.
      const side = Math.sign(pivot.x);
      const axis = elevon ? new Vector3(3, -.303 * side, -.41 * side).normalize() : new Vector3(1, 0, 0);
      return { part, pivot, axis, edge, rest: edge.clone().applyMatrix4(part.matrixWorld) };
    });
    expect(panels[0]!.pivot.x * panels[1]!.pivot.x).toBeLessThan(0);
    for (let i = -50; i <= 50; i++) {
      const pitch = i / 50;
      update({ pitch, roll: 0, yaw: 0 });
      model.updateMatrixWorld(true);
      for (const { part, pivot, axis, edge, rest } of panels) {
        const moved = edge.clone().applyMatrix4(part.matrixWorld);
        const angle = pitchSign * Math.max(-elevatorDownRad,pitch * elevatorMaxRad);
        const expected = rest.clone().sub(pivot).applyAxisAngle(axis,angle).add(pivot);
        expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
        expect(moved.distanceTo(expected)).toBeLessThan(1e-6);
        if (i) expect(Math.sign(moved.y - rest.y)).toBe(pitchSign * Math.sign(i));
      }
    }
    for (const roll of [-1, 1]) {
      update({ pitch: 0, roll, yaw: 0 });
      model.updateMatrixWorld(true);
      for (const { part, pivot, edge, rest } of panels) {
        const moved = edge.clone().applyMatrix4(part.matrixWorld);
        if (id === "f5e" || foreplane) expect(moved.distanceTo(rest)).toBeLessThan(1e-7);
        else expect(Math.sign(moved.y - rest.y)).toBe(-Math.sign(pivot.x * roll));
      }
    }
    // An oblique elevon must stay on its own axis even when the two
    // controls together ask for more than the available travel.
    if (id === "f16c") expect(frame.surfaces.differentialTailRad).toBeCloseTo(5.375 * Math.PI / 180, 10);
    const differential = foreplane ? 0 : elevon ? aileronMaxRad :
      frame.surfaces.differentialTailRad ?? .5 * aileronMaxRad;
    for (const pitch of [-1, -.64, .07, .4, 1]) for (const roll of [-1, -.37, 0, .35, 1]) {
      update({ pitch, roll, yaw: 1 });
      model.updateMatrixWorld(true);
      for (const { part, pivot, axis, edge, rest } of panels) {
        const request = pitch * elevatorMaxRad - Math.sign(pivot.x) * roll * differential;
        const expected = rest.clone().sub(pivot)
          .applyAxisAngle(axis, pitchSign * Math.max(-elevatorDownRad, Math.min(elevatorMaxRad, request))).add(pivot);
        expect(edge.clone().applyMatrix4(part.matrixWorld).distanceTo(expected)).toBeLessThan(1e-6);
      }
    }
    update();
    for (const { part } of panels) expect(part.quaternion.w).toBe(1);
  });

  it("tracks the actual actuator state through stick reversal and replay seeks", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(id);
    const update = mountFlightSurfaces(model, frame)!;
    const state = createFreeFlight(id);
    const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": id } }, {});
    const input = new PilotInput();
    input.scheme = "touch";
    input.reset(0);
    const pilot = state.aircraft[0]!;
    const panel = model.getObjectByName(names[0])!;
    const sign = frame.modelYawDeg === 180 ? -1 : pitchSign;
    const angle = () => {
      const { x, y, z, w } = panel.quaternion;
      return Math.sign(x) * 2 * Math.atan2(Math.hypot(x, y, z), w);
    };
    const poses = [];
    const {elevatorMaxRad, elevatorDownRad = elevatorMaxRad, elevatorRateRadS} = frame.surfaces;
    // Let the stick reverse and give even the slower tails a full traverse.
    const travel = (elevatorMaxRad+elevatorDownRad)/elevatorRateRadS;
    const ticks = Math.ceil((travel+.4)*SORTIE_HZ);
    for (const request of [1, -1, 0]) {
      input.setTouchStick(0, request);
      for (let i = 0; i < ticks; i++) {
        stepSortie(state, input.sample(1 / SORTIE_HZ), input.groundControls());
        const jet = snapshotFromMatch(state).aircraft[0]!;
        expect(jet.surfaces).toMatchObject({ pitch: pilot.flcs.pitch, roll: pilot.flcs.roll, yaw: pilot.flcs.yaw });
        update(jet.surfaces);
        expect(angle() * sign).toBeCloseTo(pilot.flcs.pitch * frame.surfaces.elevatorMaxRad, 3);
        if (i === 0) expect(Math.abs(pilot.flcs.pitch - request)).toBeGreaterThan(.25);
        if (i % 10 === 0) {
          recorder.captureNow(state);
          poses.push({ time: recorder.replay.frames.at(-1)!.t, angle: angle() });
        }
      }
    }
    const angles = poses.map(p => p.angle * sign);
    expect(Math.max(...angles)).toBeGreaterThan(.9 * elevatorMaxRad);
    expect(Math.min(...angles)).toBeLessThan(-.9 * elevatorDownRad);
    expect(Math.max(...angles)).toBeLessThanOrEqual(elevatorMaxRad + 1e-7);
    expect(Math.min(...angles)).toBeGreaterThanOrEqual(-elevatorDownRad - 1e-7);
    const replay = parseReplay(recorder.toJSON());
    for (let i = poses.length - 1; i > 0; i--) {
      const a = poses[i]!, b = poses[i - 1]!;
      update(sampleAt(replay, a.time)!.aircraft[0]!.surfaces);
      expect(angle()).toBeCloseTo(a.angle, 3);
      update(sampleAt(replay, (a.time + b.time) / 2)!.aircraft[0]!.surfaces);
      expect(angle()).toBeCloseTo((a.angle + b.angle) / 2, 3);
    }
    for (const frame of replay.frames) delete frame.aircraft[0]!.u;
    const old = sampleAt(replay, .4)!.aircraft[0]!;
    expect(old.surfaces).toBeUndefined();
    update(old.surfaces);
    expect(angle()).toBeCloseTo(0, 10);
  });

  it("retains all moving vertices through damage and freezes the pose when the section separates", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(id);
    const skin = model.children[0]!;
    const update = mountFlightSurfaces(model, frame)!;
    // Preparation can start before the stick changes and finish much later.
    const sections = new AirframeSections(skin, frame, true);
    let steps = 0;
    while (!sections.prepare(0)) {
      update({ pitch: steps % 2 ? .41 : -.83, roll: .2, yaw: .07 });
      ++steps;
    }
    expect(steps).toBeGreaterThan(1);
    const state = createFreeFlight(id);
    const jet = snapshotFromMatch(state).aircraft[0]!;
    const damage = new AirframeDamage(model, new Group(), jet, 0, () => -1000, sections);
    const fragment = sections.parts.get(section)!;
    const match = (name: string, owner = fragment) => {
      const part = skin.getObjectByName(name) as Mesh;
      const scorched = owner.getObjectByName(name) as Mesh;
      const geo = part.geometry;
      const orig = geo.getAttribute("position");
      const posed = scorched.geometry.getAttribute("position");
      expect(posed.count).toBe(geo.index?.count ?? orig.count);
      const a = new Vector3(), b = new Vector3();
      let worst = 0;
      for (let i = 0; i < posed.count; i++) {
        a.fromBufferAttribute(orig, geo.index?.getX(i) ?? i).applyMatrix4(part.matrixWorld);
        b.fromBufferAttribute(posed, i).applyMatrix4(scorched.matrixWorld);
        worst = Math.max(worst, a.distanceTo(b));
      }
      expect(worst).toBeLessThan(2e-6);
    };
    let time = 0;
    for (const pitch of [-1, 1, .31, 0, -.46]) {
      jet.surfaces = { pitch, roll: .46 - .52 * pitch, yaw: -.93 * pitch, flapFraction: (pitch + 1) / 2 };
      update(jet.surfaces);
      damage.update(jet, time += .04, false);
      model.updateMatrixWorld(true);
      match(names[0], elevon ? sections.parts.get("right")! : fragment);
      match(names[1]);
      if (id === "fa18c") {
        match("Rudder_L");
        match("Rudder_R");
      }
      for (const panel of ["Flap", "Flaperon", "Aileron"]) {
        if (!skin.getObjectByName(panel + "_L")) continue;
        const reversed = frame.modelYawDeg === 180;
        match(panel + "_L", sections.parts.get(reversed ? "left" : "right")!);
        match(panel + "_R", sections.parts.get(reversed ? "right" : "left")!);
      }
    }
    const mesh = fragment.getObjectByName(names[1])!;
    const frozen = mesh.matrix.clone();
    const rudder = fragment.getObjectByName("Rudder_R");
    const lastYaw = rudder?.matrix.clone();
    damage.update({
      ...jet, alive: false, integrity: 0, loss: "breakup",
      condition: elevon ? [0, 1, 1, 1, 1, 1, 0, 0]
        : foreplane ? [1, 1, 1, 1, 0, 1, 0, 0] : [1, 1, 1, 0, 1, 1, 0, 0],
    }, time, true);
    expect(damage.separated.has(section)).toBe(true);
    sections.pose({ pitch: 1, roll: 1, yaw: 0 });
    expect(mesh.matrix.equals(frozen)).toBe(true);
    if (id === "fa18c") expect(rudder!.matrix.equals(lastYaw!)).toBe(true);
    if (elevon) {
      expect(damage.separated.has("right")).toBe(false);
      const active = sections.parts.get("right")!.getObjectByName(names[0])!;
      const before = active.matrix.clone();
      sections.pose({ pitch: -1, roll: 0, yaw: 0 });
      expect(active.matrix.equals(before)).toBe(false);
    }
    damage.dispose();
    expect(skin.visible).toBe(true);
    expect(model.children).toEqual([skin]);
  });
});

describe.each(["f5e", "fa18c", "f15c", "mig29a"] as const)("%s ailerons", id => {
  it("rolls in opposite directions about the two wing hinges independently of pitch and yaw", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(id);
    const update = mountFlightSurfaces(model, frame)!;
    model.updateMatrixWorld(true);
    const panels = ["Aileron_L", "Aileron_R"].map(name => {
      const part = model.getObjectByName(name) as Mesh;
      const pivot = part.getWorldPosition(new Vector3());
      // From the inboard and outboard ends, independent of the exported axis.
      const side = Math.sign(pivot.x);
      const axis = {
        fa18c: new Vector3(1, -.06 * side, -.075 * side),
        f5e: new Vector3(1, 0, -.0915 * side),
        f15c: new Vector3(2.063, -.139 * side, -.44526 * side),
        mig29a: new Vector3(1.46, -.038 * side, -.49617 * side),
      }[id].normalize();
      const pos = part.geometry.getAttribute("position");
      const vertices = Array.from({ length: pos.count }, (_, i) => {
        const point = new Vector3().fromBufferAttribute(pos, i);
        return { point, rest: point.clone().applyMatrix4(part.matrixWorld) };
      });
      const edge = vertices.reduce((a, b) => a.rest.z < b.rest.z ? a : b);
      return { part, pivot, side, axis, vertices, edge };
    });
    expect(panels[0]!.side * panels[1]!.side).toBe(-1);
    for (let i = -50; i <= 50; i++) {
      const roll = i / 50;
      update({ pitch: i % 2 ? -1 : 1, roll, yaw: -roll });
      model.updateMatrixWorld(true);
      for (const { part, pivot, side, axis, vertices, edge } of panels) {
        const angle = -side * roll * frame.surfaces.aileronMaxRad;
        expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
        let worst = 0;
        for (const { point, rest } of vertices) {
          const expected = rest.clone().sub(pivot).applyAxisAngle(axis, angle).add(pivot);
          worst = Math.max(worst, point.clone().applyMatrix4(part.matrixWorld).distanceTo(expected));
        }
        expect(worst).toBeLessThan(1e-6);
        if (i) {
          const moved = edge.point.clone().applyMatrix4(part.matrixWorld);
          expect(Math.sign(moved.y - edge.rest.y)).toBe(Math.sign(angle));
        }
      }
    }
    update();
    for (const { part } of panels) expect(part.quaternion.w).toBe(1);
  });
});

// Independent measurements of the two hinge ends in the editable model.
it.each([
  ["f16c",  "Flaperon", 20, 2.84223, -.034, -.31],
  ["f15c",  "Flap",     30, 1.948, -.111, -.42047],
  ["fa18c", "Flap",     45, 1, -.05235, -.13708],
  ["f5e",   "Flap",     20, 1.385, 0, -.12675],
  ["mig29a","Flap",     25, 1.92, -.066, -.6525],
  ["su27s", "Flaperon", 18, 2.98, -.221, -1.24538],
] as const)("%s hinges both trailing edges through their actual flap travel", async (id, name, travel, dx, dy, dz) => {
  const model = await aircraftModel(id);
  const update = mountFlightSurfaces(model, airframe(id))!;
  model.updateMatrixWorld(true);
  const panels = ["L", "R"].map(suffix => {
    const part = model.getObjectByName(name + "_" + suffix) as Mesh;
    const pivot = part.getWorldPosition(new Vector3());
    const side = Math.sign(pivot.x);
    const axis = new Vector3(dx, dy * side, dz * side).normalize();
    const attr = part.geometry.getAttribute("position");
    const points = Array.from({ length: attr.count }, (_, i) => new Vector3().fromBufferAttribute(attr, i));
    const edge = points.reduce((a, b) =>
      a.clone().applyMatrix4(part.matrixWorld).z < b.clone().applyMatrix4(part.matrixWorld).z ? a : b);
    return { part, pivot, axis, edge, rest: edge.clone().applyMatrix4(part.matrixWorld) };
  });
  for (const flapFraction of [0, .25, 2/3, 1, .3]) {
    update({ pitch: 1, roll: 0, yaw: -1, flapFraction });
    model.updateMatrixWorld(true);
    for (const { part, pivot, axis, edge, rest } of panels) {
      const expected = rest.clone().sub(pivot).applyAxisAngle(axis, -radians(travel) * flapFraction).add(pivot);
      expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
      expect(edge.clone().applyMatrix4(part.matrixWorld).distanceTo(expected)).toBeLessThan(1e-6);
    }
    if (id === "fa18c") {
      const droop = model.getObjectByName("Aileron_R")!.quaternion;
      expect(2 * Math.acos(droop.w)).toBeCloseTo(radians(flapFraction === 1 ? 42 : 45 * flapFraction), 6);
    }
  }
  if (name === "Flaperon") {
    update({ pitch: 0, roll: 1, yaw: 0, flapFraction: 1 });
    const angles = panels.map(({ part }) => Math.sign(part.quaternion.x) * 2 * Math.acos(part.quaternion.w));
    expect(Math.min(...angles)).toBeCloseTo(radians(id === "su27s" ? -34 : -20), 6);
    expect(Math.max(...angles)).toBeCloseTo(radians(id === "su27s" ? 9 : 1.5), 6);
  }
});

it("shows actuator travel between key presses and across replay seeks, including old tracks", () => {
  const state = createFreeFlight("fa18c");
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "fa18c" } }, {});
  const pilot = new PilotInput();
  pilot.reset(0);
  const capture = () => {
    const measured = state.aircraft[0]!.flcs.flapFraction!;
    expect(snapshotFromMatch(state).aircraft[0]!.surfaces!.flapFraction).toBe(measured);
    recorder.captureNow(state);
    return measured;
  };
  const start = capture();
  pilot.setKey("KeyR", true);
  for (let i = 0; i < SORTIE_HZ; i++) stepSortie(state, pilot.sample(1 / SORTIE_HZ), {gear:false, brake:true});
  const end = capture();
  expect(end).toBeGreaterThan(0);
  expect(end).toBeLessThan(start);
  const replay = parseReplay(recorder.toJSON());
  const time = replay.frames.at(-1)!.t;
  const flap = (t: number) => sampleAt(replay, t)!.aircraft[0]!.surfaces!.flapFraction;
  expect(flap(time)).toBeCloseTo(end, 3);
  expect(flap(time / 2)).toBeCloseTo((start + end) / 2, 3);
  for (const frame of replay.frames) delete frame.aircraft[0]!.flap;
  expect(flap(time / 2)).toBe(0);
});

describe("Hornet rudders", () => {
  it("turns both trailing edges to the pedal side around separate canted hinges", async () => {
    const frame = airframe("fa18c");
    const model = await aircraftModel(frame.id);
    const update = mountFlightSurfaces(model, frame)!;
    model.updateMatrixWorld(true);
    const rudders = ["Rudder_L", "Rudder_R"].map(name => {
      const part = model.getObjectByName(name) as Mesh;
      const pivot = part.getWorldPosition(new Vector3());
      const side = Math.sign(pivot.x);
      // Measured from the two ends of the hinge in the Blender file,
      // independently of the glTF extras or the panel's local orientation.
      const axis = new Vector3(.626 * side, 1.755, -.387).normalize();
      const pos = part.geometry.getAttribute("position");
      const vertices = Array.from({ length: pos.count }, (_, i) => {
        const point = new Vector3().fromBufferAttribute(pos, i);
        return { point, rest: point.clone().applyMatrix4(part.matrixWorld) };
      });
      expect(Math.abs(pivot.x)).toBeCloseTo(1.254, 6);
      expect(pivot.y).toBeCloseTo(1.3645, 6);
      const aft = vertices.reduce((a, b) => a.rest.z < b.rest.z ? a : b);
      return { part, pivot, side, axis, vertices, aft };
    });
    expect(rudders[0]!.side * rudders[1]!.side).toBe(-1);
    for (let i = -60; i <= 60; i++) {
      const yaw = i / 60;
      update({ pitch: i % 2 ? -1 : 1, roll: -yaw, yaw });
      model.updateMatrixWorld(true);
      for (const { part, pivot, axis, vertices, aft } of rudders) {
        expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
        let worst = 0;
        for (const { point, rest } of vertices) {
          const expected = rest.clone().sub(pivot).applyAxisAngle(axis, yaw * frame.surfaces.rudderMaxRad).add(pivot);
          worst = Math.max(worst, point.clone().applyMatrix4(part.matrixWorld).distanceTo(expected));
        }
        expect(worst).toBeLessThan(1e-6);
        if (yaw) {
          const moved = aft.point.clone().applyMatrix4(part.matrixWorld);
          // Aircraft coordinates have +X to port.
          expect(Math.sign(moved.x - aft.rest.x)).toBe(-Math.sign(yaw));
        }
      }
    }
    update();
    for (const { part } of rudders) expect(part.quaternion.w).toBe(1);
  });

  it("uses the recorded surface angle through pedal reversals, including a backwards seek", async () => {
    const state = createFreeFlight("fa18c");
    const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "fa18c" } }, {});
    const input = new PilotInput();
    input.scheme = "touch";
    input.reset(0);
    const positions = [];
    for (const side of ["right", "left"] as const) {
      input.setTouchAction(side, true);
      for (let i = 0; i < 180; i++) {
        stepSortie(state, input.sample(1 / SORTIE_HZ), input.groundControls());
        if (i % 9) continue;
        recorder.captureNow(state);
        positions.push({ time: recorder.replay.frames.at(-1)!.t, yaw: state.aircraft[0]!.flcs.yaw });
      }
      input.setTouchAction(side, false);
    }
    expect(Math.max(...positions.map(p => p.yaw))).toBeGreaterThan(.45);
    expect(Math.min(...positions.map(p => p.yaw))).toBeLessThan(-.45);
    const replay = parseReplay(recorder.toJSON());
    for (const { time, yaw } of positions.reverse()) {
      expect(sampleAt(replay, time)!.aircraft[0]!.surfaces!.yaw).toBeCloseTo(yaw, 3);
    }
  });
});
