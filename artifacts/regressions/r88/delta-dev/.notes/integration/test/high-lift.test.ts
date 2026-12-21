import { Vector3 } from "three";
import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airframe } from "../src/sim/airframes";
import { createAircraft } from "../src/sim/aircraft";
import { alphaForLiftCoefficient, coefficients, configuredAero, flapTarget, liftCoefficient } from "../src/sim/aero";
import { FLIGHT_DT } from "../src/sim/config";
import { SEA_LEVEL_DENSITY } from "../src/sim/atmosphere";
import { stepAircraft } from "../src/sim/flight-model";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { startInFlight } from "../src/sim/trim";

const mig = airframe("mig29a");

it("fits the MiG-29 clean and approach data without counting gear drag twice", () => {
  const clean = mig.aero;
  // Practical Aerodynamics, figs. 2.2 and 8.3. Chart-reading tolerance ≈ .02.
  for (const [alpha,cl] of [[0,.06],[4,.35],[8,.61],[10,.735],[12,.85],[16,1.065],[20,1.25],[24,1.43]] as const) {
    expect(Math.abs(liftCoefficient(radians(alpha),clean)-cl)).toBeLessThan(.02);
  }
  const deployed = configuredAero(clean,1,1);
  const span = mig.geometry.wingSpanM;
  const overField = (angle:number,h:number) => coefficients(radians(angle),0,.25,h,deployed,span);
  expect(overField(12,2.4).cl).toBeCloseTo(1.05,2);
  expect(overField(12,2.4).groundCm).toBeLessThan(0);
  expect(overField(12,span).groundCm).toBe(0);
  expect(overField(8,2.4).cl - overField(8,span).cl).toBeCloseTo(.09,2);
  const angle = degrees(alphaForLiftCoefficient(.8,deployed));
  expect(overField(angle,span).cd).toBeCloseTo(.155,2);
  expect(overField(angle,span).cd - coefficients(radians(angle),0,.25,span,configuredAero(clean,0,1),span).cd)
    .toBeCloseTo(.030,10);
  // Retraction requires 2–3° more incidence for the same low-speed lift.
  const shift = degrees(alphaForLiftCoefficient(overField(4,span).cl,clean)) - 4;
  expect(shift).toBeGreaterThan(2);
  expect(shift).toBeLessThan(3);
});

it("lets pressure and a separate actuator constrain the MiG flaps with the gear still down", () => {
  const speed = (kmh:number) => .5 * SEA_LEVEL_DENSITY * (kmh/3.6)**2;
  expect(flapTarget(mig.aero,1,speed(400))).toBe(1);
  // Figure 8.2, full extension versus equivalent speed.
  for (const [kmh,angle] of [[460,25],[500,21],[540,18.3],[580,16.4],[620,15]] as const) {
    expect(Math.abs(25*flapTarget(mig.aero,1,speed(kmh))-angle)).toBeLessThan(.7);
  }
  const state = createFreeFlight("mig29a",[],undefined,"final");
  const jet = state.aircraft[0]!;
  const s = state.sortie;
  expect(jet.flcs.flapFraction).toBe(1);
  const move = (command:number) => {
    s.flapCommand = command;
    for (let i=0;i<60;i++) stepSortie(state,jet.controls,{gear:false,brake:false});
  };
  move(0);
  expect(jet.flcs.flapFraction).toBeCloseTo(1-.5/mig.aero.highLift!.strokeS,9);
  move(1);
  expect(jet.flcs.flapFraction).toBeCloseTo(1,9);
  expect(s.gearDown).toBe(true);
});

it("trims both forces and the passive ground moment with the same model used on the next tick", () => {
  for (const v of [70,75,85,95,105]) {
    const jet = createAircraft({id:"probe",team:"blue",headingDeg:0,position:new Vector3(0,120,0)},"mig29a");
    const config = {gearFraction:1,flapCommand:1,heightAboveGroundM:2.8};
    const env = {...config,groundHeightM:120-2.8,weightOnWheels:false};
    const trim = startInFlight(jet,v,config);
    expect(trim.feasible).toBe(true);
    expect(Math.abs(trim.pitchErrorNm)).toBeLessThan(1e-6);
    stepAircraft(jet,FLIGHT_DT,env);
    expect(jet.angularVelocity.length()).toBeLessThan(1e-10);
    expect(jet.acceleration.length()).toBeLessThan(1e-5);
    for (let i=1;i<480;i++) stepAircraft(jet,FLIGHT_DT,env);
    expect(Math.abs(jet.position.y-120)).toBeLessThan(.05);
  }
});
