import { describe, expect, it } from "vitest";
import { BASE, groundAt, paved, RAMP, TOUCHDOWN } from "../src/sim/airfield";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { cloneFlight, logContact } from "../src/sim/flight-log";
import { recordStep, startTrack } from "../src/sim/flight-track";
import { clamp } from "../src/math";
import { airData } from "../src/sim/air-data";
import { coefficients, configuredAero } from "../src/sim/aero";
import { pitchDemand, pitchMinimum } from "../src/sim/flcs";
import { eagleRatio } from "../src/sim/eagle";
import { inertia } from "../src/sim/rigid-body";
import { GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { bodyAxes } from "../src/sim/flight-model";
import { CRUISE_HEIGHT, FINAL_DISTANCE, FINAL_SLOPE } from "../src/sim/flight-start";
import { GEAR_TICKS, SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, createSortie, editFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { PilotInput } from "../src/ui/input/pilot-input";
import { readSetup, setupFromSearch, setupToSearch, STARTS, toMatchSetup } from "../src/ui/setup";
import { snapshotFromMatch } from "../src/viewer";

const released = {gear:false,brake:false};
const coast = BASE.z - TOUCHDOWN;
const marker = {id:1, x:BASE.x, z:BASE.z-3500, kind:"Ring", height:500} as const;

describe("start position", () => {
  it.each(STARTS)("round trips $value and isolates other modes", ({value}) => {
    const setup = readSetup({mode:"free", start:value, aircraft:"jas39c", mission:{fuel:55}});
    const fromUrl = setupFromSearch(setupToSearch(setup));
    expect(fromUrl).toEqual(setup);
    expect(toMatchSetup(fromUrl).start).toBe(value);
    expect(toMatchSetup(readSetup({mode:"sortie",start:value})).start).toBe(value);
    for (const mode of ["training","airquake","quick","friend"]) {
      expect(toMatchSetup(readSetup({mode,start:value})).start).toBe("runway");
    }
    expect(setupFromSearch("?mode=free&start=garbage").start).toBe("runway");
    expect(readSetup({})).toMatchObject({mode:"free", start:"runway"});
  });

  it.each(AIRFRAME_IDS)("%s starts parked on the south stand, with the runway setup unchanged",id=>{
    const f=createFreeFlight(id,[marker],undefined,"ramp");
    const runway=createFreeFlight(id,[marker]);
    const parked=f.aircraft[0]!, straight=runway.aircraft[0]!;
    expect(parked.position.toArray()).toEqual([BASE.x+RAMP.x,straight.position.y,BASE.z+RAMP.z]);
    expect(bodyAxes(parked.orientation).nose.toArray()).toEqual([0,0,1]);
    expect(paved(parked.position.x,parked.position.z)).toBe(true);
    expect(parked.controls).toEqual(straight.controls);
    expect(parked.engine).toEqual(straight.engine);
    expect(parked.velocity.length()).toBe(0);
    const start=parked.position.clone();
    const c={...parked.controls};
    for (let i=0;i<5*SORTIE_HZ;i++) stepSortie(f,c,released);
    expect(f.sortie).toMatchObject({weightOnWheels:true,gearDown:true,phase:"departure",log:{landings:0}});
    expect(parked.position.distanceTo(start)).toBeLessThan(.025);
    expect(straight.position.x).toBe(BASE.x);
    expect(bodyAxes(straight.orientation).nose.z).toBe(-1);
  });

  it.each(AIRFRAME_IDS)("%s balances initial forces at all 81 selectable fuel levels for both air starts", id => {
    for (const start of ["airborne","final"] as const) {
      for (let fuel = 20; fuel <= 100; fuel++) {
        const flight = createFreeFlight(id,[marker],{preset:"clean",fuel},start);
        const jet = flight.aircraft[0]!;
        const landing = start === "final";
        expect(flight.sortie).toMatchObject({
          phase:"flight", gearDown:landing, gearTicks:landing ? GEAR_TICKS : 0, weightOnWheels:false,
          compression:[0,0,0], freeFlight:{home:landing}, focus:landing ? -1 : 0,
        });
        expect(jet.engine.fuelKg).toBeCloseTo(airframe(id).mass.internalFuelKg * fuel/100,9);
        expect(jet.position.x).toBe(BASE.x);
        expect(jet.position.z).toBe(landing ? coast - FINAL_DISTANCE : BASE.z);
        expect(jet.position.y).toBe(landing ? BASE.height + FINAL_SLOPE * FINAL_DISTANCE : CRUISE_HEIGHT);
        expect(jet.heightAboveGroundM).toBe(jet.position.y-groundAt(jet.position.x,jet.position.z));
        expect(bodyAxes(jet.orientation).nose.z * (landing ? 1 : -1)).toBeGreaterThan(.98);
        expect(jet.velocity.y/Math.abs(jet.velocity.z)).toBeCloseTo(landing ? -FINAL_SLOPE : 0,12);
        expect(jet.aoaRad).toBeLessThan(airframe(id).flcs.alphaLimitRad);
        const pilot = new PilotInput();
        pilot.reset(jet.controls.throttle);
        const command = pilot.sample(1/SORTIE_HZ);
        expect(command.throttle).toBeCloseTo(jet.controls.throttle,12);
        expect(command.throttle).toBeGreaterThan(0);
        expect(command.throttle).toBeLessThan(1);
        stepSortie(flight,command,released);
        // Fuel is consumed before the integrator divides by the new mass.
        expect(jet.acceleration.length(),start+" "+fuel).toBeLessThan(1e-5);
        expect(jet.angularVelocity.length()).toBeLessThan(1e-10);
      }
    }
  });

  it.each(AIRFRAME_IDS)("%s begins at a usable trim and responds freely to stick input", id => {
    for (const start of ["airborne","final"] as const) for (const fuel of [20,100]) {
      const f=createFreeFlight(id,[],{preset:"clean",fuel},start);
      const jet=f.aircraft[0]!;
      const neutral={...jet.controls};
      for (let i=0;i<30*SORTIE_HZ;i++) stepSortie(f,neutral,released);
      const expected = start === "airborne" ? CRUISE_HEIGHT : BASE.height+(coast-jet.position.z)*FINAL_SLOPE;
      expect(f.finished).toBe(false);
      expect(Math.abs(jet.position.y-expected)).toBeLessThan(start === "airborne" ? 3 : 13);
      expect(Math.abs(jet.position.x-BASE.x)).toBeLessThan(.001);
      for (let i=0;i<SORTIE_HZ*2;i++) stepSortie(f,{...neutral,roll:1},released);
      expect(Math.abs(jet.angularVelocity.x)).toBeGreaterThan(.5);
    }
  });
});

describe("free flight checkpoint", () => {
  it.each(AIRFRAME_IDS)("%s replays identical commands exactly, including a gear reversal, brakes and the map", id=>{
    for (const {value} of STARTS) {
      const f=createFreeFlight(id,[marker],undefined,value);
      const run=(flight:SortieState, ticks:number)=>{
        for (let i=0;i<ticks;i++) {
          const throttle = Math.min(1,flight.time*.1+.15);
          stepSortie(flight, {throttle,fire:false,roll:.03*Math.sin(flight.time),yaw:0,pitch:.01},
            {gear:flight.tick===30 || flight.tick===112, brake:flight.tick%53 < 17});
        }
      };
      run(f,68);
      const saved=cloneFlight(f);
      const snapshot=snapshotFromMatch(saved);
      expect(saved).toEqual(f);
      run(f,600);
      const replay=cloneFlight(saved);
      run(replay,600);
      expect(replay).toStrictEqual(f);
      expect(replay.time).toBe(668/SORTIE_HZ);
      expect(replay.finished).toBe(false);
      editFreeFlight(replay,[],true,false);
      replay.aircraft[0]!.damage.subsystems.engine = 0;
      expect(saved.aircraft[0]!.damage.subsystems.engine).toBe(1);
      expect(snapshotFromMatch(saved)).toEqual(snapshot);
      expect(saved.sortie.vehicles).toHaveLength(1);
      expect(f.sortie.vehicles).toHaveLength(1);
    }
  });
  it("refuses other modes and finished flights",()=>{
    expect(()=>cloneFlight(createSortie("f16c"))).toThrow();
    const f=createFreeFlight("su27s");
    f.finished=true;
    expect(()=>cloneFlight(f)).toThrow();
  });
});

it("logs contact once per landing, without overwriting it on wheel chatter or a bounce",()=>{
  const f=createFreeFlight("m2000c");
  const jet=f.aircraft[0]!;
  const s=f.sortie;
  logContact(f,0);
  expect(s.log.landings).toBe(0);
  for (const direction of [1,-1]) {
    s.weightOnWheels=false;
    jet.heightAboveGroundM=15;
    logContact(f,0);
    jet.position.x=BASE.x-6;
    jet.position.z=BASE.z-direction*TOUCHDOWN;
    jet.velocity.z=direction*88;
    s.weightOnWheels=true;
    logContact(f,2);
    const original=s.log.last!;
    expect(original).toMatchObject({sinkMps:2, runway:direction>0?"18":"36", fromThresholdM:280,rightOfCentreM:direction*6});
    for (let i=0;i<25;i++) {
      s.weightOnWheels=i%2===0;
      jet.heightAboveGroundM=2;
      logContact(f,.1);
    }
    expect(s.log.last).toBe(original);
  }
  expect(s.log.landings).toBe(2);
});


// The only feedback controller for this exercise lives in the test. Send
// normal stick and throttle samples at 20 Hz. Never write to aircraft state.
const approaches = AIRFRAME_IDS.flatMap(id => [20,60,100].map(fuel => ({id,fuel})));
it.each(approaches)("$id can land and brake from the final preset at $fuel% fuel", ({id,fuel})=>{
  const f = createFreeFlight(id,fuel === 20 ? [marker] : [],{preset:"clean",fuel},"final");
  const track = startTrack(f);
  const jet = f.aircraft[0]!;
  const {aero,flcs,geometry,mass,surfaces} = airframe(id);
  const targetSpeed = jet.velocity.length();
  let trim = jet.controls.throttle;
  let input = {...jet.controls};
  while (!f.finished && f.time < 150) {
    const speed = jet.velocity.length();
    const distance = BASE.z-TOUCHDOWN-jet.position.z;
    const height = jet.position.y-BASE.height;
    if (f.sortie.log.last && speed < .1) break;
    if (f.tick % 6 === 0) {
      const flare = height < 10;
      const descent = flare ? -1.15 - height*.13 : clamp(-jet.velocity.z*FINAL_SLOPE + (distance*FINAL_SLOPE-height) * .25,-7,0);
      const axis = flcs.pitchControl;
      let error = descent-jet.velocity.y;
      let gradient = error > 0 ? flcs.maxLoadFactor-1 : 1-flcs.minLoadFactor;
      // The MiG-29 linkage and the Su-27 takeoff-landing mode move the
      // tail from the stick without a load or incidence loop.
      const sdu = (jet.flcs.sduLanding ?? 0) > 0;
      const damper = axis.type === "linkage" && !!axis.damperOnly;
      const rateGain = sdu ? flcs.flanker!.takeoffLanding.rateGain : damper ? axis.damping : 0;
      // The F-15 pilot flies the mechanical path through the pitch ratio.
      const direct = axis.type === "linkage" && axis.servoTravel === 0 || damper || sdu || !!flcs.eagle;
      let ground = 0;
      if (!direct) {
        // At approach speed there may be much less than maximum rated g
        // available. Measure the stick gradient either side of neutral.
        const {qbar} = airData(jet.position.y,speed);
        const lift = qbar * geometry.wingAreaM2 / (jet.massKg*GRAVITY_MPS2);
        const flight = {...airframe(id), aero:configuredAero(aero,1,jet.flcs.flapFraction)};
        const demand = (x:number) => pitchDemand(x,lift,flight,jet.flcs,
          jet.engine.thrustN/(jet.massKg*GRAVITY_MPS2)).goalG;
        const dx = error >= 0 ? .01 : -.01;
        gradient = (demand(dx)-demand(0))/dx;
      } else {
        // This pilot has to fly a direct elevator. Estimate the load per
        // stick travel from the static pitch balance. Use the pitch inertia
        // and restoring moment to estimate the delay before the flare.
        // With a pitch-rate path the pilot leads the incidence change.
        const {qbar} = airData(jet.position.y,speed);
        const force = qbar * geometry.wingAreaM2;
        const stiffness = -aero.cmAlpha * force * geometry.meanChordM;
        const lead = Math.sqrt(inertia(jet.engine.fuelKg,mass).iyy / stiffness);
        if (!rateGain) error -= lead * jet.acceleration.y;
        const gearing = flcs.eagle ? eagleRatio(airframe(id),qbar,speed)
          : axis.type === "linkage" ? axis.gearingPa / (axis.gearingPa + qbar) : 1;
        const liftSlope = force*aero.clAlpha / (jet.massKg*GRAVITY_MPS2);
        const datum = jet.flcs.directDatum ?? jet.flcs.pitchDatum;
        gradient = (flcs.eagle ? 1 : error >= 0 ? 1 - datum : datum - pitchMinimum(surfaces))
          / (-aero.cmAlpha / (liftSlope * gearing * aero.cmPitchCommand)
            + rateGain * (GRAVITY_MPS2/speed + 1/(liftSlope*.85)));
        // The pilot also holds off the nose-down moment of ground effect.
        const wing = configuredAero(aero,1,jet.flcs.flapFraction);
        const {groundCm} = coefficients(jet.aoaRad,0,0,height,wing,geometry.wingSpanM,-jet.velocity.y);
        ground = -groundCm / (aero.cmPitchCommand * gearing);
      }
      const pitch = clamp(.79*error/(GRAVITY_MPS2*gradient) + ground,-.25,.25);
      trim = clamp(trim + .0004*(targetSpeed-speed),0,.6);
      const throttle = flare ? 0 : clamp(trim + .04*(targetSpeed-speed),0,1);
      input = {...input, throttle, pitch:f.sortie.log.last?0:pitch};
    }
    stepSortie(f,input,{gear:false,brake:!!f.sortie.log.last && f.time - f.sortie.log.last.time > .4});
    recordStep(track,f);
  }
  const {landings,last} = f.sortie.log;
  expect(f.finished,f.finishReason).toBe(false);
  expect(landings).toBe(1);
  expect(last?.runway).toBe("18");
  expect(f.sortie.freeFlight!.home).toBe(false);
  expect(f.sortie.focus).toBe(fuel === 20 ? 0 : -1);
  expect(track.landings).toHaveLength(1);
  expect(track.landings[0]!.contact).toEqual(last);
  expect(track.landings[0]!.point.z).toBeCloseTo(BASE.z - BASE.halfLength + last!.fromThresholdM,8);
  expect(last!.fromThresholdM).toBeGreaterThan(200);
  expect(last!.fromThresholdM).toBeLessThan(420);
  expect(last!.sinkMps).toBeGreaterThan(0);
  expect(last!.sinkMps).toBeLessThan(2.2);
  expect(Math.abs(last!.rightOfCentreM)).toBeLessThan(.001);
  expect(jet.position.z).toBeLessThan(BASE.z+BASE.halfLength);
  expect(jet.velocity.length()).toBeLessThan(.1);
  expect(f.sortie.weightOnWheels).toBe(true);
});
