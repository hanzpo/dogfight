import { Vector3 } from "three";
import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { createAircraft } from "../src/sim/aircraft";
import { airframe } from "../src/sim/airframes";
import { coefficients, configuredAero } from "../src/sim/aero";
import { calibratedAirspeedFromMach } from "../src/sim/atmosphere";
import { FLIGHT_DT } from "../src/sim/config";
import { controlLaws, createFlcsState, type FlcsInputs } from "../src/sim/flcs";
import { stepAircraft } from "../src/sim/flight-model";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { startInFlight, trimFlight } from "../src/sim/trim";
import {
  flaperonFraction, LEADING_EDGE, leadingEdgeIncrement, leadingEdgeLead, leadingEdgeSchedule,
  takeoffLandingAlpha, takeoffLandingGains,
} from "../src/sim/viper";
import { ReplayRecorder, parseReplay } from "../src/sim/replay";
import { neutralMerge } from "../src/sim/scenario";
import { flapLabel, trimLabel } from "../src/ui/flightInstruments";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { snapshotFromMatch } from "../src/viewer";
import { PilotInput } from "../src/ui/input/pilot-input";

const viper = airframe("f16c");
const law = viper.flcs.takeoffLanding!;
const kts = 1852/3600;
const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };
const knots = (state: SortieState) => {
  const jet = state.aircraft[0]!;
  const air = airData(jet.position.y, jet.velocity.length());
  return calibratedAirspeedFromMach(air.mach, air.pressurePa) / kts;
};

it("follows the TP-1538 leading-edge schedule between the manual's travel limits", () => {
  for (const [alpha,ratio,flap] of [[0,0,1.45],[5,0,8.35],[10,0,15.25],[17,0,24.91],[20,0,25],
    [5,.2,6.54],[8,.5,7.965],[0,.3,-1.265],[0,.5,-2],[-10,0,-2]] as const) {
    expect(degrees(leadingEdgeSchedule(radians(alpha),ratio))).toBeCloseTo(flap,9);
  }
  const air = airData(0,.6*340.294);
  expect(air.qbar/air.pressurePa).toBeCloseTo(.7*.36,3);
});

it("leads incidence by the lead-lag and drives the flap at 25°/s with a .136 s lag", () => {
  let lag = 0, lead = 0;
  ({lag,lead} = leadingEdgeLead(radians(4),0,1e-9));
  expect(degrees(lead)).toBeCloseTo(8,6);
  for (let i=0;i<1000;i++) ({lag,lead} = leadingEdgeLead(radians(4),lag,1/7250));
  expect(degrees(lead)).toBeCloseTo(4+4*Math.exp(-1),6);
  const state:WingState = {};
  const air = airData(1000,90);
  const wing = (alpha:number, dt?:number) => wingAt(viper,air,radians(alpha),0,0,false,state,dt);
  wing(0);
  const start = state.leadingEdgeRad!;
  wing(15,FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!-start)).toBeCloseTo(25*FLIGHT_DT,9);
  for (let i=0;i<1200;i++) wing(15,FLIGHT_DT);
  expect(state.leadingEdgeRad).toBeCloseTo(leadingEdgeSchedule(radians(15),air.qbar/air.pressurePa),6);
  const settled = state.leadingEdgeRad!;
  wing(15.05,FLIGHT_DT);
  const target = leadingEdgeSchedule(radians(15.05)+leadingEdgeLead(radians(15.05),radians(15),FLIGHT_DT).lead
    -radians(15.05),air.qbar/air.pressurePa);
  expect(state.leadingEdgeRad!-settled).toBeCloseTo((target-settled)*-Math.expm1(-FLIGHT_DT/LEADING_EDGE.lagS),9);
});

it("adds the table III increments only for departures from the steady schedule", () => {
  // Retracting a 25° flap at 10°: ΔCX = .0099 − .049, ΔCZ = −.774 + .75.
  const full = leadingEdgeIncrement(radians(10),0,radians(25));
  const c = Math.cos(radians(10)), s = Math.sin(radians(10));
  expect(full.cl).toBeCloseTo(-.0391*s + .024*c,9);
  expect(full.cd).toBeCloseTo(.0391*c + .024*s,9);
  expect(full.cm).toBeCloseTo(.0421,9);
  for (const value of Object.values(leadingEdgeIncrement(radians(30),radians(12),radians(12)))) expect(value).toBeCloseTo(0,15);
  expect(leadingEdgeIncrement(radians(70),0,radians(25)).cl).toBeCloseTo(0,15);
  let previous = leadingEdgeIncrement(radians(-40),0,radians(25));
  for (let a=-40;a<=70;a+=.01) {
    const next = leadingEdgeIncrement(radians(a),0,radians(25));
    for (const key of ["cl","cd","cm"] as const) expect(Math.abs(next[key]-previous[key])).toBeLessThan(3e-4);
    previous = next;
  }
  for (const [altitude,speed] of [[0,70],[0,120],[3000,200],[9000,280],[11000,400]] as const) {
    const air = airData(altitude,speed);
    for (const alpha of [-4,0,6,12,20,30]) {
      const state:WingState = {};
      const wing = wingAt(viper,air,radians(alpha),0,0,false,state);
      const clean = configuredAero(viper.aero,0,state.flapFraction);
      expect(wing.leadingEdgeIncrement!.cl).toBeCloseTo(0,15);
      expect(wing.leadingEdgeIncrement!.cd).toBeCloseTo(0,15);
      expect(wing.cmZero).toBeCloseTo(clean.cmZero,15);
      expect(coefficients(radians(alpha),0,air.mach,1e4,wing)).toEqual(coefficients(radians(alpha),0,air.mach,1e4,clean));
    }
  }
});

it("holds the leading edge 2° up on both main gears and at idle with the wheels spinning", () => {
  const air = airData(0,70);
  const at = (ground:{mainLegs:number; mainWheelSpeedMps:number; idle:boolean}) => {
    const state:WingState = {};
    for (let i=0;i<240;i++) wingAt(viper,air,radians(8),1,1,false,state,FLIGHT_DT,ground);
    return degrees(state.leadingEdgeRad!);
  };
  const scheduled = degrees(leadingEdgeSchedule(radians(8),air.qbar/air.pressurePa));
  expect(at({mainLegs:2,mainWheelSpeedMps:0,idle:false})).toBeCloseTo(-2,9);
  expect(at({mainLegs:1,mainWheelSpeedMps:40,idle:true})).toBeCloseTo(-2,9);
  expect(at({mainLegs:1,mainWheelSpeedMps:40,idle:false})).toBeCloseTo(scheduled,6);
  expect(at({mainLegs:1,mainWheelSpeedMps:20,idle:true})).toBeCloseTo(scheduled,6);
  const f = createFreeFlight("f16c");
  const jet = f.aircraft[0]!;
  for (let i=0;i<SORTIE_HZ;i++) stepSortie(f,{...hands,throttle:0},{gear:false,brake:true});
  expect(degrees(jet.flcs.leadingEdgeRad!)).toBeCloseTo(-2,9);
  expect(degrees(jet.flcs.approachTrimRad!)).toBeCloseTo(10,9);
  expect(trimLabel(jet.flcs)).toBe("TRIM 10.0");
  expect(flapLabel(jet.flcs,viper.aero.highLift!.travelRad)).toBe("FLP 20");
});

it("lowers the flaperons with the gear handle or ALT FLAPS and blows them up with airspeed", () => {
  for (const [speed,flap] of [[150,1],[240,1],[305,.5],[370,0],[420,0]] as const) {
    expect(flaperonFraction(true,speed)).toBeCloseTo(flap,9);
    expect(flaperonFraction(false,speed)).toBe(0);
  }
  expect(takeoffLandingGains(true,false,450)).toBe(true);
  expect(takeoffLandingGains(false,true,399)).toBe(true);
  expect(takeoffLandingGains(false,true,401)).toBe(false);
  expect(takeoffLandingGains(false,false,150)).toBe(false);
  const f = createFreeFlight("f16c",[],{preset:"clean"},"airborne");
  const jet = f.aircraft[0]!;
  const input = new PilotInput();
  input.reset(0);
  const press = (code:string, seconds:number) => {
    input.setKey(code,true);
    input.setKey(code,false);
    for (let i=0;i<seconds*SORTIE_HZ;i++) stepSortie(f,{...input.sample(1/SORTIE_HZ),throttle:.3},{gear:false,brake:false});
  };
  expect(knots(f)).toBeLessThan(370);
  press("KeyF",4);
  expect(jet.flcs.altFlaps).toBe(true);
  expect(f.sortie.gearDown).toBe(false);
  expect(jet.flcs.flapFraction).toBeCloseTo(flaperonFraction(true,knots(f)),2);
  expect(jet.flcs.flapFraction).toBeGreaterThan(.2);
  expect(flapLabel(jet.flcs,viper.aero.highLift!.travelRad)).toMatch(/^ALT FLP \d+$/);
  press("KeyR",4);
  expect(jet.flcs.altFlaps).toBe(false);
  expect(jet.flcs.flapFraction).toBe(0);
  expect(jet.flcs.approachBlend ?? 0).toBeLessThan(1e-3);
  expect(flapLabel(jet.flcs,viper.aero.highLift!.travelRad)).toBe("");
});

it("trims on final at 11° and holds it hands off within the manual's 11 to 13° window", () => {
  const f = createFreeFlight("f16c",[],{preset:"clean"},"final");
  const jet = f.aircraft[0]!;
  expect(jet.flcs.approachBlend).toBe(1);
  expect(trimLabel(jet.flcs)).toBe("TRIM 11.0");
  const throttle = jet.controls.throttle;
  let low = Infinity, high = -Infinity;
  for (let i=0;i<10*SORTIE_HZ;i++) {
    stepSortie(f,{...hands,throttle},{gear:false,brake:false});
    low = Math.min(low,degrees(jet.aoaRad));
    high = Math.max(high,degrees(jet.aoaRad));
  }
  expect(low).toBeGreaterThan(10.9);
  expect(high).toBeLessThan(11.1);
  expect(Math.abs(jet.loadFactor-Math.cos(Math.atan(1/20)))).toBeLessThan(.02);
  expect(f.finished).toBe(false);
});

it("pitches at a commanded rate below 10° and returns to its trimmed incidence above it", () => {
  expect(degrees(takeoffLandingAlpha(1,law.breakRad,law))).toBeCloseTo(21,9);
  expect(degrees(takeoffLandingAlpha(0,radians(12),law))).toBeCloseTo(12,9);
  const jet = createAircraft({id:"probe",team:"blue",headingDeg:0,position:new Vector3(0,1500,0)},"f16c");
  const config = {gearFraction:1, flapCommand:1};
  startInFlight(jet,85,config);
  expect(jet.flcs.approachTrimRad).toBeCloseTo(jet.aoaRad,12);
  const env = {...config, groundHeightM:0, weightOnWheels:false};
  const pitchRate = () => degrees(jet.angularVelocity.y);
  jet.commandedControls = {...hands,throttle:jet.controls.throttle,pitch:.3};
  for (let i=0;i<.3/FLIGHT_DT;i++) stepAircraft(jet,FLIGHT_DT,env);
  const early = pitchRate();
  expect(early).toBeGreaterThan(4);
  jet.commandedControls = {...jet.commandedControls,pitch:0};
  for (let i=0;i<8/FLIGHT_DT;i++) stepAircraft(jet,FLIGHT_DT,env);
  expect(Math.abs(degrees(jet.aoaRad-jet.flcs.approachTrimRad!))).toBeLessThan(.3);
  const slow = createAircraft({id:"slow",team:"blue",headingDeg:0,position:new Vector3(0,1500,0)},"f16c");
  startInFlight(slow,85,config);
  slow.commandedControls = {...hands,throttle:slow.controls.throttle,pitch:1};
  let peak = 0;
  for (let i=0;i<6/FLIGHT_DT;i++) {
    stepAircraft(slow,FLIGHT_DT,env);
    peak = Math.max(peak,degrees(slow.aoaRad));
  }
  expect(peak).toBeGreaterThan(19);
  expect(peak).toBeLessThan(22.5);
});

it("fixes the gear-down roll command at half the cruise maximum, whatever the speed and incidence", () => {
  const sensors:FlcsInputs = {
    pitchStick:0, rollStick:1, yawPedal:0, p:0, q:0, r:0, alphaRad:radians(12), betaRad:0,
    loadFactor:1, massKg:11000, thrustN:0, incidenceHoldRateRadS:0, pitchCouplingNm:0,
    trueAirspeedMps:80, dynamicPressurePa:4000,
  };
  const roll = (blend:number, overrides:Partial<FlcsInputs>) => {
    const state = {...createFlcsState(), approachBlend:blend};
    const p = .5 * viper.flcs.maxRollRateRadS;
    return controlLaws(state,{...sensors,...overrides,p},FLIGHT_DT).roll;
  };
  const trims = [{}, {alphaRad:radians(20)}, {pitchStick:.8}].map(o => roll(1,o));
  expect(trims[1]).not.toBeCloseTo(roll(0,{alphaRad:radians(20)}),3);
  const rate = (blend:number, overrides:Partial<FlcsInputs>) => {
    const state = {...createFlcsState(), approachBlend:blend};
    const base = controlLaws({...state},{...sensors,...overrides,rollStick:0},FLIGHT_DT).roll;
    return controlLaws(state,{...sensors,...overrides},FLIGHT_DT).roll - base;
  };
  const fixed = [{}, {alphaRad:radians(20)}, {pitchStick:.8}, {dynamicPressurePa:2000}].map(o => rate(1,o));
  for (const value of fixed.slice(1,3)) expect(value).toBeCloseTo(fixed[0]!,12);
  expect(rate(0,{dynamicPressurePa:4000})).toBeGreaterThan(0);
});

it("changes gains with the gear handle in both directions without a step in the tail", () => {
  const f = createFreeFlight("f16c",[],{preset:"clean"},"airborne");
  const jet = f.aircraft[0]!;
  const throttle = jet.controls.throttle;
  let step = 0, last = jet.flcs.pitch, low = Infinity, high = -Infinity, entered = -1, left = -1;
  for (let i=0;i<40*SORTIE_HZ && !f.finished;i++) {
    const t = i/SORTIE_HZ;
    stepSortie(f,{...hands,throttle},{gear:i === 2*SORTIE_HZ || i === 22*SORTIE_HZ,brake:false});
    step = Math.max(step,Math.abs(jet.flcs.pitch-last));
    last = jet.flcs.pitch;
    const blend = jet.flcs.approachBlend ?? 0;
    if (entered < 0 && blend > .5) entered = t;
    if (entered >= 0 && left < 0 && t > 22 && blend < .5) left = t;
    if (t > 1) {
      low = Math.min(low,jet.loadFactor);
      high = Math.max(high,jet.loadFactor);
    }
  }
  expect(f.finished).toBe(false);
  expect(entered-2).toBeGreaterThan(.3);
  expect(entered-2).toBeLessThan(.4);
  expect(left-22).toBeGreaterThan(.3);
  expect(left-22).toBeLessThan(.4);
  expect(jet.flcs.approachBlend).toBeUndefined();
  expect(jet.flcs.approachTrimRad).toBeUndefined();
  expect(step).toBeLessThan(.002);
  expect(low).toBeGreaterThan(.7);
  expect(high).toBeLessThan(1.4);
});

it("leaves takeoff and landing gains above 400 knots with ALT FLAPS and returns below", () => {
  const jet = createAircraft({id:"fast",team:"blue",headingDeg:0,position:new Vector3(0,600,0)},"f16c");
  startInFlight(jet,380*kts);
  jet.flcs.altFlaps = true;
  const env = {groundHeightM:0, weightOnWheels:false, gearFraction:0, flapCommand:0};
  const speed = () => calibratedAirspeedFromMach(jet.mach,airData(jet.position.y,1).pressurePa)/kts;
  let step = 0, last = jet.flcs.pitch, crossing = 0, low = Infinity, high = -Infinity;
  jet.commandedControls = {...hands,throttle:1};
  let fast = false;
  for (let i=0;i<60/FLIGHT_DT;i++) {
    if (!fast && speed() > 430) {
      fast = true;
      jet.commandedControls = {...hands,throttle:0,airbrake:true};
    }
    stepAircraft(jet,FLIGHT_DT,env);
    step = Math.max(step,Math.abs(jet.flcs.pitch-last));
    last = jet.flcs.pitch;
    low = Math.min(low,jet.loadFactor);
    high = Math.max(high,jet.loadFactor);
    const blend = jet.flcs.approachBlend ?? 0;
    if (!fast && crossing === 0 && blend < .5) crossing = speed();
    if (fast && crossing > 0 && blend > .5 && speed() < 400) { crossing = -speed(); break; }
  }
  expect(fast).toBe(true);
  expect(crossing).toBeLessThan(0);
  expect(-crossing).toBeGreaterThan(385);
  expect(step).toBeLessThan(.003);
  expect(low).toBeGreaterThan(.6);
  expect(high).toBeLessThan(1.4);
});

it("keeps the trimmed final-approach polar and solution of the scheduled clean data", () => {
  const solution = trimFlight(0,80,11000,viper,{gearFraction:1,flapCommand:1,pathRad:-Math.atan(1/20)});
  expect(solution.feasible).toBe(true);
  expect(solution.surfaces.leadingEdgeRad).toBeCloseTo(
    leadingEdgeSchedule(solution.alphaRad,airData(0,80).qbar/airData(0,80).pressurePa),12);
  expect(solution.surfaces.flapFraction).toBe(1);
  expect(solution.surfaces.approachBlend).toBe(1);
});

it("carries the leading edge and flaperons into views and replays, including the ground hold", () => {
  const f = createFreeFlight("f16c");
  const jet = f.aircraft[0]!;
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "f16c" } }, {});
  const capture = () => {
    const surfaces = snapshotFromMatch(f).aircraft[0]!.surfaces!;
    expect(surfaces.leadingEdgeRad).toBe(jet.flcs.leadingEdgeRad);
    expect(surfaces.flapFraction).toBe(jet.flcs.flapFraction);
    recorder.captureNow(f);
    return {lef:jet.flcs.leadingEdgeRad!, flap:jet.flcs.flapFraction!};
  };
  const start = capture();
  let airborne = 0;
  for (let i=0;i<60*SORTIE_HZ && airborne < 3*SORTIE_HZ;i++) {
    stepSortie(f,{...hands,throttle:1,pitch:jet.velocity.length() > 140*kts ? .5 : 0},{gear:false,brake:false});
    if (f.sortie.log.airborne) airborne++;
  }
  const end = capture();
  expect(degrees(start.lef)).toBeCloseTo(-2,9);
  expect(end.lef).toBeGreaterThan(0);
  const replay = parseReplay(recorder.toJSON());
  const time = replay.frames.at(-1)!.t;
  const at = (t:number) => sampleAt(replay,t)!.aircraft[0]!.surfaces!;
  expect(at(0).leadingEdgeRad).toBeCloseTo(start.lef,3);
  expect(at(time).leadingEdgeRad).toBeCloseTo(end.lef,3);
  expect(at(time/2).leadingEdgeRad).toBeCloseTo((start.lef+end.lef)/2,3);
  expect(at(time).flapFraction).toBeCloseTo(end.flap,3);
});
