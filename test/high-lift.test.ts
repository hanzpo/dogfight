import { Vector3 } from "three";
import { expect, it } from "vitest";
import { clamp, degrees, radians } from "../src/math";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { createAircraft } from "../src/sim/aircraft";
import { alphaForLiftCoefficient, coefficients, configuredAero, liftCoefficient } from "../src/sim/aero";
import { flapTarget } from "../src/sim/high-lift";
import { FLIGHT_DT } from "../src/sim/config";
import { atmosphere, pressureAtKeas, SEA_LEVEL_DENSITY } from "../src/sim/atmosphere";
import { bodyAxes, stepAircraft } from "../src/sim/flight-model";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { PilotInput } from "../src/ui/input/pilot-input";
import { flapLabel } from "../src/ui/flightInstruments";
import { approachSpeed, startInFlight } from "../src/sim/trim";
import { flaperonFraction } from "../src/sim/viper";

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
  const flap = mig.aero.highLift!;
  if (flap.schedule) throw new Error("Expected passive actuator");
  const speed = (kmh:number) => .5 * SEA_LEVEL_DENSITY * (kmh/3.6)**2;
  expect(flapTarget(flap,1,speed(400))).toBe(1);
  // Figure 8.2, full extension versus equivalent speed.
  for (const [kmh,angle] of [[460,25],[500,21],[540,18.3],[580,16.4],[620,15]] as const) {
    expect(Math.abs(25*flapTarget(flap,1,speed(kmh))-angle)).toBeLessThan(.7);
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

it("follows the F-16 scheduled lift data and estimated approach speeds at four weights", () => {
  const frame = airframe("f16c");
  for (const [alpha,cl] of [[0,.097],[5,.406],[10,.754],[11,.824],[13,.964],[15,1.102],[20,1.376]] as const) {
    expect(Math.abs(liftCoefficient(radians(alpha),frame.aero)-cl)).toBeLessThan(.023);
  }
  const config = {gearFraction:1,flapCommand:1,pathRad:radians(-3)};
  // GR1F-16CJ-1-1, figure B7-1, F110-GE-129. Figure uses 13° AOA.
  for (const [lb,knots] of [[20000,136],[24000,149],[27000,158],[30000,167]] as const) {
    const v = approachSpeed(0,lb*.45359237,frame,radians(13),config);
    expect(Math.abs(v*3600/1852-knots)).toBeLessThan(1);
  }
  expect(flaperonFraction(true,305)).toBeCloseTo(.5,8);
});

it("matches the Hornet flight-test approach chart at 8.1 degrees with HALF and FULL selected", () => {
  const frame = airframe("fa18c");
  // A1-F18AC-NFM-500, p. 58. 25% MAC, standard day, gear down.
  for (const [lb,full,half] of [[24000,117,126],[30000,130,141],[33000,137,148],[39000,149,161]] as const) {
    for (const [flapCommand,knots] of [[1,full],[2/3,half]] as const) {
      const config = {gearFraction:1,flapCommand,pathRad:radians(-3)};
      const v = approachSpeed(0,lb*.45359237,frame,radians(8.1),config);
      expect(Math.abs(v*3600/1852-knots)).toBeLessThan(1);
    }
  }
});

it.each(AIRFRAME_IDS)("%s keeps keyboard flap selection independent of gear and respects travel time", id => {
  const frame = airframe(id);
  const flap = frame.aero.highLift;
  // The F-16 and F-5E switches have their own tests.
  if (flap?.schedule === "viper" || flap?.schedule === "tiger") return;
  const f = createFreeFlight(id);
  const jet = f.aircraft[0]!;
  const input = new PilotInput();
  input.reset(0);
  const press = (code:string) => {
    input.setKey(code,true);
    input.setKey(code,false);
    const command = input.sample(FLIGHT_DT);
    // Repeat one packet across several steps, as in online play.
    for (let i=0;i<5;i++) stepSortie(f,command,{gear:false,brake:true});
    return jet.flcs.flapSetting;
  };
  const settle = () => {
    for (let i=0;i<=Math.ceil((flap?.strokeS ?? 0)/FLIGHT_DT);i++)
      stepSortie(f,input.sample(FLIGHT_DT),{gear:false,brake:true});
    return jet.flcs.flapFraction;
  };
  if (!flap) {
    expect(press("KeyF")).toBeUndefined();
    expect(settle() ?? 0).toBe(0);
    return;
  }
  const takeoff = flap.intermediate ?? 1;
  expect(jet.flcs.flapFraction).toBe(takeoff);
  expect(press("KeyR")).toBe(0);
  expect(jet.flcs.flapFraction).toBeCloseTo(takeoff-5*FLIGHT_DT/flap.strokeS,9);
  expect(settle()).toBeCloseTo(0,8);
  expect(flapLabel(jet.flcs,flap.travelRad)).toBe(flap.schedule === "hornet" ? "FLP AUTO" : "");
  expect(press("KeyF")).toBe(takeoff);
  expect(settle()).toBeCloseTo(takeoff,9);
  if (flap.intermediate) {
    expect(flapLabel(jet.flcs,flap.travelRad)).toBe("FLP HALF");
    expect(press("KeyF")).toBe(1);
    expect(flapLabel(jet.flcs,flap.travelRad)).toBe("FLP FULL");
    expect(settle()).toBeCloseTo(1,9);
    expect(press("KeyR")).toBe(flap.intermediate);
  }
  expect(f.sortie.gearDown).toBe(true);
  expect(f.finished).toBe(false);
  const deployed = configuredAero(frame.aero,0,takeoff);
  expect(liftCoefficient(0,deployed)).toBeGreaterThan(liftCoefficient(0,frame.aero));
  if (!flap.schedule) expect(flapTarget(flap,1,2*flap.fullThroughPa)).toBeLessThan(1);
});

it("recovers the Eagle's measured sink-rate trends, with the same moments in trim and free flight", () => {
  const frame = airframe("f15c");
  const span = frame.geometry.wingSpanM;
  for (const flaps of [0,1]) {
    const aero = configuredAero(frame.aero,1,flaps);
    const angle = radians(10);
    const field = (h:number,sinkFps:number) => coefficients(angle,0,.22,h,aero,span,sinkFps*.3048);
    const free = field(2*span,0);
    // NASA F-15 dynamic ground effects, figure 11 and equations 10–13.
    for (const [sink,lift,drag] of [[1,.12,.03],[4,.06,.015],[6.5,.04667,.0025]] as const) {
      const contact = field(2.55,sink);
      expect(contact.cl-free.cl).toBeCloseTo(lift,4);
      expect(contact.cd-free.cd).toBeCloseTo(drag,5);
      expect(contact.groundCm).toBeCloseTo((flaps ? -.06 : -.035)/(1+sink),6);
    }
    expect(field(2*span,6)).toEqual(free);
    expect(field(2.55,12)).toEqual(field(2.55,6.5));
    const jet = createAircraft({id:"sink",team:"blue",headingDeg:0,position:new Vector3(0,120,0)},"f15c");
    const config = {gearFraction:1,flapCommand:flaps,heightAboveGroundM:4,pathRad:radians(-1)};
    const trim = startInFlight(jet,flaps ? 78 : 88,config);
    expect(trim.feasible).toBe(true);
    stepAircraft(jet,FLIGHT_DT,{...config,weightOnWheels:false,groundHeightM:116});
    expect(jet.angularVelocity.length()).toBeLessThan(1e-10);
    expect(jet.acceleration.length()).toBeLessThan(1e-5);
  }
});

it("rotates the F-16 near the 10° liftoff curve at different weights and power settings", () => {
  // B2-2 chart speeds at the starting weights, rounded to a knot.
  // This pilot uses the stick to aim for ten degrees. Wheel contact
  // alone determines when the run ends.
  for (const [fuel,knots] of [[20,134],[60,143],[100,153]] as const) for (const throttle of [.85,1]) {
    const f = createFreeFlight("f16c",[],{preset:"clean",fuel});
    const jet = f.aircraft[0]!;
    const eas = () => jet.velocity.length()*3600/1852 * Math.sqrt(atmosphere(jet.position.y).densityKgM3/SEA_LEVEL_DENSITY);
    const attitude = () => degrees(Math.asin(bodyAxes(jet.orientation).nose.y));
    const rotateAt = knots - (throttle === 1 ? 15 : 10);
    while (f.time < 32 && f.sortie.weightOnWheels && !f.finished) {
      const pitch = eas() < rotateAt ? 0 : clamp(.12*(10-attitude())-.01*degrees(jet.angularVelocity.y),0,1);
      stepSortie(f,{...jet.controls,throttle,pitch},{brake:false,gear:false});
    }
    expect(f.sortie.phase).toBe("flight");
    expect(Math.abs(attitude()-10)).toBeLessThan(1);
    expect(Math.abs(eas()-knots)).toBeLessThan(3);
  }
});
