import { Vector3 } from "three";
import { expect, it } from "vitest";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { createAircraft } from "../src/sim/aircraft";
import { alphaForLiftCoefficient, coefficients, configuredAero } from "../src/sim/aero";
import { atmosphere, GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { FLIGHT_DT } from "../src/sim/config";
import { engineOutput } from "../src/sim/engine";
import { stepAircraft } from "../src/sim/flight-model";
import { combatMass, dragLowerBound, maximumLevelSpeed, specificExcessPower } from "../src/sim/performance";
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
    ascending(polar.mach);
    ascending(polar.clSquared);
    if (polar.linear) {
      expect(polar.linear).toHaveLength(polar.mach.length);
      expect(polar.linear.every(Number.isFinite)).toBe(true);
    }
    expect(polar.clSquared[0]).toBe(0);
    expect(polar.cd).toHaveLength(polar.clSquared.length);
    expect(polar.cd[0]![0]).toBe(aero.cd0);
    for (const row of polar.cd) expect(row).toHaveLength(polar.mach.length);
    polar.mach.forEach((_,j) => {
      ascending(polar.cd.map(row => row[j]!));
      expect(dragLowerBound(polar,j)).toBeGreaterThan(0);
    });
  }
});

it("runs out of level-flight performance in thin air on every aircraft", () => {
  for (const id of AIRFRAME_IDS) {
    const frame = airframe(id);
    // Above the last altitude row, thrust and pressure have the same
    // ratio at fixed Mach, including in each low-speed blend.
    const a = 19_000, b = 24_000;
    const ratio = atmosphere(b).pressurePa / atmosphere(a).pressurePa;
    for (const mach of [.3,.5,.85,1,1.6,2.5]) {
      for (const power of [1,1.5,2]) {
        const force = (h:number) => engineOutput(power,h,mach,frame.engine).thrustN;
        expect(force(b)/force(a)).toBeCloseTo(ratio,12);
      }
    }
    expect(maximumLevelSpeed(b,frame),id).toBe(0);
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

it("checks the MiG-29 against the three MAI thrust and drag pairs", () => {
  const { engine, aero } = airframe("mig29a");
  const alpha = alphaForLiftCoefficient(0,aero);
  // Tables 3.17–19. Net thrust (kgf) and drag at zero lift.
  for (const [height,mach,kgf,cd] of [
    [1_000, .8, 17_300, .024], [5_000, .9, 12_500, .026], [11_000, 1.5, 11_400, .048],
  ] as const) {
    const net = engineOutput(2,height,mach,engine).thrustN;
    expect(Math.abs(net/(kgf*GRAVITY_MPS2)-1)).toBeLessThan(.04);
    expect(coefficients(alpha,0,mach,1000,aero).cd).toBeCloseTo(cd,3);
  }
});

it("preserves AL-31 dry and augmented thrust ratios across installations", () => {
  for (const id of ["su27s","j10a"] as const) {
    const { engine } = airframe(id);
    const ratio = (p:number,h:number,m:number) =>
      engineOutput(p,h,m,engine).thrustN / engineOutput(p,0,0,engine).thrustN;
    // Sha, fig. 2.5 and Yu et al., fig. 2. The last point is a check
    // on extrapolation against CN115659520A table 1, beyond the last row.
    expect(ratio(1,11_000,1)).toBeCloseTo(.36,2);
    expect(ratio(1,11_000,1.5)).toBeCloseTo(.49,2);
    expect(ratio(1,15_000,2)).toBeCloseTo(.274,2);
    expect(Math.abs(ratio(2,20_000,1.5)/(19.1/122.4)-1)).toBeLessThan(.05);
  }
});

it("recovers the intermediate loads from the Mach .9 flight polars", () => {
  // TP-3414 fig. 25. Only the 1, 2 and 3 g points are tabulated in
  // the model. Check the intervening 1.5 and 2.5 g points separately.
  for (const [id,clMin,samples] of [
    ["f16c", .04, [[.303,.0319],[.505,.0530]]],
    ["fa18c", .05, [[.330,.0356],[.550,.0612]]],
  ] as const) {
    const { aero } = airframe(id);
    const drag = (cl:number) => coefficients(alphaForLiftCoefficient(cl,aero),0,.9,1000,aero).cd;
    expect(drag(clMin)).toBeLessThan(drag(0));
    expect(drag(clMin)).toBeLessThan(drag(-clMin));
    for (const [cl,cd] of samples) expect(Math.abs(drag(cl)/cd-1)).toBeLessThan(.04);
  }
});

it("checks relative F404 thrust against the separate area-pressure estimates", () => {
  // NASA TM-4140 table 2. With each installation's static thrust removed,
  // the weight-flow model should stay close to the other method.
  for (const id of ["fa18c","jas39c"] as const) {
    const {engine} = airframe(id);
    for (const [feet,mach,dry,full] of [
      [10_000,.4,7_337,11_813], [10_000,.8,7_957,14_299],
      [30_000,.9,4_553,8_145], [30_000,1.2,5_327,10_740],
      [40_000,.8,2_657,4_598], [40_000,1.6,4_214,9_683],
    ] as const) {
      const ratio = (p:number) => engineOutput(p,feet*.3048,mach,engine).thrustN / engineOutput(p,0,0,engine).thrustN;
      expect(Math.abs(ratio(1)*10_600/dry-1)).toBeLessThan(.05);
      expect(Math.abs(ratio(2)*16_000/full-1)).toBeLessThan(.08);
    }
  }
});

it("checks the Tiger power contours and the Mirage intake loss", () => {
  // Intermediate altitude and Mach readings that are absent from the tables.
  const tiger = airframe("f5e").engine;
  const reference = engineOutput(2,0,0,tiger).thrustN;
  for (const [mach,kn] of [[.8,8.69],[1,9.42],[1.2,10.26],[1.6,12.23]] as const) {
    const ratio = engineOutput(2,11_000,mach,tiger).thrustN / reference;
    expect(Math.abs(ratio*19.7/kn-1)).toBeLessThan(.04);
  }
  // Roux fig. 5.7, Mach 2 and 12 km. Pressure recovery is .925.
  const mirage = airframe("m2000c").engine;
  const ratio = (p:number) => engineOutput(p,12_000,2,mirage).thrustN / engineOutput(p,0,0,mirage).thrustN;
  expect(ratio(1)).toBeCloseTo(.925*42.35/61.14,6);
  expect(ratio(2)).toBeCloseTo(.925*98.75/95.52,6);
});

it.each([
  ["f16c", 40_000 * .3048, 1.85, 2.1],
  ["fa18c", 11_000, 1.68, 1.93],
  ["jas39c", 40_000 * .3048, 1.8, 2.1],
  ["f5e", 32_000 * .3048, 1.43, 1.65],
  ["m2000c", 12_000, 2.1, 2.4],
  ["f15c", 40_000 * .3048, 2.35, 2.6],
  ["mig29a", 11_000, 2.15, 2.48],
  ["su27s", 11_000, 2.15, 2.48],
  ["j10a", 11_000, 1.75, 2.2],
] as const)("%s holds its predicted high-speed equilibrium in the flight loop", (id,altitude,min,max) => {
  const plane = airframe(id);
  const speed = maximumLevelSpeed(altitude,plane);
  const mach = speed / atmosphere(altitude).speedOfSoundMps;
  expect(mach).toBeGreaterThan(min);
  expect(mach).toBeLessThan(max);
  const excess = (v:number) => specificExcessPower(altitude,v,1,combatMass(plane),true,plane);
  expect(excess(speed-1)).toBeGreaterThan(0);
  expect(excess(speed+1)).toBeLessThan(0);
  const jet = createAircraft({id:"test", team:"blue", position:new Vector3(0,altitude,0), headingDeg:0},plane.id);
  const trim = startInFlight(jet,speed);
  expect(trim.feasible).toBe(true);
  expect(trim.throttle).toBeCloseTo(1,5);
  const air = {groundHeightM:0,weightOnWheels:false,dragAreaM2:0};
  // The prediction is at the start mass. A mechanical linkage holds
  // incidence, so the fuel burnt at full afterburner would climb the jet.
  const fuel = jet.engine.fuelKg;
  for (let i=0; i<15/FLIGHT_DT; i++) {
    jet.engine.fuelKg = fuel;
    stepAircraft(jet,FLIGHT_DT,air);
  }
  expect(Math.abs(jet.velocity.length()-speed)).toBeLessThan(.5);
  expect(Math.abs(jet.position.y-altitude)).toBeLessThan(2);
});
