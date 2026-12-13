import { Vector3 } from "three";
import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { createAircraft } from "../src/sim/aircraft";
import { airframe } from "../src/sim/airframes";
import { coefficients, configuredAero } from "../src/sim/aero";
import { FLIGHT_DT } from "../src/sim/config";
import { edgeIncrement } from "../src/sim/delta-edge";
import { pitchDemand } from "../src/sim/flcs";
import { stepAircraft } from "../src/sim/flight-model";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { CHARGES, heavyStores, mirageLaw, mirageSlats, SLATS } from "../src/sim/mirage";
import { parseReplay, ReplayRecorder } from "../src/sim/replay";
import { neutralMerge } from "../src/sim/scenario";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { approachSpeed, startInFlight } from "../src/sim/trim";
import { preset } from "../src/sim/weapons/loadouts";
import { flightBindings } from "../src/ui/components/IntroModal";
import { flapLabel } from "../src/ui/flightInstruments";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { snapshotFromMatch } from "../src/viewer";
import { FULL_STICK_POINTS, fullAftStick } from "./helpers/full-stick";

const mirage = airframe("m2000c");
const edge = mirage.aero.leadingEdge!;
const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };

it("schedules the slats from 4° to 10° of incidence and retracts them with the gear", () => {
  for (const [alpha,fraction] of [[-5,0],[0,0],[4,0],[5.5,.25],[7,.5],[10,1],[20,1]] as const) {
    expect(mirageSlats(radians(alpha),0)).toBeCloseTo(fraction,12);
    expect(mirageSlats(radians(alpha),.01)).toBe(0);
  }
  const state:WingState = {};
  const air = airData(3000,180);
  wingAt(mirage,air,radians(2),0,0,false,state);
  expect(state.leadingEdgeRad).toBe(0);
  let time = 0;
  while (state.leadingEdgeRad! < edge.travelRad - 1e-9) {
    wingAt(mirage,air,radians(12),0,0,false,state,FLIGHT_DT);
    time += FLIGHT_DT;
  }
  expect(time).toBeCloseTo(SLATS.strokeS,1);
});

it("adds forces only when the slats leave their schedule", () => {
  for (const [altitude,speed] of [[0,75],[1500,150],[6000,250],[10000,400]] as const) {
    const air = airData(altitude,speed);
    for (const alpha of [-6,0,3,6,9,14,22,30]) {
      const state:WingState = {};
      const wing = wingAt(mirage,air,radians(alpha),0,0,false,state);
      expect(state.leadingEdgeRad).toBeCloseTo(edge.travelRad*mirageSlats(radians(alpha),0),12);
      expect(coefficients(radians(alpha),0,air.mach,1e4,wing)).toEqual(coefficients(radians(alpha),0,air.mach,1e4,mirage.aero));
      expect(wing.cmZero).toBe(mirage.aero.cmZero);
    }
  }
  expect(edgeIncrement(mirage.aero,radians(12),0,edge)).toEqual({cd:0, cm:0});
  const retracted = edgeIncrement(mirage.aero,radians(12),1,edge);
  expect(retracted.cd).toBeGreaterThan(0);
  expect(retracted.cm).toBeLessThan(0);
  expect(edgeIncrement(mirage.aero,radians(12),-1,edge).cd).toBe(0);
  let previous = edgeIncrement(mirage.aero,radians(-50),1,edge);
  for (let a=-50;a<=80;a+=.01) {
    const next = edgeIncrement(mirage.aero,radians(a),1,edge);
    expect(Math.abs(next.cd-previous.cd)).toBeLessThan(5e-4);
    expect(Math.abs(next.cm-previous.cm)).toBeLessThan(5e-4);
    previous = next;
  }
});

it("keeps the approach lift with the slats in and pays for them in drag and trim", () => {
  const air = airData(0,72);
  const down:WingState = {}, clean:WingState = {};
  const gearDown = wingAt(mirage,air,radians(13),1,0,false,down);
  const gearUp = wingAt(mirage,air,radians(13),0,0,false,clean);
  expect(down.leadingEdgeRad).toBe(0);
  const a = coefficients(radians(13),0,air.mach,1e4,gearDown), b = coefficients(radians(13),0,air.mach,1e4,configuredAero(mirage.aero,1));
  expect(a.cl).toBe(b.cl);
  expect(a.cd - b.cd).toBeGreaterThan(.01);
  expect(a.cd - b.cd).toBeLessThan(.04);
  expect(gearDown.cmZero).toBeLessThan(gearUp.cmZero);
  // Dassault gives 140 kt on approach, a Mirage pilot 13°.
  const knots = approachSpeed(0,9000,mirage,radians(13),{gearFraction:1,pathRad:radians(-3)})*3600/1852;
  expect(knots).toBeGreaterThan(130);
  expect(knots).toBeLessThan(150);
});

it("leads the slats with the commanded incidence in a pull", () => {
  const jet = createAircraft({id:"pull",team:"blue",headingDeg:0,position:new Vector3(0,3000,0)},"m2000c");
  startInFlight(jet,170);
  expect(jet.flcs.leadingEdgeRad).toBe(0);
  jet.commandedControls = {...hands,pitch:.6,throttle:1};
  let led = false;
  for (let i=0;i<1/FLIGHT_DT;i++) {
    stepAircraft(jet,FLIGHT_DT,{groundHeightM:0,weightOnWheels:false});
    if (jet.flcs.leadingEdgeRad! > edge.travelRad*mirageSlats(jet.aoaRad,0) + radians(.5)) led = true;
  }
  expect(led).toBe(true);
});

it("asks for load in proportion to stick up to 8.5 g at the elastic stop, and 9 g through it", () => {
  const stop = mirage.flcs.elasticStop!;
  expect(stop.stick).toBeCloseTo(43.2/54,12);
  const fast = 40000*mirage.geometry.wingAreaM2/(9000*9.80665);
  for (const x of [.2,.4,.6,stop.stick]) {
    expect(pitchDemand(x,fast,mirage).goalG).toBeCloseTo(1+7.5*x/stop.stick,9);
  }
  expect(pitchDemand(.9,fast,mirage).goalG).toBeCloseTo(8.75,9);
  expect(pitchDemand(1,fast,mirage).goalG).toBeCloseTo(9,9);
  const atStop = fullAftStick("m2000c",330,1500,5,stop.stick);
  expect(atStop.peak).toBeGreaterThan(8.1);
  expect(atStop.peak).toBeLessThan(8.9);
});

it("bounds full aft stick near the published load limit over the envelope", () => {
  const peaks:string[] = [];
  for (const [speed,altitude] of FULL_STICK_POINTS) {
    const {peak,alpha} = fullAftStick("m2000c",speed,altitude);
    peaks.push(`${speed}@${altitude} ${peak.toFixed(2)}`);
    expect(peak,`${speed} m/s at ${altitude} m`).toBeLessThan(9.6);
    expect(degrees(alpha)).toBeLessThan(29.6);
    if (speed >= 250 && altitude <= 3000) expect(peak).toBeGreaterThan(8.6);
  }
  console.log("Mirage full aft stick: " + peaks.join(", "));
});

it("switches to the CHARGES limits with bombs or rockets aboard", () => {
  const strike = preset("m2000c","strike","ground");
  const air = preset("m2000c","air","air");
  const bombed = createAircraft({id:"b",team:"blue",headingDeg:0,position:new Vector3(0,1500,0)},"m2000c",{load:strike.load});
  expect(heavyStores(bombed.stores.inventory)).toBe(true);
  expect(heavyStores(createAircraft({id:"a",team:"blue",headingDeg:0,position:new Vector3()},"m2000c",{load:air.load}).stores.inventory)).toBe(false);
  const law = mirageLaw(mirage.flcs,true,.8,airData(1500,1).pressurePa);
  expect(law.elasticStop!.loadFactor).toBe(CHARGES.loadFactor);
  expect(law.maxLoadFactor).toBe(CHARGES.overLoadFactor);
  expect(degrees(law.maxRollRateRadS)).toBeCloseTo(150,9);
  startInFlight(bombed,300);
  bombed.commandedControls = {...hands,pitch:1,throttle:1};
  let peak = 0;
  for (let i=0;i<5/FLIGHT_DT;i++) {
    stepAircraft(bombed,FLIGHT_DT,{groundHeightM:0,weightOnWheels:false});
    peak = Math.max(peak,bombed.loadFactor);
  }
  expect(peak).toBeGreaterThan(5.6);
  expect(peak).toBeLessThan(6.5);
  for (const entry of bombed.stores.inventory!) entry.jettisoned = true;
  expect(heavyStores(bombed.stores.inventory)).toBe(false);
});

it("limits incidence to 27° at 100 kt and 29° from 130 kt", () => {
  const at = (knots:number) => degrees(mirageLaw(mirage.flcs,false,knots*1852/3600/340.294,airData(0,1).pressurePa).alphaLimitRad);
  expect(at(90)).toBeCloseTo(27,6);
  expect(at(100)).toBeCloseTo(27,6);
  expect(at(115)).toBeCloseTo(28,1);
  expect(at(130)).toBeCloseTo(29,6);
  expect(at(400)).toBeCloseTo(29,6);
  expect(mirageLaw(airframe("jas39c").flcs,true,.5,1e5)).toBe(airframe("jas39c").flcs);
});

it("retracts the slats as the gear comes down in flight without a step or a load excursion", () => {
  const f = createFreeFlight("m2000c",[],{preset:"clean"},"airborne");
  const jet = f.aircraft[0]!;
  const throttle = jet.controls.throttle;
  let step = 0, last = jet.flcs.pitch, low = Infinity, high = -Infinity, lowest = Infinity;
  for (let i=0;i<20*SORTIE_HZ && !f.finished;i++) {
    stepSortie(f,{...hands,throttle},{gear:i === 2*SORTIE_HZ,brake:false});
    step = Math.max(step,Math.abs(jet.flcs.pitch-last));
    last = jet.flcs.pitch;
    lowest = Math.min(lowest,jet.flcs.leadingEdgeRad!);
    if (i > SORTIE_HZ) {
      low = Math.min(low,jet.loadFactor);
      high = Math.max(high,jet.loadFactor);
    }
  }
  expect(f.finished).toBe(false);
  expect(f.sortie.gearDown).toBe(true);
  expect(lowest).toBe(0);
  expect(step).toBeLessThan(.003);
  expect(low).toBeGreaterThan(.7);
  expect(high).toBeLessThan(1.3);
});

it("carries the slats into views and replays, and has no flap selector", () => {
  const f = createFreeFlight("m2000c",[],{preset:"clean"},"airborne");
  const jet = f.aircraft[0]!;
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "m2000c" } }, {});
  const input = new PilotInput();
  input.reset(0);
  input.setKey("KeyF",true);
  input.setKey("KeyF",false);
  const values:number[] = [];
  for (let i=0;i<4*SORTIE_HZ;i++) {
    stepSortie(f,{...input.sample(1/SORTIE_HZ),pitch:i < 2*SORTIE_HZ ? .5 : 0,throttle:1},{gear:false,brake:false});
    expect(snapshotFromMatch(f).aircraft[0]!.surfaces!.leadingEdgeRad).toBe(jet.flcs.leadingEdgeRad);
    if (i % 12 === 0) {
      recorder.captureNow(f);
      values.push(jet.flcs.leadingEdgeRad!);
    }
  }
  expect(Math.max(...values)).toBeGreaterThan(radians(10));
  expect(jet.flcs.flapSetting).toBeUndefined();
  expect(jet.flcs.flapFraction ?? 0).toBe(0);
  expect(flapLabel(jet.flcs,mirage.aero.highLift?.travelRad)).toBe("");
  const replay = parseReplay(recorder.toJSON());
  replay.frames.forEach((frame,i) => {
    expect(sampleAt(replay,frame.t)!.aircraft[0]!.surfaces!.leadingEdgeRad).toBeCloseTo(values[i]!,3);
  });
  const rows = flightBindings({aircraft:"m2000c",sortie:true,scheme:"desktop",weapons:"guns",settings:DEFAULT_SETTINGS});
  expect(rows.some(row => /flap/i.test(row.action))).toBe(false);
});
