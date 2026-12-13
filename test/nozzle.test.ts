import { Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { FLIGHT_DT } from "../src/sim/config";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { DEFAULT_MISSION } from "../src/sim/loadout";
import { neutralMerge } from "../src/sim/scenario";
import { parseReplay, ReplayRecorder } from "../src/sim/replay";
import { SORTIE_HZ } from "../src/sim/runway";
import { DogfightSimulation } from "../src/sim/simulation";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { SharedFlight } from "../src/net/shared/session";
import type { FlightState } from "../src/net/shared/protocol";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { snapshotFromMatch } from "../src/viewer";
import { exitRadius, mountNozzles, NOZZLE_CLOSED, NOZZLE_IDLE, nozzleOpening } from "../src/viewer/nozzle";
import { aircraftModel } from "./aircraftModel";

describe("the nozzle schedule", () => {
  it("is open at idle, at minimum area at military power and open again in full afterburner", () => {
    expect(nozzleOpening(0)).toBe(NOZZLE_IDLE);
    expect(nozzleOpening(1)).toBe(0);
    expect(nozzleOpening(2)).toBe(1);
    for (let p = 0; p < 2; p += .05) {
      const step = nozzleOpening(p + .05) - nozzleOpening(p);
      if (p < .999) expect(step).toBeLessThan(0);
      else expect(step).toBeGreaterThan(0);
    }
    expect(exitRadius(1)).toBe(NOZZLE_CLOSED);
    expect(exitRadius(2)).toBe(1);
  });
});

describe.each(AIRFRAME_IDS)("the %s nozzles", id => {
  it("close every exit to minimum area about the hinge ring and leave the rest of the jet alone", async () => {
    const frame = airframe(id);
    const model = await aircraftModel(id);
    model.updateMatrixWorld(true);
    const pose = mountNozzles(model)!;
    expect(pose).toBeDefined();
    const shapes: Mesh[] = [];
    model.traverse(node => { if (node instanceof Mesh && node.morphTargetDictionary?.["Nozzle"] !== undefined) shapes.push(node); });
    // The plume points, from the body axes of the GLB into the CG frame (+x left).
    const exits = frame.nozzles.map(([right, up, nose]) => new Vector3(frame.cg[0] - right, up - frame.cg[1], nose - frame.cg[2]));
    const opening = (closed: number) => exits.map(exit => {
      let least = Infinity;
      for (const mesh of shapes) {
        const base = mesh.geometry.getAttribute("position");
        const delta = mesh.geometry.morphAttributes["position"]![mesh.morphTargetDictionary!["Nozzle"]!]!;
        const point = new Vector3(), shift = new Vector3();
        for (let i = 0; i < base.count; i++) {
          point.fromBufferAttribute(base, i).add(shift.fromBufferAttribute(delta, i).multiplyScalar(closed))
            .applyMatrix4(mesh.matrixWorld);
          const radial = Math.hypot(point.x - exit.x, point.y - exit.y);
          if (Math.abs(point.z - exit.z) < .06 && radial < frame.nozzleRadiusM + .1) least = Math.min(least, radial);
        }
      }
      return least;
    });
    const open = opening(0), closed = opening(1);
    for (const [i, exit] of open.entries()) {
      expect(exit).toBeCloseTo(frame.nozzleRadiusM, 1);
      expect(closed[i]! / exit).toBeCloseTo(NOZZLE_CLOSED, 2);
    }
    for (const mesh of shapes) {
      const base = mesh.geometry.getAttribute("position");
      const delta = mesh.geometry.morphAttributes["position"]![mesh.morphTargetDictionary!["Nozzle"]!]!;
      const point = new Vector3(), shift = new Vector3();
      for (let i = 0; i < base.count; i++) {
        if (shift.fromBufferAttribute(delta, i).lengthSq() === 0) continue;
        point.fromBufferAttribute(base, i).applyMatrix4(mesh.matrixWorld);
        // Each moving vertex is on a petal: behind the hinge ring, near one engine axis,
        // and it moves toward that axis.
        const exit = exits.reduce((a, b) => Math.hypot(point.x - a.x, point.y - a.y) < Math.hypot(point.x - b.x, point.y - b.y) ? a : b);
        const radial = new Vector3(point.x - exit.x, point.y - exit.y, 0);
        expect(radial.length()).toBeLessThan(frame.nozzleRadiusM + .2);
        expect(point.z - exit.z).toBeGreaterThan(-.85);
        const travel = shift.length();
        shift.transformDirection(mesh.matrixWorld);
        expect(shift.dot(radial)).toBeLessThan(0);
        expect(travel).toBeLessThan((1 - NOZZLE_CLOSED) * frame.nozzleRadiusM * 1.5);
      }
    }
    for (const [power, closed] of [[0, 1 - NOZZLE_IDLE], [.5, 1 - NOZZLE_IDLE / 2], [1, 1], [1.5, .5], [2, 0]]) {
      pose(power!);
      for (const mesh of shapes) expect(mesh.morphTargetInfluences![mesh.morphTargetDictionary!["Nozzle"]!]).toBeCloseTo(closed!, 12);
    }
    const copy = model.clone(true);
    mountNozzles(copy)!(1);
    pose(2);
    copy.traverse(node => {
      if (node instanceof Mesh && node.morphTargetDictionary?.["Nozzle"] !== undefined) {
        expect(node.morphTargetInfluences![node.morphTargetDictionary["Nozzle"]]).toBe(1);
      }
    });
  });
});

describe("the nozzle position in each view", () => {
  it("follows the spooled engine live and through a replay, seeking both ways", () => {
    const scenario = { ...neutralMerge, startAltitudeM: 3000, startSpeedMps: 200, airframes: { "blue-1": "mig29a", "red-1": "f5e" } as const };
    const sim = new DogfightSimulation(scenario);
    const recorder = new ReplayRecorder(scenario, {});
    const [own] = sim.state.aircraft;
    const samples: { time: number; power: number }[] = [];
    recorder.captureNow(sim.state);
    const fly = (throttle: number, seconds: number) => {
      for (let i = 1; i <= seconds * SORTIE_HZ; i++) {
        sim.setHumanControls("blue-1", { pitch: 0, roll: 0, yaw: 0, throttle, fire: false });
        sim.step();
        const view = snapshotFromMatch(sim.state).aircraft[0]!;
        expect(view.enginePower).toBe(own!.engine.power);
        recorder.capture(sim.state);
        if (i % (SORTIE_HZ / 4) === 0) {
          recorder.captureNow(sim.state);
          samples.push({ time: recorder.replay.frames.at(-1)!.t, power: own!.engine.power });
        }
      }
    };
    fly(0, 4);
    fly(.85, 4);
    fly(1, 4);
    fly(0, 4);
    const powers = samples.map(s => s.power);
    expect(Math.min(...powers)).toBeLessThan(.05);
    expect(Math.max(...powers)).toBeGreaterThan(1.95);
    // The spool shows between commands, so the nozzle lags the throttle.
    expect(powers.some(p => p > .2 && p < .8)).toBe(true);
    const replay = parseReplay(recorder.toJSON());
    for (const { time, power } of [...samples].reverse()) {
      expect(sampleAt(replay, time)!.aircraft[0]!.enginePower).toBeCloseTo(power, 1);
    }
    for (const { time, power } of samples.slice(0, 20)) {
      expect(Math.abs(nozzleOpening(sampleAt(replay, time)!.aircraft[0]!.enginePower!) - nozzleOpening(power))).toBeLessThan(.05);
    }
  });

  it("shows another player's engine power from the state they already send", () => {
    const shared = new SharedFlight(() => {}, () => .5);
    shared.receive({
      type: "welcome", you: "p1", time: 50_000, code: "K7QMX", public: false, host: "p1", combat: false,
      players: [
        { id: "p1", name: "Alpha", airframe: "f16c", base: "main", flying: true, connected: true },
        { id: "p2", name: "Bravo", airframe: "su27s", base: "main", flying: true, connected: true },
      ],
    }, 0);
    const state = createFreeFlight("f16c", [], DEFAULT_MISSION, "airborne");
    shared.spawn(state, 0);
    let local = 0;
    let view;
    for (let i = 0; i < 90; i++) {
      const jet = state.aircraft[0]!;
      const there = jet.position.clone().add(new Vector3(0, 0, 600).applyQuaternion(jet.orientation));
      const remote: FlightState = {
        t: state.time * 1000, life: 1, p: there.toArray() as [number, number, number], q: [0, 0, 0, 1],
        v: jet.velocity.toArray() as [number, number, number], w: [0, 0, 0], s: [0, 0, 0, 0],
        th: .5, pw: .37, ab: false, g: 0, wc: [0, 0, 0], wa: [0, 0, 0], sr: 0, br: 0,
        gun: false, ammo: 500, i: 1, fuel: 3000, alive: true, m: [],
      };
      shared.receive({ type: "state", from: "p2", state: remote }, local);
      shared.beforeTick(state);
      stepSortie(state, { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: false }, { gear: false, brake: false });
      shared.afterTick(state);
      local += FLIGHT_DT * 1000;
      shared.frame(local, state, 0, false);
      const snapshot = { time: state.time, aircraft: [], tracers: [] };
      shared.decorate(snapshot, local);
      view = snapshot.aircraft[0] ?? view;
    }
    expect(view).toBeDefined();
    expect(view!.enginePower).toBe(.37);
  });
});
