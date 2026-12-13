import { expect, it } from "vitest";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { aeroAtFlow, pitchAtFlow, coefficients } from "../src/sim/aero";
import { atmosphere, GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { commandedPower, engineOutput, stepEngine, throttleForPower, type EngineState } from "../src/sim/engine";
import { combatMass, specificExcessPower } from "../src/sim/performance";
import { trimFlight } from "../src/sim/trim";

function initial(power: number, fuelKg = 100): EngineState {
  return { power, fuelKg, fuelFlowKgS:0, afterburner:power>1.02, thrustN:0 };
}

it.each(AIRFRAME_IDS)("%s keeps throttle, spool and initial conditions consistent across the dry/wet transition", id => {
  const e = airframe(id).engine;
  for (let i = 0; i <= 200; i++) {
    const power = i/100;
    expect(commandedPower(throttleForPower(power,e),e)).toBeCloseTo(power,13);
  }
  for (const [start,throttle] of [[0,1],[2,0],[1,1],[1,0],[0,.5],[2,.85]] as const) {
    const one = initial(start);
    stepEngine(one,throttle,2000,.3,2,e);
    for (const hz of [30,120,240]) {
      const many = initial(start);
      for (let i=0;i<2*hz;i++) stepEngine(many,throttle,2000,.3,1/hz,e);
      expect(many.power).toBeCloseTo(one.power,11);
      expect(many.thrustN/one.thrustN).toBeCloseTo(1,11);
    }
  }
});

it.each(AIRFRAME_IDS)("%s matches both fuel ratings and interpolates partial afterburner flow", id => {
  const e = airframe(id).engine;
  for (const [height,mach] of [[0,0],[6000,.85],[10000,1.4]] as const) {
    const dry = engineOutput(1,height,mach,e);
    const full = engineOutput(2,height,mach,e);
    const dryFlow = dry.thrustN / e.installationEfficiency * e.tsfcMilitary;
    const fullFlow = full.thrustN / e.installationEfficiency * e.tsfcAfterburner;
    expect(dry.fuelFlowKgS).toBeCloseTo(dryFlow,11);
    expect(full.fuelFlowKgS).toBeCloseTo(fullFlow,11);
    expect(fullFlow).toBeGreaterThan(dryFlow);
    const partial = engineOutput(1.3,height,mach,e);
    expect(partial.fuelFlowKgS).toBeCloseTo(.7*dryFlow + .3*fullFlow,11);
  }
});

it("reconstructs the two static J-10A fuel ratings in kg per kgf-hour", () => {
  const engine = airframe("j10a").engine;
  for (const [power,kgf,tsfc] of [[1,7770,.75],[2,12500,1.92]] as const) {
    const output = engineOutput(power,0,0,engine);
    const uninstalledKgf = output.thrustN / (engine.installationEfficiency * GRAVITY_MPS2);
    expect(uninstalledKgf).toBeCloseTo(kgf,2);
    expect(output.fuelFlowKgS * 3600 / uninstalledKgf).toBeCloseTo(tsfc,6);
  }
});

it.each(AIRFRAME_IDS)("%s consumes fuel at idle and limits the last impulse to the fuel actually available", id => {
  const e = airframe(id).engine;
  const idle = initial(0);
  stepEngine(idle,0,0,0,1,e);
  expect(idle.thrustN).toBeGreaterThan(0);
  expect(idle.fuelKg).toBeLessThan(100);
  expect(idle.fuelFlowKgS).toBeCloseTo(idle.thrustN/e.installationEfficiency*e.tsfcMilitary,12);
  const full = engineOutput(2,1500,.75,e);
  const leak = .8;
  const last = initial(2,(full.fuelFlowKgS+leak)*.25);
  stepEngine(last,1,1500,.75,1,e,1,leak);
  expect(last.fuelKg).toBe(0);
  expect(last.thrustN/full.thrustN).toBeCloseTo(.25,12);
  expect(last.fuelFlowKgS/full.fuelFlowKgS).toBeCloseTo(.25,12);
  expect(last.afterburner).toBe(false);
  stepEngine(last,1,1500,.75,1,e);
  expect(last.power).toBeLessThan(2);
  expect(last).toMatchObject({ thrustN:0, afterburner:false, fuelFlowKgS:0, fuelKg:0 });
});

it.each(AIRFRAME_IDS)("%s balances two force components and the pitch moment through the cruise envelope", id => {
  const frame = airframe(id);
  const mass = combatMass(frame);
  for (const [h,speed,path] of [[0,135,0],[1500,200,-.03],[6000,250,.04],[9000,280,0]] as const) {
    const gearDrag = .25;
    const solution = trimFlight(h,speed,mass,frame,{ pathRad:path, dragAreaM2:gearDrag });
    expect(solution.feasible).toBe(true);
    const { alphaRad:a, output:{thrustN:t}, surfaces } = solution;
    const air = atmosphere(h);
    const q = .5 * air.densityKgM3 * speed**2;
    const {cl,cd} = coefficients(a,0,speed/air.speedOfSoundMps,1000,frame.aero,frame.geometry.wingSpanM);
    const weight = mass*GRAVITY_MPS2;
    expect(t*Math.cos(a) - q*(frame.geometry.wingAreaM2*cd + gearDrag) - weight*Math.sin(path)).toBeCloseTo(0,5);
    expect(t*Math.sin(a) + q*frame.geometry.wingAreaM2*cl - weight*Math.cos(path)).toBeCloseTo(0,5);
    const local = pitchAtFlow(aeroAtFlow(frame.aero,a,0,speed/air.speedOfSoundMps),speed/air.speedOfSoundMps,air.pressurePa);
    expect(local.cmZero + local.cmAlpha*a + local.cmPitchCommand*surfaces.pitch).toBeCloseTo(0,10);
    expect(Math.abs(solution.pitchErrorNm)).toBeLessThan(1e-7);
    expect(specificExcessPower(h,speed,1,mass,true,frame)).toBeGreaterThan(0);
  }
});

it.each(AIRFRAME_IDS)("%s reports infeasible trim at the lift, thrust and control limits", id => {
  const frame = airframe(id);
  const mass = combatMass(frame);
  for (const result of [trimFlight(0,30,mass,frame),
    trimFlight(10_000,120,mass,frame,{pathRad:.8}),
    trimFlight(1000,200,mass,frame,{pathRad:-.6})]) {
    expect(result.feasible).toBe(false);
    expect(result.forceErrorN).toBeGreaterThan(1e3);
    expect(result.throttle).toBeGreaterThanOrEqual(0);
    expect(result.throttle).toBeLessThanOrEqual(1);
  }
  const stuck = { ...frame, aero:{ ...frame.aero, cmPitchCommand:.00001, cmZero:.8 } };
  const result = trimFlight(1500,180,mass,stuck);
  expect(Math.abs(result.pitchErrorNm)).toBeGreaterThan(1e3);
  expect(result.feasible).toBe(false);
});
