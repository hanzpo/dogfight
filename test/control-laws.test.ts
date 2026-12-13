import assert from "node:assert/strict";
import { Euler, Vector3 } from "three";
import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { createAircraft } from "../src/sim/aircraft";
import { AIRFRAME_IDS, airframe, type AirframeId } from "../src/sim/airframes";
import { liftCoefficient } from "../src/sim/aero";
import { atmosphere, GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { startInFlight, trimFlight } from "../src/sim/trim";
import { FLIGHT_DT } from "../src/sim/config";
import { controlLaws, createFlcsState, driveAxis, pitchDemand, stepActuators, stepFlcs, type FlcsInputs } from "../src/sim/flcs";
import { stepAircraft } from "../src/sim/flight-model";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";

const sensors: FlcsInputs = {
  pitchStick:0, rollStick:0, yawPedal:0,
  p:0, q:0, r:0, alphaRad:radians(6), betaRad:0,
  loadFactor:1, massKg:11000, thrustN:0, incidenceHoldRateRadS:0, pitchCouplingNm:0,
  trueAirspeedMps:175, dynamicPressurePa:15000,
};

it.each(AIRFRAME_IDS)("%s load law retains signed control throughout the pressure range", id => {
  const frame = airframe(id);
  for (const ratio of [0,.0001,.2,.4,.6,.8,1,1.5,2,3,4,5,8,12,20,50]) {
    let previous = -Infinity;
    for (let i=-100; i<=100; i++) {
      const {goalG,alpha} = pitchDemand(i/100,ratio,frame);
      assert(alpha > previous, id+" loses a stick interval at ratio "+ratio+" step "+i);
      assert(goalG <= frame.flcs.maxLoadFactor+1e-10 && goalG >= frame.flcs.minLoadFactor-1e-10);
      assert(alpha <= frame.flcs.alphaLimitRad + 5e-9);
      assert(alpha >= -frame.flcs.alphaLimitRad * frame.flcs.negativeAlphaLimitFraction - 5e-9);
      previous = alpha;
    }
  }
});

it("inverts signed load including thrust and keeps incidence inside the stops", () => {
  for (const id of AIRFRAME_IDS) {
    const frame = airframe(id);
    for (const lift of [0, .5, 2, 5, 12, 35]) {
      for (const thrust of [.15, 1.1]) {
        let previous = -Infinity;
        for (const stick of [-1,-.7,-.25,0,.25,.7,1]) {
          const { alpha, goalG } = pitchDemand(stick,lift,frame,undefined,thrust);
          const actual = lift*liftCoefficient(alpha,frame.aero) + thrust*Math.sin(alpha);
          assert(Math.abs(actual-goalG) < 5e-7, id+" missed the load command");
          assert(alpha > previous && alpha <= frame.flcs.alphaLimitRad + 5e-9);
          assert(alpha >= -frame.flcs.alphaLimitRad * frame.flcs.negativeAlphaLimitFraction - 5e-9);
          previous = alpha;
        }
      }
    }
  }
});

const clearAir = {groundHeightM:0,weightOnWheels:false,dragAreaM2:0};

function slowFlight(id: AirframeId, weightOverDynamicLift: number) {
  const height = 1600;
  const jet = createAircraft({id:"probe",team:"blue",headingDeg:0,position:new Vector3(0,height,0)},id);
  const area = airframe(id).geometry.wingAreaM2;
  const speed = Math.sqrt(2*jet.massKg*GRAVITY_MPS2/(atmosphere(height).densityKgM3*area*weightOverDynamicLift));
  const trim = startInFlight(jet,speed);
  expect(trim.feasible).toBe(true);
  return {jet,trim};
}

it("keeps the integrator at trim when body load differs from the one-g lift-axis demand", () => {
  for (const id of AIRFRAME_IDS) {
    const axis = airframe(id).flcs.pitchControl;
    if (axis.type === "linkage" && (!axis.servoTravel || axis.damperOnly)) continue;
    const {jet,trim} = slowFlight(id,.4);
    const integral = jet.flcs.alphaIntegralRad;
    stepAircraft(jet,FLIGHT_DT,clearAir);
    expect(jet.loadFactor,id).toBeCloseTo(Math.cos(trim.alphaRad),5);
    expect(jet.flcs.commandedG,id).toBeCloseTo(1,12);
    expect(jet.flcs.alphaIntegralRad,id).toBeCloseTo(integral,12);
  }
});

it.each(AIRFRAME_IDS)("%s retains a feasible low-speed trim after the load integrator unwinds", id => {
  const {jet,trim} = slowFlight(id,1.35);
  let drift = 0;
  for (let tick=0; tick<4/FLIGHT_DT; tick++) {
    stepAircraft(jet,FLIGHT_DT,clearAir);
    drift = Math.max(drift,Math.abs(jet.velocity.y));
  }
  expect(drift).toBeLessThan(.05);
  expect(Math.abs(jet.aoaRad-trim.alphaRad)).toBeLessThan(radians(.05));
  jet.commandedControls.pitch = -.5;
  for (let tick=0; tick<.5/FLIGHT_DT; tick++) stepAircraft(jet,FLIGHT_DT,clearAir);
  expect(jet.angularVelocity.y).toBeLessThan(-radians(1));
});

function rotate(id: AirframeId, speed: number, pitch: number) {
  const flight = createFreeFlight(id);
  const jet = flight.aircraft[0]!;
  const power = {...jet.controls,throttle:1};
  const stick = {...power,pitch};
  const switches = {brake:false,gear:false};
  while (flight.sortie.weightOnWheels && flight.time < 30 && !flight.finished) {
    stepSortie(flight,jet.velocity.length()<speed ? power : stick,switches);
  }
  const rate = jet.angularVelocity.y;
  let rise = 0;
  for (let tick=0; tick<1/FLIGHT_DT && !flight.finished; tick++) {
    stepSortie(flight,stick,switches);
    if (tick < .1/FLIGHT_DT) rise = Math.max(rise,jet.angularVelocity.y-rate);
  }
  return {rise,rate,failure:flight.sortie.contactFailure,climb:jet.velocity.y};
}

it.each(AIRFRAME_IDS)("%s lifts off with a light pull without a step in pitch rate", id => {
  const lightPull = rotate(id,85,.14);
  expect(lightPull.failure).toBeUndefined();
  expect(lightPull.rate).toBeGreaterThan(0);
  expect(lightPull.rise).toBeLessThan(radians(2));
  expect(lightPull.climb).toBeGreaterThan(0);
});

it.each(["f15c","m2000c","jas39c","j10a"] as const)("%s leaves tail clearance to the pilot", id => {
  const moderate = rotate(id,55,.4);
  expect(moderate.failure).toBeUndefined();
  expect(moderate.climb).toBeGreaterThan(0);
  // The F-15B elevator sweep trims about 1° of incidence per degree of
  // stabilator, so even the full 26° lifts the F-15 off before the tail
  // reaches the runway at this speed.
  // https://apps.dtic.mil/sti/tr/pdf/ADA230462.pdf#page=48
  if (id === "f15c") expect(rotate(id,55,1).climb).toBeGreaterThan(0);
  else expect(rotate(id,55,1).failure).toBe("strike");
});

// The reference speeds have no published matching mass. Use representative
// weights as an independent check of the polar, without a spawn preset.
it.each([
  {id:"m2000c", mass:9396, speed:140*1852/3600, alpha:13},
  {id:"jas39c", mass:7760, speed:270/3.6, alpha:12},
] as const)("$id trims near its nominal approach incidence", ({id,mass,speed,alpha}) => {
  const trim = trimFlight(0,speed,mass,airframe(id),{pathRad:radians(-3),gearFraction:1});
  expect(trim.feasible).toBe(true);
  expect(Math.abs(degrees(trim.alphaRad)-alpha)).toBeLessThan(1);
});

it("matches MiG-29 roll trends without turning partial stick into a rate demand", () => {
  // Flight Model Principles fig. 6-5, approximate reference values. Average
  // the rate from 1 to 2 s so the check includes real slew, damping and yaw.
  function roll(altitude:number, mach:number, stick:number) {
    const jet = createAircraft({id:"probe",team:"blue",headingDeg:0,position:new Vector3(0,altitude,0)},"mig29a");
    startInFlight(jet,mach*atmosphere(altitude).speedOfSoundMps);
    jet.commandedControls.roll = stick;
    let rate = 0;
    for (let tick=0;tick<4/FLIGHT_DT;tick++) {
      if (tick === 2/FLIGHT_DT) jet.commandedControls.roll = 0;
      stepAircraft(jet,FLIGHT_DT,clearAir);
      if (tick >= 1/FLIGHT_DT && tick < 2/FLIGHT_DT) rate += degrees(jet.angularVelocity.x)*FLIGHT_DT;
    }
    expect(Math.abs(degrees(jet.angularVelocity.x))).toBeLessThan(10);
    return rate;
  }
  for (const [alt,mach,reference] of [[975,.4,105],[975,.75,161],[975,1.2,48],
    [5000,.5,80],[5000,.9,145],[5000,1.2,106]] as const) {
    const full = roll(alt,mach,1);
    expect(Math.abs(full-reference)).toBeLessThan(7);
    expect(Math.abs(roll(alt,mach,.1)-.1*full)).toBeLessThan(2);
    expect(roll(alt,mach,-1)).toBeCloseTo(-full,7);
  }
});

it("tracks the J-10A roll reference in both directions and arrests on release", () => {
  // Vayu IV/2020 gives 300°/s without a matching altitude or weight.
  // Exercise the complete actuator, inertia and damping model at high q.
  for (const sign of [-1,1]) {
    const jet = createAircraft({id:"roll",team:"blue",headingDeg:0,position:new Vector3(0,4500,0)},"j10a");
    expect(startInFlight(jet,300).feasible).toBe(true);
    let peakSlip = 0, roll = 0;
    for (let tick=0; tick<2/FLIGHT_DT; tick++) {
      const time = tick*FLIGHT_DT;
      jet.commandedControls.roll = time < 1 ? sign : 0;
      stepAircraft(jet,FLIGHT_DT,clearAir);
      if (time >= .5 && time < 1) roll += sign * jet.angularVelocity.x * FLIGHT_DT;
      peakSlip = Math.max(peakSlip,Math.abs(jet.sideslipRad));
    }
    expect(Math.abs(degrees(roll)/.5 - 300)).toBeLessThan(15);
    expect(peakSlip).toBeLessThan(radians(3));
    expect(Math.abs(jet.angularVelocity.x)).toBeLessThan(radians(3));
  }
});

it("keeps the J-10A pitch loop damped through rapid stick reversals at altitude", () => {
  const height = 16_500;
  const jet = createAircraft({id:"pulse",team:"blue",headingDeg:0,position:new Vector3(0,height,0)},
    "j10a",{fuelFraction:.2});
  expect(startInFlight(jet,1.7*atmosphere(height).speedOfSoundMps).feasible).toBe(true);
  jet.commandedControls.throttle = 1;
  const pulses = [1,-1,1,-1];
  let peak = 0, trough = 0;
  for (let tick=0; tick<4/FLIGHT_DT; tick++) {
    jet.commandedControls.pitch = pulses[Math.floor(tick*FLIGHT_DT/.5)] ?? 0;
    stepAircraft(jet,FLIGHT_DT,clearAir);
    peak = Math.max(peak,jet.loadFactor);
    trough = Math.min(trough,jet.loadFactor);
  }
  expect(peak).toBeGreaterThan(5);
  expect(trough).toBeLessThan(0);
  expect(trough).toBeGreaterThan(-4);
  expect(Math.abs(jet.loadFactor-1)).toBeLessThan(.1);
  expect(Math.abs(jet.angularVelocity.y)).toBeLessThan(radians(2));
});

it("MiG-29 reduces aileron throw with incidence and limits only the damper contribution", () => {
  const frame = airframe("mig29a");
  for (const [alpha,travel] of [[18,1],[21,.625],[24,.25],[28,.25]] as const) {
    const roll = controlLaws(createFlcsState(),{...sensors,alphaRad:radians(alpha),rollStick:1,
      dynamicPressurePa:0},FLIGHT_DT,frame).roll;
    expect(roll).toBeCloseTo(travel,9);
  }
  expect(driveAxis(frame.flcs.rollControl,1,0,10,0)).toBeCloseTo(-.25,10);
});

it("coordinates slow rolls in both directions and arrests them on stick release", () => {
  for (const id of AIRFRAME_IDS) {
    const {flcs,aero} = airframe(id);
    if (flcs.rollControl.type !== "command") continue;
    for (const direction of [-1,1]) {
      const {jet} = slowFlight(id,1.15);
      let peakSlip = 0, peakRoll = 0;
      for (let tick=0; tick<3/FLIGHT_DT; tick++) {
        jet.commandedControls.roll = tick<2/FLIGHT_DT ? direction : 0;
        stepAircraft(jet,FLIGHT_DT,clearAir);
        peakSlip = Math.max(peakSlip,Math.abs(jet.sideslipRad));
        peakRoll = Math.max(peakRoll,direction*jet.angularVelocity.x);
      }
      expect(peakRoll,id).toBeGreaterThan(radians(60));
      expect(peakSlip,id).toBeLessThan(.5*aero.betaDepartureRad);
      expect(Math.abs(jet.angularVelocity.x),id).toBeLessThan(radians(10));
    }
  }
});

it.each(AIRFRAME_IDS)("%s produces distinct measured pitch responses at 50 m/s", id => {
  let previous = -Infinity;
  for (const pitch of [-1,0,.1,.25,.5,.75,1]) {
    const jet = createNeutralMerge({...neutralMerge,startAltitudeM:2000,airframes:{"blue-1":id}}).aircraft[0]!;
    jet.velocity.set(0,0,50);
    jet.orientation.setFromEuler(new Euler(-radians(12),0,0));
    jet.commandedControls = {pitch,roll:0,yaw:0,throttle:.55,fire:false};
    for (let tick=0; tick<60; tick++) stepAircraft(jet,FLIGHT_DT);
    // At 50 m/s the F-15 stick asks the stabilator for more than its
    // 46°/s actuator can move in half a second from half aft stick.
    // https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=25
    const rateBound = id === "f15c" && pitch > .5;
    expect(jet.angularVelocity.y).toBeGreaterThan(previous + (rateBound ? -1e-9 : radians(.25)));
    expect(jet.velocity.y).toBeLessThan(0);
    previous = jet.angularVelocity.y;
  }
});

it.each(AIRFRAME_IDS)("%s actuator rates hold at every command reversal", id => {
  const s = airframe(id).surfaces;
  const state = {pitch:0,roll:0,yaw:0};
  for (const dt of [1/60,1/120,1/240]) {
    for (const v of [-1,1,.25,-4,4,0]) {
      const limit = Math.max(-1,Math.min(v,1));
      const lower = -(s.elevatorDownRad ?? s.elevatorMaxRad)/s.elevatorMaxRad;
      const target = {pitch:Math.max(lower,limit),roll:limit,yaw:limit};
      const start = {...state};
      for (let i = 0; i < 1/dt; i++) {
        const prev = {...state};
        stepActuators(state,{pitch:v,roll:v,yaw:v},dt,s);
        for (const [key,max,rate] of [
          ["pitch",s.elevatorMaxRad,s.elevatorRateRadS],
          ["roll",s.aileronMaxRad,s.aileronRateRadS],
          ["yaw",s.rudderMaxRad,s.rudderRateRadS],
        ] as const) {
          assert(Math.abs(state[key]-prev[key])*max <= rate*dt+1e-12);
          assert(Math.abs(state[key]-target[key]) <= Math.abs(prev[key]-target[key])+1e-12);
          assert(Math.abs(state[key]) <= 1);
        }
      }
      if (!s.actuatorLag) {
        expect(state).toEqual(target);
        continue;
      }
      // A held command must give the same response in one step as in
      // 60, 120 or 240 steps, including the switch from slew to lag.
      stepActuators(start,target,1,s);
      for (const key of ["pitch","roll","yaw"] as const) {
        expect(state[key]).toBeCloseTo(start[key],12);
      }
    }
  }
});

it("matches the Hornet small-signal response and the transition out of rate limiting", () => {
  const s = airframe("fa18c").surfaces;
  const small = {pitch:0,roll:0,yaw:0};
  stepActuators(small,{pitch:.01,roll:-.01,yaw:.01},.03,s);
  expect(small.pitch).toBeCloseTo(.01*(1-Math.exp(-30*.03)),12);
  expect(small.roll).toBeCloseTo(-.01*(1-Math.exp(-48*.03)),12);
  expect(small.yaw).toBeCloseTo(.01*(1-Math.exp(-40*.03)),12);
  // 24 degrees at 40 deg/s, then one time constant of exponential settling.
  const large = {pitch:0,roll:0,yaw:0};
  stepActuators(large,{pitch:1,roll:0,yaw:0},.6,s);
  expect(large.pitch * 24).toBeCloseTo(24 - 40/30/Math.E,12);
});

it("separates flight control memory from physical travel and schedules approach roll continuously", () => {
  const input = Object.freeze({...sensors,rollStick:.3});
  let previous = Infinity;
  for (let i=0; i<=100; i++) {
    const state = {...createFlcsState(), approachBlend:i/100};
    const command = controlLaws(state,{...input,gearFraction:i/100},FLIGHT_DT);
    expect(state).toMatchObject({pitch:0,roll:0,yaw:0});
    expect(command.roll).toBeLessThan(previous);
    expect(command.roll).toBeGreaterThan(0);
    previous = command.roll;
  }
});

it("unwinds stored pitch correction on wheels, at departure and below sustaining speed", () => {
  for (const overrides of [{weightOnWheels:true},{alphaRad:1.2},{dynamicPressurePa:950}]) {
    const state = createFlcsState();
    state.alphaIntegralRad = .04;
    for (let i=0; i<600; i++) stepFlcs(state,{...sensors,...overrides},FLIGHT_DT);
    expect(Math.abs(state.alphaIntegralRad)).toBeLessThan(.000002);
    expect(Math.abs(state.pitch)).toBeLessThanOrEqual(1);
  }
});

it("distinguishes fully commanded axes, direct damped linkages and limited series servos", () => {
  const viper = airframe("f16c").flcs;
  const eagle = airframe("f15c").flcs;
  const tiger = airframe("f5e").flcs;
  const flanker = airframe("su27s").flcs;
  expect(viper.pitchControl.type).toBe("command");
  expect(flanker.pitchControl.type).toBe("command");
  expect(flanker.rollControl.type).toBe("linkage");
  expect(tiger.pitchControl).toMatchObject({type:"linkage",servoTravel:0});
  expect(eagle.pitchControl.type).toBe("linkage");
  for (const stick of [-1,-.2,0,.2,1]) {
    const direct = (request:number) => driveAxis(tiger.pitchControl,request,stick,.02,15000);
    expect(direct(1)).toEqual(direct(-1));
    expect(driveAxis(viper.pitchControl,-.6,stick,.1,15000)).toBe(-.6);
  }
  const axis = eagle.pitchControl;
  assert(axis.type === "linkage" && axis.servoTravel > 0 && axis.servoTravel < 1);
  for (const stick of [-1,-.2,0,.2,1]) for (const pressure of [0,15000,40000]) {
    const lever = driveAxis({...axis,servoTravel:0},0,stick,.15,pressure);
    for (const target of [-1,-.2,.2,1]) {
      const result = driveAxis(axis,target,stick,.15,pressure);
      expect(Math.abs(result-lever)).toBeLessThanOrEqual(axis.servoTravel+1e-12);
    }
  }
});

it("reaches both physical stops from the F-5 trim without a wheel-dependent command", () => {
  const jet = airframe("f5e");
  const {surfaces} = jet;
  const state = createFlcsState(surfaces);
  const input = {...sensors,dynamicPressurePa:0};
  for (const pitchStick of [-1,-.5,0,.5,1]) {
    const demand = (weightOnWheels:boolean) =>
      controlLaws(state,{...input,pitchStick,weightOnWheels},FLIGHT_DT,jet).pitch;
    const angle = demand(false)*surfaces.elevatorMaxRad;
    expect(angle).toBeCloseTo(radians(1.5 + pitchStick*(pitchStick < 0 ? 7 : 15.5)),12);
    expect(demand(true)).toBe(demand(false));
  }
  expect(state.wheelBlend).toBeUndefined();
});

it("does not sneak an angle or g hold into the mechanically linked elevator", () => {
  const tiger = airframe("f5e");
  const command = (alphaRad: number, loadFactor: number) => {
    const state = createFlcsState();
    const inputs = {...sensors,alphaRad,loadFactor,pitchStick:.35};
    const out = controlLaws(state,inputs,FLIGHT_DT,tiger);
    expect(state.limiterActive).toBe(false);
    expect(state.alphaIntegralRad).toBe(0);
    return out.pitch;
  };
  expect(command(.6,4)).toBe(command(-.2,-1));
});

it.each(AIRFRAME_IDS)("%s converges in position, velocity, attitude and rates as the timestep decreases", id => {
  const traces = [60,120,240,480].map(hz => {
    const jet = createNeutralMerge({...neutralMerge,airframes:{"blue-1":id}}).aircraft[0]!;
    for (let i=0; i<3*hz; i++) {
      const t = (i+.5)/hz;
      jet.commandedControls = {
        pitch:.15*Math.sin(t*2), roll:.2*Math.sin(t*2.5), yaw:.025*Math.sin(t*4), throttle:.56, fire:false,
      };
      stepAircraft(jet,1/hz);
    }
    return jet;
  });
  const fine = traces.pop()!;
  let bounds = [.5,.2,.02,.03];
  for (const result of traces) {
    const errors = [
      result.position.distanceTo(fine.position), result.velocity.distanceTo(fine.velocity),
      result.orientation.angleTo(fine.orientation), result.angularVelocity.distanceTo(fine.angularVelocity),
    ];
    errors.forEach((value,i) => expect(value).toBeLessThan(bounds[i]!));
    bounds = errors.map(e => e*.6);
  }
});
