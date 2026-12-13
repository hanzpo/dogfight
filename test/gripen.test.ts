import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { airframe } from "../src/sim/airframes";
import { coefficients } from "../src/sim/aero";
import { FLIGHT_DT } from "../src/sim/config";
import { canardBrakeLoads } from "../src/sim/delta-edge";
import { gripenFlaps, LEADING_EDGE_FLAP } from "../src/sim/gripen";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { parseReplay, ReplayRecorder } from "../src/sim/replay";
import { neutralMerge } from "../src/sim/scenario";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { flightBindings } from "../src/ui/components/IntroModal";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { DEFAULT_SETTINGS } from "../src/ui/input/pilot-input";
import { snapshotFromMatch } from "../src/viewer";
import { FULL_STICK_POINTS, fullAftStick } from "./helpers/full-stick";

const gripen = airframe("jas39c");
const edge = gripen.aero.leadingEdge!;
const brake = gripen.aero.canardBrake!;
const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };

it("schedules the leading-edge flaps with incidence and fades them out through the transonic range", () => {
  expect(gripenFlaps(radians(2),.5)).toBe(0);
  expect(gripenFlaps(radians(11),.5)).toBeCloseTo(13.5/27,12);
  expect(gripenFlaps(radians(25),.5)).toBe(1);
  expect(gripenFlaps(radians(25),.85)).toBe(1);
  expect(gripenFlaps(radians(25),1.1)).toBe(0);
  const state:WingState = {};
  const air = airData(3000,150);
  wingAt(gripen,air,0,0,0,false,state);
  wingAt(gripen,air,radians(20),0,0,false,state,FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!)).toBeCloseTo(degrees(LEADING_EDGE_FLAP.rateRadS)*FLIGHT_DT,9);
  for (const [altitude,speed] of [[0,75],[3000,200],[9000,300],[11000,500]] as const) {
    const at = airData(altitude,speed);
    for (const alpha of [-5,0,4,10,18,28]) {
      const settled:WingState = {};
      const wing = wingAt(gripen,at,radians(alpha),0,0,false,settled);
      expect(settled.leadingEdgeRad).toBeCloseTo(edge.travelRad*gripenFlaps(radians(alpha),at.mach),12);
      expect(settled.canardBrake).toBe(0);
      expect(coefficients(radians(alpha),0,at.mach,1e4,wing)).toEqual(coefficients(radians(alpha),0,at.mach,1e4,gripen.aero));
      expect(wing.cmZero).toBe(gripen.aero.cmZero);
    }
  }
});

it("turns the foreplanes into a brake that presses the nose wheel down", () => {
  const loads = canardBrakeLoads(brake,0,1,gripen);
  const area = brake.areaM2/gripen.geometry.wingAreaM2;
  expect(loads.cd).toBeCloseTo(1.17*Math.sin(brake.angleRad)**2*area,12);
  expect(loads.cl).toBeCloseTo(-1.17*Math.sin(brake.angleRad)*Math.cos(brake.angleRad)*area,12);
  expect(loads.cm).toBeLessThan(0);
  expect(canardBrakeLoads(brake,radians(8),0,gripen)).toEqual({cl:0, cd:0, cm:0});
  let previous = canardBrakeLoads(brake,0,0,gripen);
  for (let f=0;f<=1;f+=.001) {
    const next = canardBrakeLoads(brake,0,f,gripen);
    expect(Math.abs(next.cd-previous.cd)).toBeLessThan(1e-3);
    previous = next;
  }
});

function land(idle: boolean, deploy = true) {
  const f = createFreeFlight("jas39c",[],undefined,"final");
  const jet = f.aircraft[0]!;
  const throttle = jet.controls.throttle;
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "jas39c" } }, {});
  const saved = gripen.aero.canardBrake;
  if (!deploy) (gripen.aero as {canardBrake?:unknown}).canardBrake = undefined;
  let touchdown:number|undefined, stopped:number|undefined, start = jet.position.clone(), run = 0, rate = 0;
  try {
    for (let i=0;i<150*SORTIE_HZ && !f.finished;i++) {
      const before = jet.flcs.canardBrake ?? 0;
      stepSortie(f,{...hands,throttle:touchdown === undefined ? throttle : idle ? 0 : .02},{gear:false,brake:touchdown !== undefined});
      rate = Math.max(rate,Math.abs((jet.flcs.canardBrake ?? 0)-before)*SORTIE_HZ);
      if (i % 30 === 0) recorder.captureNow(f);
      if (touchdown === undefined && f.sortie.log.landings) {
        touchdown = i;
        start = jet.position.clone();
      }
      if (touchdown !== undefined && jet.velocity.length() < 5) {
        stopped = i;
        run = jet.position.distanceTo(start);
        break;
      }
    }
  } finally {
    (gripen.aero as {canardBrake?:unknown}).canardBrake = saved;
  }
  return {f, jet, touchdown, stopped, run, rate, recorder};
}

it("deploys the canard brake after touchdown at idle and shortens the landing run", () => {
  const braked = land(true);
  const free = land(true,false);
  expect(braked.f.finished).toBe(false);
  expect(braked.stopped).toBeDefined();
  expect(braked.jet.flcs.canardBrake).toBe(1);
  expect(braked.rate).toBeLessThan(degrees(brake.rateRadS)/degrees(brake.angleRad)+1e-9);
  expect(braked.run).toBeLessThan(free.run - 40);
  // Saab: Gripen E lands on a 600 m road.
  expect(braked.run).toBeLessThan(650);
  const kept = land(false);
  expect(kept.jet.flcs.canardBrake ?? 0).toBe(0);
  const surfaces = snapshotFromMatch(braked.f).aircraft[0]!.surfaces!;
  expect(surfaces.canardBrake).toBe(1);
  const replay = parseReplay(braked.recorder.toJSON());
  const last = replay.frames.at(-1)!;
  expect(last.aircraft[0]!.wing?.[2]).toBe(1);
  expect(sampleAt(replay,last.t)!.aircraft[0]!.surfaces!.canardBrake).toBe(1);
  expect(sampleAt(replay,replay.frames[0]!.t)!.aircraft[0]!.surfaces!.canardBrake).toBe(0);
});

it("returns the foreplanes to the control law when the throttle opens for takeoff", () => {
  const f:SortieState = createFreeFlight("jas39c");
  const jet = f.aircraft[0]!;
  stepSortie(f,{...hands,throttle:0},{gear:false,brake:true});
  expect(jet.flcs.canardBrake).toBe(1);
  let open = 0;
  for (let i=0;i<3*SORTIE_HZ;i++) {
    stepSortie(f,{...hands,throttle:1},{gear:false,brake:true});
    if (!open && jet.flcs.canardBrake === 0) open = (i+1)/SORTIE_HZ;
  }
  expect(open).toBeGreaterThan(.9);
  expect(open).toBeLessThan(1.5);
});

it("reaches 9 g in about a second and bounds full aft stick near +9 g", () => {
  expect(fullAftStick("jas39c",330,1500).onset).toBeLessThan(1);
  const peaks:string[] = [];
  for (const [speed,altitude] of FULL_STICK_POINTS) {
    const {peak,alpha} = fullAftStick("jas39c",speed,altitude);
    peaks.push(`${speed}@${altitude} ${peak.toFixed(2)}`);
    expect(peak,`${speed} m/s at ${altitude} m`).toBeLessThan(9.6);
    expect(degrees(alpha)).toBeLessThan(degrees(gripen.flcs.alphaLimitRad)+.6);
    if (speed >= 250 && altitude <= 3000) expect(peak).toBeGreaterThan(8.6);
  }
  console.log("Gripen full aft stick: " + peaks.join(", "));
  const rows = flightBindings({aircraft:"jas39c",sortie:true,scheme:"desktop",weapons:"guns",settings:DEFAULT_SETTINGS});
  expect(rows.some(row => /flap/i.test(row.action))).toBe(false);
});
