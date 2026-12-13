import { densityRatio } from "./atmosphere";
import { ENGINE, type EngineSpec } from "./config";
import { clamp, lerp } from "../math";

export interface EngineState {
  /** Normalized power with idle at 0, military at 1 and maximum at 2. */
  power: number;
  fuelKg: number;
  thrustN: number;
  fuelFlowKgS: number;
  afterburner: boolean;
}

export function commandedPower(throttle: number, spec: EngineSpec = ENGINE): number {
  const t = clamp(throttle, 0, 1);
  if (t <= spec.afterburnerThreshold) return t / spec.afterburnerThreshold;
  return 1 + (t - spec.afterburnerThreshold) / (1 - spec.afterburnerThreshold);
}

export function throttleForPower(power: number, spec: EngineSpec = ENGINE): number {
  const p = clamp(power,0,2);
  return p <= 1 ? p * spec.afterburnerThreshold : lerp(spec.afterburnerThreshold,1,p - 1);
}

/** The envelope, trim and running engine sample the same thrust curve.
 * TSFC is referenced to uninstalled thrust and includes the idle core. */
export function engineOutput(power: number, altitudeM: number, mach: number, spec: EngineSpec = ENGINE) {
  const sigma = densityRatio(altitudeM);
  const coreLapse = sigma ** .82 * (1 - .18 * mach + .16 * mach * mach);
  const burnerLapse = sigma ** .70 * (1 - .10 * mach + .34 * mach * mach);
  const dry = spec.militaryThrustSlN * coreLapse * lerp(spec.idleFraction,1,clamp(power,0,1));
  const fraction = clamp(power-1,0,1);
  const boost = (spec.afterburnerThrustSlN - spec.militaryThrustSlN) * burnerLapse;
  // The full-power TSFC includes core fuel. Interpolate whole-engine flow
  // between the two ratings, keeping the same thrust schedule.
  const dryFlow = dry * spec.tsfcMilitary;
  const fullFlow = (dry + boost) * spec.tsfcAfterburner;
  return {
    thrustN: (dry + fraction * boost) * spec.installationEfficiency,
    fuelFlowKgS: lerp(dryFlow,fullFlow,fraction),
    afterburner: boost > 0 && power > 1.02,
  };
}

export function thrustAtPower(power: number, altitudeM: number, mach: number, spec: EngineSpec = ENGINE) {
  return engineOutput(power,altitudeM,mach,spec).thrustN;
}

/** Integrate each time constant only over the part of the step spent
 * in that range. The result for a fixed command is timestep independent. */
function spool(power: number, target: number, dt: number, spec: EngineSpec) {
  const dryTau = target > power ? spec.spoolUpTau : spec.spoolDownTau;
  const tau = power > 1 || (power === 1 && target > 1) ? spec.afterburnerTau : dryTau;
  if ((power-1)*(target-1) < 0) {
    const crossing = tau * Math.log((power-target)/(1-target));
    if (crossing < dt) {
      const nextTau = target > 1 ? spec.afterburnerTau : dryTau;
      return target + (1-target) * Math.exp(-(dt-crossing)/nextTau);
    }
  }
  return target + (power-target) * Math.exp(-dt/tau);
}

export function stepEngine(
  engine: EngineState, throttle: number, altitudeM: number, mach: number, dt: number,
  spec: EngineSpec = ENGINE, health = 1, leakKgS = 0,
): void {
  if (engine.fuelKg <= 0 || health <= 0) {
    engine.power *= Math.exp(-dt/spec.spoolDownTau);
    engine.thrustN = engine.fuelFlowKgS = 0;
    engine.afterburner = false;
    engine.fuelKg = Math.max(0,engine.fuelKg - leakKgS*dt);
    return;
  }
  engine.power = spool(engine.power,commandedPower(throttle,spec),dt,spec);
  const output = engineOutput(engine.power,altitudeM,mach,spec);
  const required = dt * (output.fuelFlowKgS + leakKgS);
  const fraction = required > engine.fuelKg ? engine.fuelKg / required : 1;
  engine.fuelKg = Math.max(0,engine.fuelKg-required);
  engine.thrustN = output.thrustN * health * fraction;
  engine.fuelFlowKgS = output.fuelFlowKgS * fraction;
  engine.afterburner = output.afterburner && engine.fuelKg > 0;
}
