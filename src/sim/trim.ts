import { Euler } from "three";
import { solveIncreasing } from "../math";
import { aeroAtFlow, coefficients, momentCoefficients, pitchAtFlow } from "./aero";
import { airData } from "./air-data";
import { airframe } from "./airframes";
import { GRAVITY_MPS2 } from "./atmosphere";
import { F16_FLIGHT, type FlightSpec } from "./config";
import { engineOutput, throttleForPower, thrustAtPower } from "./engine";
import { wingAt, type WingState } from "./high-lift";
import { trimFlcs } from "./flcs";
import type { AircraftState } from "./types";

interface AirborneConfiguration {
  pathRad?: number;
  heightAboveGroundM?: number;
  gearFraction?: number;
  flapCommand?: number;
  dragAreaM2?: number;
}

interface InitialFlight extends AirborneConfiguration {
  headingRad?: number;
}

/** Steady wind-axis forces in the vertical plane, also used by the
 * performance calculations. Height defaults to out of ground effect. */
export function steadyFlight(
  altitudeM: number, speedMps: number, flight: FlightSpec, config: AirborneConfiguration = {},
) {
  const air = airData(altitudeM,speedMps);
  const { mach, qbar } = air;
  const { geometry, flcs, engine, aero } = flight;
  const wing = (alpha:number, state?:WingState) =>
    wingAt(flight,air,alpha,config.gearFraction ?? 0,config.flapCommand ?? 0,false,state);
  const area = geometry.wingAreaM2;
  const agl = config.heightAboveGroundM ?? Infinity;
  const sinkMps = -speedMps * Math.sin(config.pathRad ?? 0);
  const extraDrag = qbar * (config.dragAreaM2 ?? 0);
  const alphaMax = Math.min(flcs.alphaLimitRad,aero.clMaxAlphaRad);
  const alphaMin = Math.max(-flcs.alphaLimitRad*flcs.negativeAlphaLimitFraction,-aero.clMaxAlphaRad);
  function forces(alpha: number, thrust: number) {
    const { cl, cd, groundCm } = coefficients(alpha,0,mach,agl,wing(alpha),geometry.wingSpanM,sinkMps);
    return {
      groundCm,
      normal: qbar * area * cl + thrust * Math.sin(alpha),
      along: thrust * Math.cos(alpha) - qbar * area * cd - extraDrag,
    };
  }
  return {
    mach, qbar, pressurePa: air.pressurePa, alphaMin, alphaMax, forces, wing,
    thrust: (power: number) => thrustAtPower(power,altitudeM,mach,engine),
  };
}

// Eliminate thrust from the along-path equation. This leaves the same
// normal force residual whether we solve for incidence or airspeed.
function normalError(air: {normal:number; along:number}, alpha:number, along:number, normal:number) {
  return air.normal + (along-air.along)*Math.tan(alpha) - normal;
}

export function approachSpeed(
  altitudeM: number, massKg: number, flight: FlightSpec, alpha: number, config: InitialFlight,
) {
  const path = config.pathRad ?? 0;
  const weight = massKg * GRAVITY_MPS2;
  const along = weight * Math.sin(path);
  const normal = weight * Math.cos(path);
  return solveIncreasing(0,185,speed => {
    const air = steadyFlight(altitudeM,speed,flight,config).forces(alpha,0);
    return normalError(air,alpha,along,normal);
  });
}

/** Solve both components of force balance. The attitude, thrust and
 * surface stops are independent constraints. Report the actual residual
 * instead of treating an out-of-range bisection as a successful trim. */
export function trimFlight(
  altitudeM: number, speedMps: number, massKg: number, flight: FlightSpec = F16_FLIGHT,
  config: InitialFlight = {},
) {
  const path = config.pathRad ?? 0;
  const { mach, qbar, pressurePa, alphaMin, alphaMax, forces, thrust, wing } = steadyFlight(altitudeM,speedMps,flight,config);
  const weight = massKg * GRAVITY_MPS2;
  const along = weight * Math.sin(path);
  const normal = weight * Math.cos(path);
  const alphaRad = solveIncreasing(alphaMin,alphaMax,alpha => normalError(forces(alpha,0),alpha,along,normal));
  const thrustRequiredN = (along-forces(alphaRad,0).along) / Math.cos(alphaRad);
  const power = solveIncreasing(0,2,p => thrust(p) - thrustRequiredN);
  const output = engineOutput(power,altitudeM,mach,flight.engine);
  const actual = forces(alphaRad,output.thrustN);
  const forceErrorN = Math.hypot(actual.normal-normal,actual.along-along);
  const bodyLoad = Math.cos(path+alphaRad);
  const settled:WingState = {};
  const aero = pitchAtFlow(aeroAtFlow(wing(alphaRad,settled),alphaRad,0,mach),mach,pressurePa);
  const surfaces = trimFlcs(alphaRad,qbar,massKg,{...flight,aero},output.thrustN,actual.groundCm);
  Object.assign(surfaces,settled);
  const pitchErrorNm = (momentCoefficients(alphaRad,0,0,0,0,surfaces.pitch,0,0,aero).pitch + actual.groundCm)
    * qbar * flight.geometry.wingAreaM2 * flight.geometry.meanChordM;
  return {
    alphaRad, mach, bodyLoad, power, output, surfaces, forceErrorN, pitchErrorNm,
    throttle: throttleForPower(power,flight.engine),
    feasible: speedMps > 0 && forceErrorN < 1e-7*weight && Math.abs(pitchErrorNm) < 1e-7*weight*flight.geometry.meanChordM,
    thrustRequiredN,
    thrustAvailableN: thrust(2),
  };
}

/** Initial conditions only. No flight-path correction runs after spawn. */
export function startInFlight(jet: AircraftState, speedMps: number, config: InitialFlight = {}) {
  const yaw = config.headingRad ?? 0;
  const path = config.pathRad ?? 0;
  const frame = airframe(jet.airframe);
  const solution = trimFlight(jet.position.y,speedMps,jet.massKg,frame,config);
  jet.orientation.setFromEuler(new Euler(-solution.alphaRad-path,yaw,0,"YXZ"));
  const horizontal = speedMps * Math.cos(path);
  jet.velocity.set(Math.sin(yaw)*horizontal,Math.sin(path)*speedMps,Math.cos(yaw)*horizontal);
  jet.controls.throttle = jet.commandedControls.throttle = solution.throttle;
  jet.acceleration.set(0,0,0);
  jet.angularVelocity.set(0,0,0);
  jet.sideslipRad = 0;
  jet.aoaRad = solution.alphaRad;
  jet.mach = solution.mach;
  jet.flcs = solution.surfaces;
  jet.loadFactor = solution.bodyLoad;
  jet.heightAboveGroundM = config.heightAboveGroundM ?? jet.heightAboveGroundM;
  jet.specificExcessPowerMps = jet.velocity.y;
  Object.assign(jet.engine,solution.output,{power:solution.power});
  return solution;
}
