import { Box3, Group, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRBRAKE_TICKS, SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { airData } from "../src/sim/air-data";
import { airframe } from "../src/sim/airframes";
import { DogfightSimulation } from "../src/sim/simulation";
import { neutralMerge } from "../src/sim/scenario";
import { parseReplay, ReplayRecorder } from "../src/sim/replay";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { PilotInput } from "../src/ui/input/pilot-input";
import { snapshotFromMatch } from "../src/viewer";
import { mountSpeedbrake } from "../src/viewer/speedbrake";
import { aircraftModel } from "./aircraftModel";

describe("aircraft speedbrakes", () => {
  it("sends a held keyboard brake through the duel, both viewer poses and a replay", () => {
    const scenario = {...neutralMerge,startAltitudeM:2400,startSpeedMps:185,
      airframes:{"blue-1":"su27s","red-1":"su27s"} as const};
    const sim = new DogfightSimulation(scenario);
    const pilot = new PilotInput();
    const [own, other] = sim.state.aircraft;
    pilot.reset(own!.controls.throttle);
    const recorder = new ReplayRecorder(scenario,{});
    recorder.captureNow(sim.state);
    const fly = (held:boolean) => {
      pilot.setKey("KeyB",held);
      for (let i = 0; i < 5*SORTIE_HZ; i++) {
        sim.setHumanControls("blue-1",pilot.sample(scenario.fixedDt));
        sim.step();
        if (i === 59) recorder.captureNow(sim.state);
      }
      recorder.captureNow(sim.state);
    };
    fly(true);
    expect(own!.airbrakeTicks).toBe(AIRBRAKE_TICKS);
    expect(other!.airbrakeTicks).toBe(0);
    expect(own!.velocity.length()).toBeLessThan(other!.velocity.length() - 5);
    expect(snapshotFromMatch(sim.state).aircraft.map(j => j.airbrakeTicks)).toEqual([AIRBRAKE_TICKS,0]);
    fly(false);
    expect(own!.airbrakeTicks).toBe(0);
    const replay = parseReplay(recorder.toJSON());
    expect(sampleAt(replay,5)!.aircraft.map(j => j.airbrakeTicks)).toEqual([AIRBRAKE_TICKS,0]);
    expect(sampleAt(replay,10)!.aircraft[0]!.airbrakeTicks).toBe(0);
    expect(sampleAt(replay,.25)!.aircraft[0]!.airbrakeTicks).toBeCloseTo(30,6);
  });

  it("applies the brake drag once along the airflow in a sortie", () => {
    const run = (brake: boolean) => {
      const state = createFreeFlight("su27s",[],undefined,"airborne");
      const jet = state.aircraft[0]!;
      const v = jet.velocity.clone();
      const {qbar} = airData(jet.position.y,v.length());
      jet.airbrakeTicks = brake ? AIRBRAKE_TICKS : 0;
      stepSortie(state,{...jet.controls,airbrake:brake},{brake,gear:false});
      return {force:jet.acceleration.clone().multiplyScalar(jet.massKg),qbar,v};
    };
    const open = run(true), closed = run(false);
    const drag = closed.force.sub(open.force);
    const expected = open.v.normalize().multiplyScalar(open.qbar*airframe("su27s").geometry.wingAreaM2*.046);
    expect(drag.distanceTo(expected)).toBeLessThan(1e-7);
  });

  // Rear edge is measured relative to the aircraft CG. Ram pins are local to the assembly.
  it.each([
    { jetId: "f15c", name: "Speedbrake", lift: 2, rear: -.238, deg: 45, travel: 1.55, rest: new Vector3(0, .139, -.137) },
    { jetId: "su27s", name: "Speedbrake", lift: 2, rear: .702, deg: 53, travel: 2.60, rest: new Vector3(0, 1.393, .994) },
    { jetId: "mig29a", name: "Speedbrake", lift: 1.3, rear: -5.222, deg: 54, travel: 1.276, rest: new Vector3(0, -.062, -5.971) },
    { jetId: "mig29a", name: "SpeedbrakeLower", lift: 1.4, rear: -5.199, deg: -55, travel: 1.122, rest: new Vector3(0, -.373, -5.928) },
  ] as const)("$jetId $name follows the live brake on every tick, including reversal", async ({ jetId, name, lift, rear, deg, travel, rest }) => {
    const template = await aircraftModel(jetId);
    const jet = template.clone(true);
    const panel = jet.getObjectByName(name)!;
    const rod = jet.getObjectByName(name + "Ram")!;
    const sleeve = jet.getObjectByName(name + "Sleeve")!;
    jet.updateMatrixWorld(true);
    const initial = new Box3().setFromObject(panel,true);
    expect(initial.min.z).toBeCloseTo(rear, 2);
    const closed = rod.position.clone().sub(sleeve.position).normalize();
    const pin = rod.position.clone().sub(panel.position);
    const update = mountSpeedbrake(jet)!;
    jet.updateMatrixWorld(true);
    expect(update).toBeTypeOf("function");
    expect(new Box3().setFromObject(panel,true).min.distanceTo(initial.min)).toBeLessThan(1e-6);
    // The static damage mesh must never capture a frozen copy of the moving panel.
    const skin = jet.children[0]!;
    expect(skin.getObjectByName("SpeedbrakeAssembly")).toBeUndefined();
    const state = createFreeFlight(jetId);
    const pilot = new PilotInput();
    pilot.scheme = "touch";
    pilot.reset(0);
    let ticks = 0;
    for (const [pressed, count] of [[true,53],[false,19],[true,110],[false,110]] as const) {
      pilot.setTouchAction("brake",pressed);
      for (let t=0;t<count;t++) {
        ticks = Math.max(0,Math.min(AIRBRAKE_TICKS,ticks + (pressed ? 1 : -1)));
        stepSortie(state,pilot.sample(1/SORTIE_HZ),pilot.groundControls());
        const shot = snapshotFromMatch(state);
        expect(shot.aircraft[0]?.airbrakeTicks).toBe(ticks);
        update(shot.aircraft[0]!.airbrakeTicks!);
        expect(panel.rotation.x).toBeCloseTo(ticks/AIRBRAKE_TICKS*deg*Math.PI/180,10);
        const moving = pin.clone().applyQuaternion(panel.quaternion).add(panel.position);
        expect(rod.position.distanceTo(moving)).toBeLessThan(1e-7);
        const axis = moving.sub(sleeve.position);
        expect(axis.length()).toBeLessThan(travel);
        axis.normalize();
        for (const part of [rod,sleeve]) {
          expect(closed.clone().applyQuaternion(part.quaternion).distanceTo(axis)).toBeLessThan(1e-7);
        }
        if (ticks===AIRBRAKE_TICKS) {
          const extended = new Box3().setFromObject(panel,true);
          const excursion = deg > 0 ? extended.max.y - initial.max.y : initial.min.y - extended.min.y;
          expect(excursion).toBeGreaterThan(lift);
        }
      }
    }
    expect(state.finished).toBe(false);
    expect(new Box3().setFromObject(panel,true).max.distanceTo(initial.max)).toBeLessThan(1e-6);
    expect(rod.position.distanceTo(rest)).toBeLessThan(1e-6);
    expect(template.getObjectByName(name)!.rotation.x).toBe(0);
  });
  it("leaves a model without a brake assembly alone", () => {
    const mesh = new Group();
    expect(mountSpeedbrake(mesh)).toBeUndefined();
    expect(mesh.children).toHaveLength(0);
  });
});
