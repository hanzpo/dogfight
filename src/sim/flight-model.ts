import { Vector3 } from "three";
import { advanceBody, body, bodyAxes, inertia, pitchCouplingMoment, type ContactStep } from "./rigid-body";
export { aeroRatesToRotationVector, bodyAxes, inertia, type BodyAxes } from "./rigid-body";
import { aeroAtFlow, coefficients, momentCoefficients, pitchAtFlow, rollAtFlow } from "./aero";
import { GRAVITY_MPS2 } from "./atmosphere";
import { airData, incidenceHoldRate, incidenceRate, liftAxisLoad, relativeFlow, windForce } from "./air-data";
import { airframe } from "./airframes";
import { damageEffects, progressDamage } from "./damage";
import { stepEngine } from "./engine";
import { wingAt } from "./high-lift";
import { TIGER_DETENTS, TIGER_SWITCH } from "./tiger";
import { stepFlcs } from "./flcs";
import { pilotPitch } from "./pilot";
import { advanceAirbrake, airbrakeArea } from "./airbrake";
import { heavyStores, mirageLaw } from "./mirage";
import { heightAboveGround } from "./terrain";
import type { AircraftState, ControlInput } from "./types";
import { clamp, moveToward } from "../math";

const WORLD_DOWN = new Vector3(0, -1, 0);

export function sanitizeControls(input: ControlInput): ControlInput {
  const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
  return {
    pitch: clamp(finite(input.pitch, 0), -1, 1),
    roll: clamp(finite(input.roll, 0), -1, 1),
    yaw: clamp(finite(input.yaw, 0), -1, 1),
    throttle: clamp(finite(input.throttle, 0), 0, 1),
    airbrake: input.airbrake === true,
    ...(input.pitchTrim === 1 || input.pitchTrim === -1 ? {pitchTrim:input.pitchTrim} : {}),
    ...(input.flapStep === 1 || input.flapStep === -1 || input.flapStep === "cycle" ? {flapStep:input.flapStep} : {}),
    fire: input.fire === true,
    missile: input.missile === true,
    flare: input.flare === true,
    ...(Number.isInteger(input.missileType) ? { missileType: input.missileType } : {}),
  };
}

export { airDensity, speedOfSound } from "./atmosphere";

export function currentMass(aircraft: AircraftState): number {
  return airframe(aircraft.airframe).mass.emptyKg + aircraft.engine.fuelKg;
}

/**
 * How fast the stick and throttle can be moved, in full deflections a second.
 *
 * A fighter pilot can slam the stick corner to corner in about a fifth of a
 * second, and no faster. The throttle is a lever with a hand on it and moves
 * slower still; the engine's own spool-up is modelled separately.
 */
const STICK_PER_SECOND = 5;
const THROTTLE_PER_SECOND = 2;

/** Moves the controls towards what was commanded, as fast as a hand can. */
export function trackCommandedControls(aircraft: AircraftState, dt: number): void {
  const wanted = sanitizeControls(aircraft.commandedControls);
  const stick = STICK_PER_SECOND * dt;
  aircraft.controls = {
    pitch: moveToward(aircraft.controls.pitch, wanted.pitch, stick),
    roll: moveToward(aircraft.controls.roll, wanted.roll, stick),
    yaw: moveToward(aircraft.controls.yaw, wanted.yaw, stick),
    throttle: moveToward(aircraft.controls.throttle, wanted.throttle, THROTTLE_PER_SECOND * dt),
    airbrake: wanted.airbrake,
    ...(wanted.pitchTrim ? {pitchTrim:wanted.pitchTrim} : {}),
    ...(wanted.flapStep ? {flapStep:wanted.flapStep} : {}),
    // The trigger is a switch, not a lever.
    fire: wanted.fire,
    missile: wanted.missile,
    flare: wanted.flare,
    ...(wanted.missileType !== undefined ? { missileType: wanted.missileType } : {}),
  };
}

export interface FlightEnvironment {
  groundHeightM: number;
  /** Closing speed normal to a moving surface, for unsteady ground effect. */
  groundSinkMps?: number;
  /** Portion of the reference wing over the moving surface, with its
   * centroid expressed in body axes in metres from the mass centre. */
  partialGround?: { fraction:number; centroid:Vector3; clearanceM:number; terrainClearanceM:number };
  windMps?: Vector3;
  gearFraction?: number;
  flapCommand?: number;
  /** Additional drag area excluding the landing gear and speedbrake. */
  dragAreaM2?: number;
  weightOnWheels: boolean;
  noseCompressed?: boolean;
  compressedLegs?: number;
  mainLegs?: number;
  mainWheelSpeedMps?: number;
  // Resolve tyre impulses after unconstrained acceleration and before the
  // common rigid-body integrator advances the attitude and position.
  contact?: ContactStep;
}

export function stepAircraft(aircraft: AircraftState, dt: number, environment?: FlightEnvironment): void {
  if (!aircraft.alive) return;

  const previousStep = aircraft.controls.flapStep;
  trackCommandedControls(aircraft, dt);
  const controls = aircraft.controls;
  const frame = airframe(aircraft.airframe);
  const geometry = frame.geometry;

  const axes = bodyAxes(aircraft.orientation);
  const agl = environment
    ? aircraft.position.y - environment.groundHeightM
    : heightAboveGround(aircraft.position.x, aircraft.position.y, aircraft.position.z);
  aircraft.heightAboveGroundM = agl;
  const flow = relativeFlow(aircraft.velocity, axes, environment?.windMps);
  const { relative, speed, alpha, beta } = flow;
  const air = airData(aircraft.position.y, speed);
  const { mach, qbar, pressurePa } = air;
  // A vane cannot sense incidence from solver noise at a standstill.
  // Fade only the indicated angles. Loads always use the full airflow.
  const signal = clamp(qbar / 60, 0, 1);
  aircraft.aoaRad = alpha * signal;
  aircraft.sideslipRad = beta * signal;
  aircraft.mach = mach;
  aircraft.airbrakeTicks = advanceAirbrake(frame.id, aircraft.airbrakeTicks ?? 0,
    !!controls.airbrake, dt, mach, aircraft.position.y, environment?.gearFraction, environment?.noseCompressed,
    aircraft.aoaRad);

  const p = aircraft.angularVelocity.x;
  const q = aircraft.angularVelocity.y;
  const r = aircraft.angularVelocity.z;

  progressDamage(aircraft, dt, frame.flcs.maxLoadFactor);
  const damage = damageEffects(aircraft.damage);
  const engine = aircraft.engine;
  stepEngine(engine, controls.throttle, aircraft.position.y, aircraft.mach, dt, frame.engine,
    aircraft.damage.subsystems.engine, aircraft.damage.fuelLeakKgS);
  const thrustN = engine.thrustN;
  const tensor = inertia(aircraft.engine.fuelKg, frame.mass);
  const flap = frame.aero.highLift;
  const viper = flap?.schedule === "viper";
  // GR1F-16CJ-1 §1, p. 1-120. The F-16 has no flap lever. The gear handle
  // lowers the flaperons, and the key works the ALT FLAPS switch.
  // https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=135
  if (viper && controls.flapStep && controls.flapStep !== previousStep) {
    aircraft.flcs.altFlaps = controls.flapStep === "cycle" ? !aircraft.flcs.altFlaps : controls.flapStep === 1;
  }
  let selected = viper ? environment?.flapCommand ?? 0 : aircraft.flcs.flapSetting ?? environment?.flapCommand ?? 0;
  // An online input can span several physics ticks. Move the selector
  // once on the leading edge, even when the actuator is still moving.
  if (flap?.schedule === "tiger" && controls.flapStep && controls.flapStep !== previousStep) {
    const at = Math.round((aircraft.flcs.flapSetting ?? TIGER_SWITCH.auto) * (TIGER_DETENTS.length-1));
    const next = controls.flapStep === "cycle" ? (at+1) % TIGER_DETENTS.length : clamp(at+controls.flapStep,0,TIGER_DETENTS.length-1);
    aircraft.flcs.flapSetting = TIGER_DETENTS[next];
  } else if (flap && !viper && controls.flapStep && controls.flapStep !== previousStep) {
    const half = flap.intermediate;
    // A network snapshot rounds the intermediate detent to nine digits.
    // Test the two exact endpoints, never compare it to a rounded HALF.
    if (controls.flapStep === "cycle" && selected === 1) selected = 0;
    else if (controls.flapStep === -1) selected = half && selected === 1 ? half : 0;
    else selected = half && selected === 0 ? half : 1;
    aircraft.flcs.flapSetting = selected;
  }
  // The Hornet FCS changes to the direct ground path on any two
  // compressed gear legs. Tyre loads and touchdown still act individually.
  const wheels = flap?.schedule === "hornet" && environment?.compressedLegs !== undefined
    ? environment.compressedLegs >= 2 : !!environment?.weightOnWheels;
  const wing = wingAt(frame,air,aircraft.aoaRad,environment?.gearFraction ?? 0,selected,wheels,aircraft.flcs,dt,
    viper || frame.aero.leadingEdge ? {
      mainLegs:environment?.mainLegs ?? 0, mainWheelSpeedMps:environment?.mainWheelSpeedMps ?? 0,
      idle:controls.throttle <= 0, noseLeg:!!environment?.noseCompressed,
    } : undefined, q);
  const flcsLaw = mirageLaw(frame.flcs,!!frame.flcs.elasticStop && heavyStores(aircraft.stores.inventory),mach,pressurePa);
  const model = pitchAtFlow(rollAtFlow(aeroAtFlow(wing,alpha,beta,mach),alpha,mach,pressurePa),mach,pressurePa);
  const law = model === frame.aero && flcsLaw === frame.flcs ? frame : {...frame,aero:model,flcs:flcsLaw};
  const gravityLoad = axes.up.y*Math.cos(aircraft.aoaRad) + axes.nose.y*Math.sin(aircraft.aoaRad);
  const pitchStick = frame.flcs.pilotLimit ? pilotPitch(controls.pitch, law, {
    massKg: aircraft.massKg, fuelKg: aircraft.engine.fuelKg, mach, dynamicPressurePa: qbar, trueAirspeedMps: speed,
    thrustN, gravityLoad, pitchDatum: aircraft.flcs.pitchDatum ?? 0, pitchRateRadS: q,
    rollStick: controls.roll,
  }) : controls.pitch;
  stepFlcs(
    aircraft.flcs,
    {
      weightOnWheels: wheels,
      gearFraction: environment?.gearFraction,
      pitchStick,
      pitchTrim: controls.pitchTrim,
      rollStick: controls.roll,
      yawPedal: controls.yaw,
      alphaRad: aircraft.aoaRad,
      betaRad: aircraft.sideslipRad,
      p,
      q,
      r,
      trueAirspeedMps: speed,
      dynamicPressurePa: qbar,
      loadFactor: liftAxisLoad(aircraft.aoaRad,aircraft.acceleration,axes),
      massKg: aircraft.massKg,
      thrustN,
      pitchCouplingNm: pitchCouplingMoment(p,r,tensor),
      incidenceHoldRateRadS: incidenceHoldRate(flow, aircraft.acceleration, axes, aircraft.angularVelocity),
      mach,
      altitudeM: aircraft.position.y,
      gravityLoad,
    },
    dt,
    law,
  );

  aircraft.massKg = currentMass(aircraft);

  const rateScale = speed > 0 ? .5 / speed : 0;
  const pHat = p * geometry.referenceSpanM * rateScale;
  const qHat = q * geometry.meanChordM * rateScale;
  const rHat = r * geometry.referenceSpanM * rateScale;
  const patch = environment?.partialGround;
  const sink = environment?.groundSinkMps ?? -aircraft.velocity.y;
  const aero = coefficients(alpha,beta,mach,patch?.terrainClearanceM ?? agl,model,geometry.wingSpanM,
    patch ? -aircraft.velocity.y : sink);
  let edgeMoment: Vector3 | undefined;
  if (patch) {
    // Apply the difference between the two polars to the covered area
    // only. An off-centre increment also contributes a moment r × F.
    const local = coefficients(alpha,beta,mach,patch.clearanceM,model,geometry.wingSpanM,sink);
    const dLift = (local.cl-aero.cl)*patch.fraction;
    const dDrag = (local.cd-aero.cd)*patch.fraction;
    aero.cl += dLift;
    aero.cd += dDrag;
    aero.groundCm += (local.groundCm-aero.groundCm)*patch.fraction;
    const force = windForce(axes,alpha,beta,dLift*damage.lift,dDrag,0);
    edgeMoment = patch.centroid.clone().cross(body(force,axes));
  }
  const cl = aero.cl * damage.lift;
  const cd = aero.cd + damage.drag;
  const scale = qbar * geometry.wingAreaM2;
  const lift = scale * cl;
  const brakeArea = airbrakeArea(frame.id, aircraft.airbrakeTicks, mach, geometry.wingAreaM2);
  const drag = scale * cd + qbar * (brakeArea + (environment?.dragAreaM2 ?? 0));
  const side = scale * aero.cy;

  // The steady polar is in wind axes. The rate increments are in body
  // axes and use exactly the same normalized rates as the moments.
  const specificForce = windForce(axes, alpha, beta, lift, drag, side)
    .addScaledVector(axes.nose, thrustN + scale*model.cxQ*qHat)
    .addScaledVector(axes.right, scale*(model.cyP*pHat + model.cyR*rHat))
    .addScaledVector(axes.down, scale*model.czQ*qHat*damage.lift)
    .multiplyScalar(1 / aircraft.massKg);
  aircraft.acceleration.copy(specificForce).addScaledVector(WORLD_DOWN, GRAVITY_MPS2);
  let alphaDotHat = 0;
  if (flow.u > 0 && (model.czAlphaDot || model.cmAlphaDot)) {
    const chordTime = geometry.meanChordM * rateScale;
    const gain = scale * model.czAlphaDot * chordTime * damage.lift / aircraft.massKg;
    const alphaDot = incidenceRate(flow,aircraft.acceleration,axes,aircraft.angularVelocity,gain);
    alphaDotHat = alphaDot * chordTime;
    specificForce.addScaledVector(axes.down,gain*alphaDot);
    aircraft.acceleration.addScaledVector(axes.down,gain*alphaDot);
  }
  aircraft.loadFactor = specificForce.dot(axes.up) / GRAVITY_MPS2;
  aircraft.specificExcessPowerMps = relative.dot(specificForce) / GRAVITY_MPS2;

  const moments = momentCoefficients(
    alpha, beta, pHat, qHat, rHat,
    aircraft.flcs.pitch * damage.pitch,
    aircraft.flcs.roll * damage.roll,
    aircraft.flcs.yaw * damage.yaw,
    model, alphaDotHat,
  );
  const asymmetricRoll = damage.differential * aero.cl * .065;
  const asymmetricYaw = damage.differential * .007;

  const rollMoment = scale * geometry.referenceSpanM * (moments.roll + asymmetricRoll);
  const pitchMoment = scale * geometry.meanChordM * (moments.pitch + aero.groundCm);
  const yawMoment = scale * geometry.referenceSpanM * (moments.yaw + asymmetricYaw);

  const torque = new Vector3(rollMoment, pitchMoment, yawMoment);
  if (edgeMoment) torque.addScaledVector(edgeMoment,scale);
  advanceBody(aircraft, tensor, torque, dt, environment?.contact);
}
