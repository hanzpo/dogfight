import { Box3, Group, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRBRAKE_TICKS, SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { airData } from "../src/sim/air-data";
import { airframe, AIRFRAME_IDS } from "../src/sim/airframes";
import { AIRBRAKES, advanceAirbrake, airbrakeArea } from "../src/sim/airbrake";
import { speedOfSound } from "../src/sim/atmosphere";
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

  it.each([
    ["f16c", ["Speedbrake", "SpeedbrakeLower"]],
    ["fa18c", ["Speedbrake"]],
    ["m2000c", ["Speedbrake", "SpeedbrakeLower"]],
    ["f5e", ["SpeedbrakeLower"]],
    ["jas39c", ["SpeedbrakeL", "SpeedbrakeR"]],
  ] as const)("poses the %s panels from replay samples while seeking both ways", async (id, names) => {
    const scenario = {...neutralMerge,startAltitudeM:2400,startSpeedMps:185,
      airframes:{"blue-1":id,"red-1":id} as const};
    const sim = new DogfightSimulation(scenario);
    const pilot = new PilotInput();
    pilot.reset(sim.state.aircraft[0]!.controls.throttle);
    const recorder = new ReplayRecorder(scenario,{});
    recorder.captureNow(sim.state);
    for (const held of [true,false]) {
      pilot.setKey("KeyB",held);
      for (let i = 0; i < 6*SORTIE_HZ; i++) {
        sim.setHumanControls("blue-1",pilot.sample(scenario.fixedDt));
        sim.step();
        if (i % (SORTIE_HZ/4) === 0) recorder.captureNow(sim.state);
      }
    }
    recorder.captureNow(sim.state);
    const replay = parseReplay(recorder.toJSON());
    const jet = (await aircraftModel(id)).clone(true);
    const panels = names.map(name => jet.getObjectByName(name)!);
    const update = mountSpeedbrake(jet,id)!;
    const { degrees, lowerDegrees = degrees } = AIRBRAKES[id];
    const pose = new Quaternion();
    let opened = 0;
    for (const time of [.5,1,1.5,3,5.5,11,7,6.5,2,.75,0]) {
      const ticks = sampleAt(replay,time)!.aircraft[0]!.airbrakeTicks ?? 0;
      opened = Math.max(opened,ticks);
      update(ticks);
      panels.forEach((panel,i) => {
        const travel = names[i] === "SpeedbrakeLower" ? -lowerDegrees : degrees;
        pose.setFromAxisAngle(new Vector3(...(panel.userData.hingeAxis ?? [1,0,0])).normalize(),
          ticks/AIRBRAKE_TICKS*travel*Math.PI/180);
        panel.quaternion.toArray().forEach((q,j) => expect(q).toBeCloseTo(pose.toArray()[j]!,12));
      });
    }
    expect(opened).toBe(AIRBRAKE_TICKS);
    expect(panels.every(panel => panel.quaternion.equals(new Quaternion()))).toBe(true);
  });

  it("applies the brake drag once along the airflow in a sortie", () => {
    const run = (brake: boolean) => {
      const state = createFreeFlight("su27s",[],undefined,"airborne");
      const jet = state.aircraft[0]!;
      const v = jet.velocity.setLength(.5 * speedOfSound(jet.position.y)).clone();
      const {qbar} = airData(jet.position.y,v.length());
      jet.airbrakeTicks = brake ? AIRBRAKE_TICKS : 0;
      stepSortie(state,{...jet.controls,airbrake:brake},{brake,gear:false});
      return {force:jet.acceleration.clone().multiplyScalar(jet.massKg),qbar,v};
    };
    const open = run(true), closed = run(false);
    const drag = closed.force.sub(open.force);
    // At M .5 the NACA plate curve interpolates between 45 and 60 degrees.
    const area = 2.6 * Math.sin(54*Math.PI/180) * (1 + .18 * (54-45)/15);
    const expected = open.v.normalize().multiplyScalar(open.qbar * area);
    expect(drag.distanceTo(expected)).toBeLessThan(1e-7);
  });

  it("schedules the F-16 stop with the main gear and nose strut and retains asymmetric rates", () => {
    let t = 0;
    const stroke = (dt:number, held:boolean, gear:number, nose:boolean) => {
      t = advanceAirbrake("f16c",t,held,dt,.35,1000,gear,nose);
      return t / AIRBRAKE_TICKS * 60;
    };
    expect(stroke(1,true,0,false)).toBeCloseTo(30);
    expect(stroke(1,true,.99,false)).toBeCloseTo(60);
    expect(stroke(.5,true,1,false)).toBeCloseTo(55);
    expect(stroke(2,true,1,false)).toBeCloseTo(43);
    expect(stroke(1,true,1,true)).toBeCloseTo(60);
    for (let i=0;i<6*SORTIE_HZ;i++) stroke(1/SORTIE_HZ,false,1,true);
    expect(t).toBe(0);
  });

  it("reproduces MiG-29 fig. 2.9 including the shift in blowback with altitude", () => {
    const wing = airframe("mig29a").geometry.wingAreaM2;
    for (const [alt,mach,cd] of [[0,.6,.040],[0,.8,.028],[0,.9,.0095],[5000,.9,.0388],
      [5000,1.133,.014],[8000,1.3,.0345],[11000,1.735,.0132]] as const) {
      const t = advanceAirbrake("mig29a",0,true,3,mach,alt);
      expect(airbrakeArea("mig29a",t,mach,wing)/wing).toBeCloseTo(cd,3);
      expect(advanceAirbrake("mig29a",t,true,3,mach,alt,1)).toBe(0);
    }
  });

  it.each(AIRFRAME_IDS)("%s brake drag is passive and increases with actual travel", id => {
    for (const mach of [.1,.5,.9,1.3,1.8]) {
      let previous = 0;
      for (let t = 0; t <= AIRBRAKE_TICKS; t++) {
        const area = airbrakeArea(id,t,mach,airframe(id).geometry.wingAreaM2);
        if (t === 0) expect(area).toBe(0);
        else expect(area).toBeGreaterThan(previous);
        previous = area;
      }
    }
  });

  // Rear edge is measured relative to the aircraft CG. Ram pins are local to the assembly.
  it.each([
    { jetId: "f15c", name: "Speedbrake", open: "up", lift: 2, rear: -.238, deg: 45, seconds: 1.5, travel: 1.55, rest: new Vector3(0, .139, -.137) },
    { jetId: "su27s", name: "Speedbrake", open: "up", lift: 2, rear: .702, deg: 54, seconds: .85, travel: 2.60, rest: new Vector3(0, 1.393, .994) },
    { jetId: "mig29a", name: "Speedbrake", open: "up", lift: 1.3, rear: -5.222, deg: 56, seconds: 3, travel: 1.276, rest: new Vector3(0, -.062, -5.971) },
    { jetId: "mig29a", name: "SpeedbrakeLower", open: "down", lift: 1.4, rear: -5.199, deg: -60, seconds: 3, travel: 1.122, rest: new Vector3(0, -.373, -5.928) },
    { jetId: "j10a", name: "Speedbrake", open: "up", lift: .46, rear: -4.312, deg: 50, seconds: 1, travel: .71, rest: new Vector3(0, .487921, -5.423862) },
    { jetId: "j10a", name: "SpeedbrakeLower", open: "down", lift: .46, rear: -4.312, deg: -50, seconds: 1, travel: .71, rest: new Vector3(0, -.717398, -5.423862) },
    { jetId: "f16c", name: "Speedbrake", open: "up", lift: .45, rear: -5.12, deg: 60, seconds: 2 },
    { jetId: "f16c", name: "SpeedbrakeLower", open: "down", lift: .45, rear: -5.12, deg: -60, seconds: 2 },
    { jetId: "fa18c", name: "Speedbrake", open: "up", hinge: [-1, 0, 0], lift: 1, rear: -4.62, deg: 60, seconds: 2.5, travel: .91, rest: new Vector3(0, .408778, 5.19) },
    { jetId: "m2000c", name: "Speedbrake", open: "up", lift: .3, rear: -.70, deg: 55, seconds: .85, travel: .33, rest: new Vector3(-.000002, .300261, -1.475) },
    { jetId: "m2000c", name: "SpeedbrakeLower", open: "down", lift: .35, rear: -.70, deg: -68, seconds: .85, travel: .35, rest: new Vector3(.000009, .144822, -1.475) },
    { jetId: "f5e", name: "SpeedbrakeLower", open: "down", lift: .6, rear: .78, deg: -45, seconds: 1, travel: .575, rest: new Vector3(.000011, -.142736, -.28) },
    { jetId: "jas39c", name: "SpeedbrakeL", open: "out", hinge: [.119145, .992877, 0], lift: .6, rear: -4.002, deg: 85, seconds: .85, travel: .385, rest: new Vector3(-.605602, .535545, -5.913784) },
    { jetId: "jas39c", name: "SpeedbrakeR", open: "out", hinge: [.119145, -.992877, 0], lift: .6, rear: -4.002, deg: 85, seconds: .85, travel: .385, rest: new Vector3(.605602, .535614, -5.913752) },
  ] as const)("$jetId $name follows the live brake on every tick, including reversal", async row => {
    const { jetId, name, open, lift, rear, deg, seconds } = row;
    const { degrees, lowerDegrees = degrees } = AIRBRAKES[jetId];
    expect(deg).toBe(name === "SpeedbrakeLower" ? -lowerDegrees : degrees);
    const template = await aircraftModel(jetId);
    const jet = template.clone(true);
    const panel = jet.getObjectByName(name)!;
    const rod = jet.getObjectByName(name + "Ram");
    const sleeve = jet.getObjectByName(name + "Sleeve");
    expect(!rod).toBe(!row.rest);
    expect(!sleeve).toBe(!rod);
    const hinge = new Vector3(...(row.hinge ? panel.userData.hingeAxis : [1, 0, 0])).normalize();
    if (row.hinge) expect(hinge.distanceTo(new Vector3(...row.hinge))).toBeLessThan(1e-5);
    else expect(panel.userData.hingeAxis).toBeUndefined();
    jet.updateMatrixWorld(true);
    const initial = new Box3().setFromObject(panel,true);
    expect(initial.min.z).toBeCloseTo(rear, 2);
    const closed = rod && sleeve && rod.position.clone().sub(sleeve.position).normalize();
    const pin = rod?.position.clone().sub(panel.position);
    const update = mountSpeedbrake(jet,jetId)!;
    jet.updateMatrixWorld(true);
    expect(update).toBeTypeOf("function");
    expect(new Box3().setFromObject(panel,true).min.distanceTo(initial.min)).toBeLessThan(1e-6);
    // The static damage mesh must never capture a frozen copy of the moving panel.
    const skin = jet.children[0]!;
    expect(skin.getObjectByName("SpeedbrakeAssembly")).toBeUndefined();
    expect(skin.getObjectByName(name)).toBeUndefined();
    const outboard = Math.sign(initial.min.x + initial.max.x);
    const state = createFreeFlight(jetId,[],undefined,"airborne");
    const pilot = new PilotInput();
    pilot.scheme = "touch";
    pilot.reset(0);
    let fraction = 0;
    const openTicks = seconds*SORTIE_HZ;
    const closeTicks = (AIRBRAKES[jetId].closeS ?? seconds)*SORTIE_HZ;
    const pose = new Quaternion();
    for (const [pressed, count] of [[true,53],[false,19],[true,openTicks],[false,closeTicks]] as const) {
      pilot.setTouchAction("brake",pressed);
      for (let t=0;t<count;t++) {
        fraction = Math.max(0,Math.min(1,fraction + (pressed ? 1/openTicks : -1/closeTicks)));
        const ticks = fraction*AIRBRAKE_TICKS;
        stepSortie(state,pilot.sample(1/SORTIE_HZ),pilot.groundControls());
        const shot = snapshotFromMatch(state);
        expect(shot.aircraft[0]?.airbrakeTicks).toBeCloseTo(ticks,9);
        update(shot.aircraft[0]!.airbrakeTicks!);
        pose.setFromAxisAngle(hinge,ticks/AIRBRAKE_TICKS*deg*Math.PI/180);
        panel.quaternion.toArray().forEach((q,i) => expect(q).toBeCloseTo(pose.toArray()[i]!,12));
        if (rod && sleeve && pin && closed && row.travel) {
          const moving = pin.clone().applyQuaternion(panel.quaternion).add(panel.position);
          expect(rod.position.distanceTo(moving)).toBeLessThan(1e-7);
          const axis = moving.sub(sleeve.position);
          expect(axis.length()).toBeLessThan(row.travel);
          axis.normalize();
          for (const part of [rod,sleeve]) {
            expect(closed.clone().applyQuaternion(part.quaternion).distanceTo(axis)).toBeLessThan(1e-7);
          }
        }
        if (ticks===AIRBRAKE_TICKS) {
          const extended = new Box3().setFromObject(panel,true);
          const excursion = open === "up" ? extended.max.y - initial.max.y
            : open === "down" ? initial.min.y - extended.min.y
            : outboard > 0 ? extended.max.x - initial.max.x : initial.min.x - extended.min.x;
          expect(excursion).toBeGreaterThan(lift);
        }
      }
    }
    expect(state.finished).toBe(false);
    expect(new Box3().setFromObject(panel,true).max.distanceTo(initial.max)).toBeLessThan(1e-6);
    if (rod && row.rest) expect(rod.position.distanceTo(row.rest)).toBeLessThan(1e-6);
    expect(template.getObjectByName(name)!.quaternion.equals(new Quaternion())).toBe(true);
  });
  it("leaves a model without a brake assembly alone", () => {
    const mesh = new Group();
    expect(mountSpeedbrake(mesh,"f16c")).toBeUndefined();
    expect(mesh.children).toHaveLength(0);
  });
});
