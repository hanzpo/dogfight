import { Group, Mesh, Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { radians } from "../src/math";
import { AIRFRAME_IDS, type AirframeId, airframe } from "../src/sim/airframes";
import type { StartPosition } from "../src/sim/flight-start";
import { FULCRUM_LEF } from "../src/sim/fulcrum";
import { FLANKER_LE } from "../src/sim/flanker";
import { LEADING_EDGE_FLAP } from "../src/sim/gripen";
import { ReplayRecorder, parseReplay } from "../src/sim/replay";
import { neutralMerge } from "../src/sim/scenario";
import { SORTIE_HZ } from "../src/sim/runway";
import { TIGER_LE_MAX_RAD } from "../src/sim/tiger";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { PilotInput } from "../src/ui/input/pilot-input";
import { snapshotFromMatch } from "../src/viewer";
import { AirframeDamage } from "../src/viewer/airframe-damage";
import { type SurfacePosition, mountFlightSurfaces } from "../src/viewer/flight-surfaces";
import { AirframeSections } from "../src/viewer/fracture";
import { aircraftModel } from "./aircraftModel";

function meshesOf(part: Object3D) {
  const meshes: Mesh[] = [];
  part.traverse(node => { if (node instanceof Mesh) meshes.push(node); });
  return meshes;
}

function verticesOf(part: Object3D) {
  return meshesOf(part).flatMap(mesh => {
    const pos = mesh.geometry.getAttribute("position");
    return Array.from({ length: pos.count }, (_, i) => {
      const point = new Vector3().fromBufferAttribute(pos, i);
      return { point, mesh, rest: point.clone().applyMatrix4(mesh.matrixWorld) };
    });
  });
}

// A single pitch command drives both sets of surfaces on the canard jets.
const pitchChannels = AIRFRAME_IDS.flatMap(id => {
  const panels = id === "j10a" || id === "jas39c" ? ["Canard", "Elevon"] :
    [id === "m2000c" ? "Elevon" : "Stabilator"];
  return panels.map(prefix => ({ id, prefix }));
});
describe.each(pitchChannels)("$id $prefix pitch surfaces", ({ id, prefix }) => {
  const foreplane = prefix === "Canard";
  const elevon = prefix === "Elevon";
  const names = [prefix + "_L", prefix + "_R"] as const;
  const pitchSign = foreplane ? -1 : 1;
  const section = foreplane ? "nose" : elevon ? "left" : "aft";

  it("keeps both pivots fixed and moves the rear edges in aircraft coordinates", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(id);
    const update = mountFlightSurfaces(model, frame)!;
    model.updateMatrixWorld(true);
    const { elevatorMaxRad, elevatorDownRad = elevatorMaxRad, aileronMaxRad } = frame.surfaces;
    if (id === "f16c") expect(frame.surfaces.differentialTailRad).toBeCloseTo(radians(5.375), 10);
    const differential = foreplane ? 0 : elevon ? aileronMaxRad :
      frame.surfaces.differentialTailRad ?? .5 * aileronMaxRad;
    const panels = names.map(name => {
      const part = model.getObjectByName(name) as Mesh;
      const pivot = part.getWorldPosition(new Vector3());
      const vertices = verticesOf(part);
      // Independent of the GLB extras, from the two ends of the hinge.
      const side = Math.sign(pivot.x);
      const axis = !elevon ? new Vector3(1, 0, 0) : id === "j10a"
        ? new Vector3(1, -.0376 * side, 0).normalize()
        : id === "jas39c" ? new Vector3(2.55, .001 * side, -.04 * side).normalize()
        : new Vector3(3, -.303 * side, -.41 * side).normalize();
      const split = (id === "j10a" || id === "jas39c") && elevon;
      const [seam, gap] = id === "j10a" ? [2.655, .011] : [2.55, .046];
      if (id === "j10a") {
        expect(Math.abs(pivot.x)).toBeCloseTo(foreplane ? .66384 : 1.05611, 3);
        expect(pivot.y).toBeCloseTo(foreplane ? .30552 : -.54314, 3);
        expect(pivot.z + frame.cg[2]).toBeCloseTo(foreplane ? 2.05941 : -4.80528, 3);
      }
      // Each J-10A and Gripen mesh carries two leaves on the same hinge
      // with a gap between them. Check both trailing edges.
      const leaves = split ? [
        vertices.filter(v => Math.abs(v.rest.x) < seam),
        vertices.filter(v => Math.abs(v.rest.x) >= seam),
      ] : [vertices];
      if (split) {
        const inboard = Math.max(...leaves[0]!.map(v => Math.abs(v.rest.x)));
        const outboard = Math.min(...leaves[1]!.map(v => Math.abs(v.rest.x)));
        expect(outboard - inboard).toBeCloseTo(gap, 3);
        // A visible seam alone would also pass the edge tests.
        const index = part.geometry.index;
        const outer = (i: number) => Math.abs(vertices[index?.getX(i) ?? i]!.rest.x) >= seam;
        for (let i = 0; i < (index?.count ?? vertices.length); i += 3) {
          expect(outer(i) === outer(i + 1) && outer(i) === outer(i + 2)).toBe(true);
        }
      }
      const edges = leaves.map(leaf => leaf.reduce((a, b) => a.rest.z < b.rest.z ? a : b));
      return { part, pivot, side, axis, vertices, edges };
    });
    expect(panels[0]!.side * panels[1]!.side).toBe(-1);
    const exercise = (pitch: number, roll: number, yaw: number) => {
      update({ pitch, roll, yaw });
      model.updateMatrixWorld(true);
      for (const { part, pivot, side, axis, vertices, edges } of panels) {
        const request = pitch * elevatorMaxRad - side * roll * differential;
        const angle = pitchSign * Math.max(-elevatorDownRad, Math.min(elevatorMaxRad, request));
        expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
        let worst = 0;
        for (const { point, rest } of vertices) {
          const expected = rest.clone().sub(pivot).applyAxisAngle(axis, angle).add(pivot);
          worst = Math.max(worst, point.clone().applyMatrix4(part.matrixWorld).distanceTo(expected));
        }
        expect(worst).toBeLessThan(1e-6);
        for (const { point, rest } of edges) {
          const moved = point.clone().applyMatrix4(part.matrixWorld);
          if (!pitch && (id === "f5e" || foreplane)) expect(moved.distanceTo(rest)).toBeLessThan(1e-7);
          else if (angle) expect(Math.sign(moved.y - rest.y)).toBe(Math.sign(angle));
        }
      }
    };
    for (let i = -50; i <= 50; i++) exercise(i / 50, 0, 0);
    for (const roll of [-1, 1]) exercise(0, roll, 0);
    // Combined commands include saturation at either end of travel.
    for (const pitch of [-1, -.64, .07, .4, 1]) for (const roll of [-1, -.37, 0, .35, 1]) {
      exercise(pitch, roll, 1);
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
    const {elevatorMaxRad, elevatorDownRad = elevatorMaxRad, elevatorRateRadS, aileronMaxRad} = frame.surfaces;
    const sign = frame.modelYawDeg === 180 ? -1 : pitchSign;
    const panels = names.map(name => {
      const panel = model.getObjectByName(name)!;
      const side = Math.sign(panel.getWorldPosition(new Vector3()).x);
      return { panel, side };
    });
    // On the runway at idle the Gripen foreplanes go to their braking stop.
    const brakeRad = foreplane ? frame.aero.canardBrake?.angleRad ?? 0 : 0;
    const checkPose = (pitch: number, roll: number, brake = 0) => {
      for (const { panel, side } of panels) {
        const { x, y, z, w } = panel.quaternion;
        const angle = Math.sign(x) * 2 * Math.atan2(Math.hypot(x, y, z), w);
        const demand = pitch * elevatorMaxRad - (elevon ? side * roll * aileronMaxRad : 0);
        const clipped = Math.max(-elevatorDownRad, Math.min(elevatorMaxRad, demand));
        expect(angle * sign).toBeCloseTo(brakeRad ? clipped + (-brakeRad - clipped) * brake : clipped, 3);
        expect(angle * sign).toBeLessThanOrEqual(elevatorMaxRad + 1e-7);
        expect(angle * sign).toBeGreaterThanOrEqual(-Math.max(elevatorDownRad, brakeRad) - 1e-7);
      }
    };
    const poses = [];
    // Let the stick reverse and give even the slower tails a full traverse.
    const travel = (elevatorMaxRad+elevatorDownRad)/elevatorRateRadS;
    const ticks = Math.ceil((travel+.4)*SORTIE_HZ);
    const commands: [number, number][] = [[0, 1], [0, -1], [0, 0]];
    if (id === "j10a") commands.push([.7, .7], [-.7, -.7]);
    for (const [lateral, request] of commands) {
      input.setTouchStick(lateral, request);
      for (let i = 0; i < ticks; i++) {
        stepSortie(state, input.sample(1 / SORTIE_HZ), input.groundControls());
        const jet = snapshotFromMatch(state).aircraft[0]!;
        expect(jet.surfaces).toMatchObject({ pitch: pilot.flcs.pitch, roll: pilot.flcs.roll, yaw: pilot.flcs.yaw });
        update(jet.surfaces);
        checkPose(pilot.flcs.pitch, pilot.flcs.roll, pilot.flcs.canardBrake);
        if (!lateral && i === 0) expect(Math.abs(pilot.flcs.pitch - request)).toBeGreaterThan(.25);
        if (i % 10 === 0) {
          recorder.captureNow(state);
          poses.push({ time: recorder.replay.frames.at(-1)!.t, pitch: pilot.flcs.pitch, roll: pilot.flcs.roll,
            brake: pilot.flcs.canardBrake ?? 0 });
        }
      }
    }
    if (id === "j10a") {
      expect(Math.max(...poses.map(p => p.roll))).toBeGreaterThan(.2);
      expect(Math.min(...poses.map(p => p.roll))).toBeLessThan(-.2);
    }
    const angles = poses.map(p => p.pitch * elevatorMaxRad);
    expect(Math.max(...angles)).toBeGreaterThan(.9 * elevatorMaxRad);
    expect(Math.min(...angles)).toBeLessThan(-.9 * elevatorDownRad);
    const replay = parseReplay(recorder.toJSON());
    for (let i = poses.length - 1; i > 0; i--) {
      const a = poses[i]!, b = poses[i - 1]!;
      update(sampleAt(replay, a.time)!.aircraft[0]!.surfaces);
      checkPose(a.pitch, a.roll, a.brake);
      update(sampleAt(replay, (a.time + b.time) / 2)!.aircraft[0]!.surfaces);
      // Replay interpolates the actuators before mixing and clipping each side.
      checkPose((a.pitch + b.pitch) / 2, (a.roll + b.roll) / 2, (a.brake + b.brake) / 2);
    }
    for (const frame of replay.frames) delete frame.aircraft[0]!.u;
    const old = sampleAt(replay, .4)!.aircraft[0]!;
    expect(old.surfaces).toBeUndefined();
    update(old.surfaces);
    for (const { panel } of panels) expect(panel.quaternion.w).toBe(1);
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
      const parts = meshesOf(skin.getObjectByName(name)!);
      const scorched = owner.children.filter(child => child.name === name) as Mesh[];
      expect(scorched.length).toBe(parts.length);
      for (const [k, part] of parts.entries()) {
        const geo = part.geometry;
        const orig = geo.getAttribute("position");
        const posed = scorched[k]!.geometry.getAttribute("position");
        expect(posed.count).toBe(geo.index?.count ?? orig.count);
        const a = new Vector3(), b = new Vector3();
        let worst = 0;
        for (let i = 0; i < posed.count; i++) {
          a.fromBufferAttribute(orig, geo.index?.getX(i) ?? i).applyMatrix4(part.matrixWorld);
          b.fromBufferAttribute(posed, i).applyMatrix4(scorched[k]!.matrixWorld);
          worst = Math.max(worst, a.distanceTo(b));
        }
        expect(worst).toBeLessThan(2e-6);
      }
    };
    let time = 0;
    for (const pitch of [-1, 1, .31, 0, -.46]) {
      jet.surfaces = { pitch, roll: .46 - .52 * pitch, yaw: -.93 * pitch, flapFraction: (pitch + 1) / 2, leadingEdgeRad: (1 - pitch) / 4 };
      update(jet.surfaces);
      damage.update(jet, time += .04, false);
      model.updateMatrixWorld(true);
      match(names[0], elevon ? sections.parts.get("right")! : fragment);
      match(names[1]);
      for (const name of ["Rudder_L", "Rudder_R"]) {
        const rudder = skin.getObjectByName(name);
        if (!rudder) continue;
        match(name, sections.parts.get(rudder.getWorldPosition(new Vector3()).x < 0 ? "finRight" : "fin")!);
      }
      for (const panel of ["Flap", "Flaperon", "Aileron", "LeadingEdge"]) {
        if (!skin.getObjectByName(panel + "_L")) continue;
        const reversed = frame.modelYawDeg === 180;
        match(panel + "_L", sections.parts.get(reversed ? "left" : "right")!);
        match(panel + "_R", sections.parts.get(reversed ? "right" : "left")!);
      }
      if (skin.getObjectByName("LeadingEdgeRoot_L")) {
        match("LeadingEdgeRoot_L", sections.parts.get("body")!);
        match("LeadingEdgeRoot_R", sections.parts.get("body")!);
      }
    }
    const frozen = (elevon ? [names[1]] : names).map(name => fragment.getObjectByName(name)!);
    const shedFin = id === "j10a" && elevon;
    if (shedFin) frozen.push(sections.parts.get("fin")!.getObjectByName("Rudder_L")!);
    const last = frozen.map(mesh => mesh.matrix.clone());
    damage.update({
      ...jet, alive: false, integrity: 0, loss: "breakup",
      condition: elevon ? [0, 1, shedFin ? 0 : 1, 1, 1, 1, 0, 0]
        : foreplane ? [1, 1, 1, 1, 0, 1, 0, 0] : [1, 1, 1, 0, 1, 1, 0, 0],
    }, time, true);
    expect(damage.separated.has(section)).toBe(true);
    sections.pose({ pitch: 1, roll: 1, yaw: 0 });
    if (shedFin) expect(damage.separated.has("fin")).toBe(true);
    for (const [i, mesh] of frozen.entries()) expect(mesh.matrix.equals(last[i]!)).toBe(true);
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
  expect(sampleAt(replay,0)!.aircraft[0]!.surfaces!.aileronDroopRad).toBeCloseTo(radians(30),3);
  expect(sampleAt(replay,time)!.aircraft[0]!.surfaces!.aileronDroopRad).toBe(0);
  for (const frame of replay.frames) {
    delete frame.aircraft[0]!.flap;
    delete frame.aircraft[0]!.wing;
    delete frame.aircraft[0]!.program;
  }
  expect(sampleAt(replay,time/2)!.aircraft[0]!.surfaces!.aileronDroopRad).toBeUndefined();
  expect(flap(time / 2)).toBe(0);
});

// From the inboard and outboard ends of each hinge in the Blender file.
const LEADING_EDGE_HINGES = {
  fa18c: [3.6, -.203, -1.444],
  f16c: [2.8422, -.03395, -2.02],
  mig29a: [2.71, -.083079, -2.436849],
  su27s: [3.19, -.238209, -2.754157],
  m2000c: [1.38, -.129191, -1.977954],
  jas39c: [1.798, .0136195, -1.798],
  f5e: [1.455, .001595, -.675588],
} as const;

// The inboard segments inside the wing break have their own hinges, on each
// side from the ends in the Blender file, given for the starboard sense.
const LEADING_EDGE_ROOT_HINGES: Partial<Record<keyof typeof LEADING_EDGE_HINGES, Record<"L" | "R", readonly number[]>>> = {
  su27s: { L: [1.4024382, -.0553478, -1.2108258], R: [1.4024382, -.055348, -1.2108258] },
  jas39c: { L: [.507, .0142475, -.5070001], R: [.507, .0135016, -.5070001] },
  f5e: { L: [.4, .0044778, -.168391], R: [.4, .0059439, -.1453234] },
};

async function leadingEdgeRig(id: keyof typeof LEADING_EDGE_HINGES) {
  const frame = airframe(id);
  const model = await aircraftModel(id);
  const update = mountFlightSurfaces(model, frame)!;
  model.updateMatrixWorld(true);
  const roots = LEADING_EDGE_ROOT_HINGES[id];
  const names = ["LeadingEdge_L", "LeadingEdge_R", ...roots ? ["LeadingEdgeRoot_L", "LeadingEdgeRoot_R"] : []];
  expect(model.getObjectByName("LeadingEdgeRoot_L") !== undefined).toBe(roots !== undefined);
  const panels = names.map(name => {
    const part = model.getObjectByName(name) as Mesh;
    const pivot = part.getWorldPosition(new Vector3());
    const side = Math.sign(pivot.x);
    const [x, y, z] = name.startsWith("LeadingEdgeRoot") ? roots![name.endsWith("L") ? "L" : "R"] : LEADING_EDGE_HINGES[id];
    const axis = new Vector3(x, y! * side, z! * side).normalize();
    const vertices = verticesOf(part);
    const nose = vertices.reduce((a, b) => a.rest.z > b.rest.z ? a : b);
    return { part, pivot, side, axis, vertices, nose };
  });
  expect(panels[0]!.side * panels[1]!.side).toBe(-1);
  if (roots) expect(panels[2]!.side * panels[3]!.side).toBe(-1);
  const expectPose = (angle: number) => {
    model.updateMatrixWorld(true);
    for (const { part, pivot, axis, vertices, nose } of panels) {
      expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
      let worst = 0;
      for (const { point, rest } of vertices) {
        const expected = rest.clone().sub(pivot).applyAxisAngle(axis, angle).add(pivot);
        worst = Math.max(worst, point.clone().applyMatrix4(part.matrixWorld).distanceTo(expected));
      }
      expect(worst).toBeLessThan(1e-6);
      const moved = nose.point.clone().applyMatrix4(part.matrixWorld);
      if (angle > 1e-3) expect(moved.y).toBeLessThan(nose.rest.y);
      if (angle < -1e-3) expect(moved.y).toBeGreaterThan(nose.rest.y);
    }
  };
  const done = () => {
    update();
    for (const { part } of panels) expect(part.quaternion.w).toBe(1);
  };
  return { update, expectPose, done };
}

function recordLeadingEdge(
  id: AirframeId, update: (surfaces?: SurfacePosition) => void, expectPose: (angle: number) => void,
  start?: StartPosition,
) {
  const state = createFreeFlight(id, [], undefined, start);
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": id } }, {});
  const poses: { time: number, angle: number }[] = [];
  const capture = () => {
    const angle = state.aircraft[0]!.flcs.leadingEdgeRad!;
    const jet = snapshotFromMatch(state).aircraft[0]!;
    expect(jet.surfaces!.leadingEdgeRad).toBe(angle);
    update(jet.surfaces);
    expectPose(angle);
    recorder.captureNow(state);
    poses.push({ time: recorder.replay.frames.at(-1)!.t, angle });
  };
  const seekBack = () => {
    const replay = parseReplay(recorder.toJSON());
    for (const { time, angle } of [...poses].reverse()) {
      const surfaces = sampleAt(replay, time)!.aircraft[0]!.surfaces!;
      expect(surfaces.leadingEdgeRad).toBeCloseTo(angle, 4);
      update(surfaces);
      expectPose(surfaces.leadingEdgeRad!);
    }
  };
  return { state, capture, poses, seekBack };
}

it("droops the Hornet leading edge by the actuator angle, live and across replay seeks", async () => {
  const { update, expectPose, done } = await leadingEdgeRig("fa18c");
  for (const degrees of [0, 3, 12, 34]) {
    update({ pitch: 1, roll: -1, yaw: 1, flapFraction: .5, leadingEdgeRad: radians(degrees) });
    expectPose(radians(degrees));
  }
  const { state, capture, poses, seekBack } = recordLeadingEdge("fa18c", update, expectPose);
  const pilot = new PilotInput();
  pilot.reset(0);
  capture();
  pilot.setKey("KeyR", true);
  for (let i = 1; i <= SORTIE_HZ; i++) {
    stepSortie(state, pilot.sample(1 / SORTIE_HZ), {gear:false, brake:true});
    if (i % 6 === 0) capture();
  }
  expect(poses[0]!.angle).toBeCloseTo(radians(12), 6);
  expect(poses.at(-1)!.angle).toBeCloseTo(0, 4);
  expect(poses.some(p => p.angle > .01 && p.angle < radians(11))).toBe(true);
  seekBack();
  done();
});

it("moves the Viper leading edge from the 2° ground hold to the flight schedule, live and across replay seeks", async () => {
  const { update, expectPose, done } = await leadingEdgeRig("f16c");
  for (const degrees of [-2, 0, 8, 25]) {
    update({ pitch: -1, roll: 1, yaw: -1, flapFraction: 1, leadingEdgeRad: radians(degrees) });
    expectPose(radians(degrees));
  }
  const { state, capture, poses, seekBack } = recordLeadingEdge("f16c", update, expectPose);
  const jet = state.aircraft[0]!;
  capture();
  let airborne = 0;
  for (let i = 1; i <= 60 * SORTIE_HZ && airborne < 2 * SORTIE_HZ; i++) {
    const rotate = jet.velocity.length() > 140 * 1852 / 3600 ? .5 : 0;
    stepSortie(state, { pitch: rotate, roll: 0, yaw: 0, fire: false, throttle: 1 }, {gear:false, brake:false});
    if (state.sortie.log.airborne) airborne++;
    if (i % (SORTIE_HZ / 4) === 0) capture();
  }
  capture();
  expect(poses[0]!.angle).toBeCloseTo(radians(-2), 9);
  expect(poses.at(-1)!.angle).toBeGreaterThan(0);
  expect(poses.some(p => p.angle > radians(-1.9) && p.angle < poses.at(-1)!.angle - 1e-3)).toBe(true);
  seekBack();
  done();
});

// Pull up from cruise, then unload. The actuators set the pose, not the stick.
function pullAndUnload(capture: () => void, state: ReturnType<typeof createFreeFlight>, settle: number) {
  const fly = (pitch: number, seconds: number, record: boolean) => {
    for (let i = 1; i <= seconds * SORTIE_HZ; i++) {
      stepSortie(state, { pitch, roll: 0, yaw: 0, fire: false, throttle: .9 }, {gear:false, brake:false});
      if (record && i % 5 === 0) capture();
    }
  };
  fly(-.5, settle, false);
  capture();
  fly(1, 4, true);
  fly(-.5, 4, true);
}

it.each([
  ["mig29a", FULCRUM_LEF.downRad, 0],
  ["su27s", FLANKER_LE.downRad, 0],
  ["m2000c", airframe("m2000c").aero.leadingEdge!.travelRad, 0],
  ["jas39c", LEADING_EDGE_FLAP.travelRad, 4],
  ["f5e", TIGER_LE_MAX_RAD, 0],
] as const)("droops the %s leading edge through its simulated travel, live and across replay seeks", async (id, travel, settle) => {
  const { update, expectPose, done } = await leadingEdgeRig(id);
  for (const fraction of [0, .2, .5, 1]) {
    update({ pitch: .3, roll: -.6, yaw: .4, flapFraction: fraction, leadingEdgeRad: travel * fraction });
    expectPose(travel * fraction);
  }
  const { state, capture, poses, seekBack } = recordLeadingEdge(id, update, expectPose, "airborne");
  pullAndUnload(capture, state, settle);
  const angles = poses.map(p => p.angle);
  expect(Math.max(...angles)).toBeCloseTo(travel, 6);
  for (const end of [angles[0]!, angles.at(-1)!]) expect(end).toBeLessThan(.1 * travel);
  expect(angles.some(a => a > .1 * travel && a < .9 * travel)).toBe(true);
  seekBack();
  done();
});

// Measured from the two ends of each hinge in the Blender file,
// independently of the glTF extras or the panel's local orientation.
// The X term is for the port fin and mirrors on a twin tail.
const RUDDER_HINGES = {
  f16c: [0, 1.35, -.59],
  f15c: [.011, 1.43, -.03],
  mig29a: [.092, 1.02, -.08],
  su27s: [.038, 2.15, .02],
  fa18c: [.626, 1.755, -.387],
  m2000c: [0, 1.1, -.2],
  f5e: [0, 1.15, .3],
  jas39c: [0, 1.03, .08],
  j10a: [0, 131, -96],
} as const;

describe.each(AIRFRAME_IDS)("%s rudders", id => {
  it("turns each trailing edge to the pedal side around its own swept hinge", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(frame.id);
    const update = mountFlightSurfaces(model, frame)!;
    model.updateMatrixWorld(true);
    const names = frame.placeholder.fins === 1 ? ["Rudder_L"] : ["Rudder_L", "Rudder_R"];
    expect(model.getObjectByName("Rudder_R") !== undefined).toBe(names.length === 2);
    const rudders = names.map(name => {
      const part = model.getObjectByName(name)!;
      const pivot = part.getWorldPosition(new Vector3());
      const side = Math.sign(pivot.x) || 1;
      const [x, y, z] = RUDDER_HINGES[id];
      const axis = new Vector3(x * side, y, z).normalize();
      if (names.length === 1) expect(pivot.x).toBe(0);
      const vertices = verticesOf(part);
      if (id === "j10a") {
        expect(pivot.y).toBeCloseTo(1.252, 3);
        expect(pivot.z + frame.cg[2]).toBeCloseTo(-6.812, 3);
      }
      if (id === "fa18c") {
        expect(Math.abs(pivot.x)).toBeCloseTo(1.254, 6);
        expect(pivot.y).toBeCloseTo(1.3645, 6);
      }
      const aft = vertices.reduce((a, b) => a.rest.z < b.rest.z ? a : b);
      return { part, pivot, side, axis, vertices, aft };
    });
    if (rudders.length === 2) expect(rudders[0]!.side * rudders[1]!.side).toBe(-1);
    for (let i = -60; i <= 60; i++) {
      const yaw = i / 60;
      update({ pitch: i % 2 ? -1 : 1, roll: -yaw, yaw });
      model.updateMatrixWorld(true);
      for (const { part, pivot, axis, vertices, aft } of rudders) {
        expect(part.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(1e-7);
        let worst = 0;
        for (const { point, mesh, rest } of vertices) {
          const expected = rest.clone().sub(pivot).applyAxisAngle(axis, yaw * frame.surfaces.rudderMaxRad).add(pivot);
          worst = Math.max(worst, point.clone().applyMatrix4(mesh.matrixWorld).distanceTo(expected));
        }
        expect(worst).toBeLessThan(1e-6);
        if (yaw) {
          const moved = aft.point.clone().applyMatrix4(aft.mesh.matrixWorld);
          // Aircraft coordinates have +X to port.
          expect(Math.sign(moved.x - aft.rest.x)).toBe(-Math.sign(yaw));
        }
      }
    }
    update();
    for (const { part } of rudders) expect(part.quaternion.w).toBe(1);
  });

  it("uses the recorded surface angle through pedal reversals, including a backwards seek", async () => {
    const state = createFreeFlight(id);
    const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": id } }, {});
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
