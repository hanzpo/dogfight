import assert from "node:assert/strict";
import { Euler, Quaternion, Vector3 } from "three";
import { AIRFRAME_IDS, airframe } from "../../src/sim/airframes";
import { alphaForLiftCoefficient, coefficients, configuredAero, liftCoefficient } from "../../src/sim/aero";
import { relativeFlow, windForce } from "../../src/sim/air-data";
import { bodyAxes } from "../../src/sim/rigid-body";
import { FLIGHT_DT, FLIGHT_HZ } from "../../src/sim/config";
import { stepAircraft } from "../../src/sim/flight-model";
import { createNeutralMerge, neutralMerge } from "../../src/sim/scenario";
import { compareCleanFlight } from "../../test/helpers/clean-flight";

// Compare the independent mode clocks and the bare aircraft step, including
// the real duel update. A path through terrain is covered by contact tests.
let ticks = 0;
let samples = 0;
let maxInverseError = 0;
let maxWorkResidual = 0;
for (const id of AIRFRAME_IDS) {
  const { aero, surfaces } = airframe(id);
  const {elevatorMaxRad, elevatorDownRad = elevatorMaxRad, initialElevatorRad = 0} = surfaces;
  assert(elevatorDownRad > 0 && elevatorDownRad <= elevatorMaxRad);
  assert(initialElevatorRad > -elevatorDownRad && initialElevatorRad < elevatorMaxRad);
  // These are the hypotheses of the exact-real monotonicity lemma.
  assert(aero.clMaxAlphaRad > 0 && aero.clMaxAlphaRad < Math.PI/3);
  function checkLift({clAlpha,clZero}: {clAlpha:number,clZero:number}) {
    const {liftKnot:k,clMax,clMaxAlphaRad} = aero;
    assert(clAlpha > 0);
    if (k) {
      assert(k.alphaRad > 0 && k.alphaRad < clMaxAlphaRad && k.slope > 0);
      assert((clAlpha+k.slope)*k.alphaRad <= 3*k.deltaCl);
    }
    const width = clMaxAlphaRad - (k?.alphaRad ?? 0);
    const rise = clMax - Math.abs(clZero) - (k?.deltaCl ?? 0);
    assert((k?.slope ?? clAlpha)*width <= 3*rise);
  }
  checkLift(aero);
  if (aero.highLift) {
    const flap = aero.highLift;
    assert(flap.strokeS > 0 && flap.travelRad > 0 && flap.travelRad < Math.PI/2);
    if (!flap.schedule) {
      assert(flap.fullThroughPa > 0);
      assert(flap.cleanAtPa === undefined || flap.cleanAtPa > flap.fullThroughPa);
      assert((flap.hingeExponent ?? 1) > 0);
    }
    assert(flap.intermediate === undefined || (flap.intermediate > 0 && flap.intermediate < 1));
    assert((flap.profileCd ?? 0) >= 0);
    checkLift(flap);
    for (let i=1; i<=20; i++) {
      const wing = configuredAero(aero,1,i/20);
      for (let j=-128; j<=128; j++) {
        const a = wing.clMaxAlphaRad * j/128;
        const cl = liftCoefficient(a,wing);
        maxInverseError = Math.max(maxInverseError,Math.abs(a-alphaForLiftCoefficient(cl,wing)));
      }
    }
  }
  let previous = -Infinity;
  for (let i = -4096; i <= 4096; i++) {
    const alpha = i * aero.clMaxAlphaRad / 4096;
    const cl = liftCoefficient(alpha,aero);
    assert(cl > previous && Math.abs(cl) <= aero.clMax + 1e-12);
    previous = cl;
    maxInverseError = Math.max(maxInverseError, Math.abs(alphaForLiftCoefficient(cl,aero)-alpha));
  }
  // Independent wind-axis work test, including reversed and lateral flow.
  const orientation = new Quaternion().setFromEuler(new Euler(.9,-.3,1.1));
  const axes = bodyAxes(orientation);
  const wind = new Vector3(5,-2,3);
  for (let i = -180; i <= 180; i++) for (let j = -90; j <= 90; j += 5) {
    const a = i * Math.PI / 180, b = j * Math.PI / 180;
    const velocity = new Vector3(-Math.sin(b), -Math.sin(a)*Math.cos(b), Math.cos(a)*Math.cos(b))
      .applyQuaternion(orientation).multiplyScalar(175).add(wind);
    const flow = relativeFlow(velocity,axes,wind);
    const { cl, cd, cy } = coefficients(flow.alpha,flow.beta,.53,55,aero);
    const force = windForce(axes,flow.alpha,flow.beta,cl,cd,cy);
    const work = force.dot(flow.relative) / flow.speed;
    assert(work < 0 && Number.isFinite(work));
    maxWorkResidual = Math.max(maxWorkResidual, Math.abs(work + cd));
    samples++;
  }
  const count = compareCleanFlight(id) + compareCleanFlight(id,6000,18);
  ticks += count;
  console.log(id + "  " + count + " matching ticks including inverted flight");
}
assert(maxWorkResidual < 2e-12 && maxInverseError < 2e-8);
console.log(ticks + " matching states in duel, free flight, mission and standalone dynamics");
console.log(samples + " wind samples, maximum work residual " + maxWorkResidual);
console.log("Maximum lift inversion error " + maxInverseError + " rad");

// A stress matrix includes starts with too little dynamic pressure
// for trim. A departure is possible. Numerical failure never is.
let runs = 0;
for (const id of AIRFRAME_IDS) {
  const { flcs } = airframe(id);
  let peakLoad = 0;
  let departures = 0;
  for (const startAltitudeM of [1000,4000,9500]) for (const startSpeedMps of [70,120,180,250,320,410]) {
    for (const pitch of [-1,.5,1]) for (const roll of [0,1]) {
      const config = {...neutralMerge, airframes:{"blue-1":id}, startSpeedMps, startAltitudeM};
      const jet = createNeutralMerge(config).aircraft[0]!;
      jet.commandedControls = {pitch,roll,yaw:0,throttle:1,fire:false};
      let departed = false;
      for (let tick=0; tick<3*FLIGHT_HZ; tick++) {
        stepAircraft(jet,FLIGHT_DT);
        assert(Number.isFinite(jet.position.lengthSq()+jet.velocity.lengthSq()+jet.angularVelocity.lengthSq()));
        assert(Math.abs(jet.orientation.lengthSq()-1) < 1e-12);
        assert(Math.max(Math.abs(jet.flcs.pitch),Math.abs(jet.flcs.roll),Math.abs(jet.flcs.yaw)) <= 1);
        assert(Number.isFinite(jet.loadFactor+jet.aoaRad+jet.sideslipRad));
        peakLoad = Math.max(peakLoad,jet.loadFactor);
        departed ||= jet.flcs.departed;
      }
      if (departed) departures++;
      runs++;
    }
  }
  if (flcs.pitchControl.type === "command") assert(peakLoad <= flcs.maxLoadFactor+1,id+" control overshoot");
  console.log(id + "  peak " + peakLoad.toFixed(2) + " g, " + departures + " departures over 108 stress runs");
}
console.log(runs + " stress runs with finite state, unit orientation and bounded actuators");
