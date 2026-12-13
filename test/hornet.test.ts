import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { airframe } from "../src/sim/airframes";
import { calibratedAirspeedFromMach, equivalentAirspeed, SEA_LEVEL_PRESSURE } from "../src/sim/atmosphere";
import { FLIGHT_DT } from "../src/sim/config";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { hornetFlaps } from "../src/sim/hornet";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { flapLabel } from "../src/ui/flightInstruments";
import { PilotInput } from "../src/ui/input/pilot-input";

const hornet = airframe("fa18c");
const kts = 1852/3600;
const wing = (state:WingState, selector:number, knots:number, alpha:number, dt?:number, wheels=false) =>
  wingAt(hornet,airData(0,knots*kts),radians(alpha),0,selector,wheels,state,dt);

it("traces the two AUTO flap schedules and their independent load limits", () => {
  // NASA TM-107601 fig. 9.2(d–h). Reduce static pressure to isolate
  // the Mach schedule before checking impact pressure independently.
  const auto = (alpha:number, mach:number, p=15_000) => hornetFlaps(0,radians(alpha),mach,p,false);
  for (const [m,angle,flap] of [[.6,0,0],[.6,12.1,17],[.6,13.5,17],[.6,25.6,0],
    [.9,6.4,9],[.9,13.2,9],[.9,19.6,0],[1.05,12,0]] as const) {
    expect(auto(angle,m).trailing).toBeCloseTo(flap,8);
  }
  expect(auto(25.6,.6).leading).toBeCloseTo(34,8);
  expect(auto(3.4,.88).leading).toBeCloseTo(0,8);
  expect(auto(29,.88).leading).toBeCloseTo(34,8);
  expect(auto(29,1).leading).toBeCloseTo(25,8);
  expect(auto(35,1.15).leading).toBeCloseTo(0,8);
  expect(auto(13,.88,SEA_LEVEL_PRESSURE)).toMatchObject({leading:6,trailing:5,droop:0});
});

it("holds the switch across calibrated-speed reversion and schedules both landing detents", () => {
  const full:WingState = {};
  for (const [speed,expected] of [[150,45],[200,30],[225,15],[250,0],[260,0],[175,40.7142857]] as const) {
    wing(full,1,speed,0);
    expect(45*full.flapFraction!).toBeCloseTo(expected,6);
    expect(flapLabel(full)).toBe(speed >= 250 ? "FULL/AUTO" : "FLP FULL");
  }
  for (const [setting,te,ail] of [[0,0,0],[2/3,30,30],[1,45,42]] as const) {
    wing(full,setting,70,6,undefined,true);
    expect(degrees(full.leadingEdgeRad!)).toBeCloseTo(setting ? 12 : 0);
    expect(full.flapFraction!*45).toBeCloseTo(te);
    expect(degrees(full.aileronDroopRad!)).toBeCloseTo(ail);
  }
  wing(full,2/3,145,8.1);
  expect(degrees(full.leadingEdgeRad!)).toBeCloseTo(17);
  const high = airData(9800,207);
  expect(207/kts).toBeGreaterThan(250);
  expect(calibratedAirspeedFromMach(high.mach,high.pressurePa)/kts).toBeLessThan(250);
  wingAt(hornet,high,radians(6),0,1,false,full);
  expect(full.flapMode).toBe("FULL");
  const above = airData(9800,213);
  expect(equivalentAirspeed(213,9800)/kts).toBeLessThan(250);
  wingAt(hornet,above,radians(6),1,1,false,full);
  expect(full.flapMode).toBe("AUTO");
  const fast = airData(0,280*kts);
  const reversion = hornetFlaps(2/3,radians(10),fast.mach,fast.pressurePa,false);
  expect(reversion).toEqual(hornetFlaps(0,radians(10),fast.mach,fast.pressurePa,false));
  expect(reversion.trailing).toBeGreaterThan(10);
});

it("changes forces with actuator motion and never applies the landing increment twice", () => {
  const state:WingState = {};
  const clean = wing(state,0,145,8.1);
  expect(clean.clZero).toBeCloseTo(hornet.aero.clZero,12);
  expect(state.flapFraction).toBeGreaterThan(.2);
  expect(state.aileronDroopRad).toBe(0);
  const previous = {...state};
  expect(wing(state,1,145,8.1,0)).toEqual(clean);
  const moving = wing(state,1,145,8.1,FLIGHT_DT);
  expect((state.flapFraction!-previous.flapFraction!)*45).toBeCloseTo(18*FLIGHT_DT,9);
  expect(degrees(state.leadingEdgeRad!-previous.leadingEdgeRad!)).toBeCloseTo(18*FLIGHT_DT,9);
  expect(degrees(state.aileronDroopRad!)).toBeCloseTo(100*FLIGHT_DT,9);
  expect(moving.cmZero).not.toBeCloseTo(clean.cmZero,6);
  expect(moving.clZero).toBeGreaterThan(clean.clZero);
  const full = wing(state,1,145,8.1,4);
  expect(full.clZero).toBeCloseTo(hornet.aero.highLift!.clZero,12);
});

it("leaves the Hornet switch alone when the gear cycles and accepts one detent per touch", () => {
  const f = createFreeFlight("fa18c",[],undefined,"airborne");
  const jet = f.aircraft[0]!;
  const input = new PilotInput();
  for (const expected of [0,2/3,1,0]) {
    if (expected || jet.flcs.flapSetting) input.cycleFlaps();
    for (let i=0;i<24;i++) stepSortie(f,input.sample(FLIGHT_DT),{gear:i===0,brake:false});
    expect(jet.flcs.flapSetting).toBe(expected);
    expect(jet.flcs.flapMode).toBe("AUTO");
  }
});
