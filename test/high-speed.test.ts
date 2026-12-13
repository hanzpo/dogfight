import { Vector3 } from "three";
import { expect, it } from "vitest";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { createAircraft } from "../src/sim/aircraft";
import { alphaForLiftCoefficient, coefficients, configuredAero } from "../src/sim/aero";
import { atmosphere } from "../src/sim/atmosphere";
import { FLIGHT_DT } from "../src/sim/config";
import { engineOutput } from "../src/sim/engine";
import { stepAircraft } from "../src/sim/flight-model";
import { combatMass, maximumLevelSpeed, specificExcessPower } from "../src/sim/performance";
import { startInFlight } from "../src/sim/trim";

it("keeps each flight table ordered and complete", () => {
  function ascending(axis: readonly number[]) {
    expect(axis.length).toBeGreaterThan(1);
    expect(axis.every((v,i) => Number.isFinite(v) && (!i || v > axis[i-1]!))).toBe(true);
  }
  for (const id of AIRFRAME_IDS) {
    const { engine, aero } = airframe(id);
    for (const map of [engine.military, engine.maximum]) {
      if (!map) continue;
      expect(map.blendFromMach).toBeLessThan(map.fullFromMach);
      ascending(map.levels.map(row => -row.pressurePa));
      for (const row of map.levels) {
        ascending(row.mach);
        expect(row.ratio).toHaveLength(row.mach.length);
        expect(row.ratio.every(x => Number.isFinite(x) && x > 0)).toBe(true);
      }
    }
    const polar = aero.dragPolar;
    if (!polar) continue;
    ascending(polar.mach);
    ascending(polar.clSquared);
    expect(polar.clSquared[0]).toBe(0);
    expect(polar.cd).toHaveLength(polar.clSquared.length);
    expect(polar.cd[0]![0]).toBe(aero.cd0);
    for (const row of polar.cd) expect(row).toHaveLength(polar.mach.length);
    polar.mach.forEach((_,j) => ascending(polar.cd.map(row => row[j]!)));
  }
});

it("reproduces F-15 flight-test points and keeps gear drag additive", () => {
  const { engine, aero } = airframe("f15c");
  // Independent F100 net thrust at 40 kft, Ray et al. fig. 11. The game
  // uses an EMD proxy, so allow 10% for the two installations and graph reads.
  for (const [mach,klbf] of [[.8,6.2],[1.4,12.2],[1.8,17.2],[2,18.9],[2.2,22.4]] as const) {
    const perEngine = engineOutput(2,40_000*.3048,mach,engine).thrustN / (2*4_448.22);
    expect(Math.abs(perEngine/klbf-1)).toBeLessThan(.10);
  }
  // NASA TM-86042 fig. 2, between two Mach samples at CL = .2.
  const alpha = alphaForLiftCoefficient(.2,aero);
  const clean = coefficients(alpha,0,1.3,1000,aero);
  const gear = coefficients(alpha,0,1.3,1000,configuredAero(aero,1,0));
  expect(clean.cd).toBeCloseTo(.052,3);
  expect(gear.cd-clean.cd).toBeCloseTo(aero.gearCd,12);
});

it("finds the Eagle high-speed equilibrium and holds it in the flight loop", () => {
  const plane = airframe("f15c");
  const altitude = 40_000 * .3048;
  const speed = maximumLevelSpeed(altitude,plane);
  const mach = speed / atmosphere(altitude).speedOfSoundMps;
  expect(mach).toBeGreaterThan(2.35);
  expect(mach).toBeLessThan(2.6);
  const excess = (v:number) => specificExcessPower(altitude,v,1,combatMass(plane),true,plane);
  expect(excess(speed-1)).toBeGreaterThan(0);
  expect(excess(speed+1)).toBeLessThan(0);
  const jet = createAircraft({id:"test", team:"blue", position:new Vector3(0,altitude,0), headingDeg:0},plane.id);
  const trim = startInFlight(jet,speed);
  expect(trim.feasible).toBe(true);
  expect(trim.throttle).toBeCloseTo(1,5);
  const air = {groundHeightM:0,weightOnWheels:false,dragAreaM2:0};
  for (let i=0; i<15/FLIGHT_DT; i++) stepAircraft(jet,FLIGHT_DT,air);
  expect(Math.abs(jet.velocity.length()-speed)).toBeLessThan(.5);
  expect(Math.abs(jet.position.y-altitude)).toBeLessThan(2);
});
