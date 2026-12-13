import { liftCoefficient } from "./aero";
import { GRAVITY_MPS2, atmosphere } from "./atmosphere";
import { F16_FLIGHT, type FlightSpec } from "./config";
import { steadyFlight } from "./trim";
import { degrees, solveIncreasing } from "../math";

export interface TurnPoint {
  speedMps: number;
  loadFactor: number;
  turnRateDegS: number;
  turnRadiusM: number;
}

function turnRate(loadFactor: number, speedMps: number): number {
  return (GRAVITY_MPS2 * Math.sqrt(Math.max(loadFactor * loadFactor - 1, 0))) / speedMps;
}

/** The lift coefficient at the angle-of-attack limit, which is where the flight computer stops the pull. */
export function limiterCl(flight: FlightSpec = F16_FLIGHT): number {
  return liftCoefficient(flight.flcs.alphaLimitRad, flight.aero);
}

export function availableLoadFactor(
  altitudeM: number,
  speedMps: number,
  massKg: number,
  flight: FlightSpec = F16_FLIGHT,
): number {
  const { alphaMax, forces, thrust } = steadyFlight(altitudeM,speedMps,flight);
  const normal = forces(alphaMax,thrust(2)).normal;
  return Math.min(flight.flcs.maxLoadFactor,normal / (massKg*GRAVITY_MPS2));
}

export function specificExcessPower(
  altitudeM: number,
  speedMps: number,
  loadFactor: number,
  massKg: number,
  afterburner = true,
  flight: FlightSpec = F16_FLIGHT,
): number {
  const { alphaMin, alphaMax, thrust, forces } = steadyFlight(altitudeM,speedMps,flight);
  const weight = massKg * GRAVITY_MPS2;
  const power = thrust(afterburner ? 2 : 1);
  // At a demand beyond the envelope, evaluate at the reachable limit.
  const alpha = solveIncreasing(alphaMin,alphaMax,a => forces(a,power).normal - loadFactor*weight,26);
  return speedMps * forces(alpha,power).along / weight;
}

export function sustainedLoadFactor(
  altitudeM: number,
  speedMps: number,
  massKg: number,
  flight: FlightSpec = F16_FLIGHT,
): number {
  const { alphaMin, alphaMax, thrust, forces } = steadyFlight(altitudeM,speedMps,flight);
  const weight = massKg * GRAVITY_MPS2;
  const maximum = thrust(2);
  const level = solveIncreasing(alphaMin,alphaMax,a => forces(a,maximum).normal-weight,24);
  if (forces(level,maximum).along < 0) return 0;
  const sustained = solveIncreasing(level,alphaMax,a => -forces(a,maximum).along,24);
  const load = forces(sustained,maximum).normal / weight;
  return load < 1 ? 0 : Math.min(flight.flcs.maxLoadFactor,load);
}

function scanSpeeds(altitudeM: number, score: (speed: number) => number): { speedMps: number; value: number } {
  const air = atmosphere(altitudeM);
  let best = { speedMps: 0, value: -Infinity };
  for (let speed = 80; speed <= 2.1 * air.speedOfSoundMps; speed += 1) {
    const value = score(speed);
    if (value > best.value) best = { speedMps: speed, value };
  }
  return best;
}

export function bestSustainedTurn(altitudeM: number, massKg: number, flight: FlightSpec = F16_FLIGHT): TurnPoint {
  const best = scanSpeeds(altitudeM, (speed) =>
    turnRate(sustainedLoadFactor(altitudeM, speed, massKg, flight), speed),
  );
  const loadFactor = sustainedLoadFactor(altitudeM, best.speedMps, massKg, flight);
  return {
    speedMps: best.speedMps,
    loadFactor,
    turnRateDegS: degrees(best.value),
    turnRadiusM: best.speedMps / Math.max(best.value, 1e-6),
  };
}

export function cornerSpeed(altitudeM: number, massKg: number, flight: FlightSpec = F16_FLIGHT): TurnPoint {
  const best = scanSpeeds(altitudeM, (speed) =>
    turnRate(availableLoadFactor(altitudeM, speed, massKg, flight), speed),
  );
  const loadFactor = availableLoadFactor(altitudeM, best.speedMps, massKg, flight);
  return {
    speedMps: best.speedMps,
    loadFactor,
    turnRateDegS: degrees(best.value),
    turnRadiusM: best.speedMps / Math.max(best.value, 1e-6),
  };
}

/** The mass it fights at: empty, plus the fuel it starts a match with. */
export function combatMass(flight: FlightSpec = F16_FLIGHT): number {
  return flight.mass.emptyKg + flight.mass.internalFuelKg * flight.mass.startFuelFraction;
}

/** Upper level-flight equilibrium at the reference fuel load. The transonic
 * drag rise can split the feasible speeds, so search from the fast side. */
export function maximumLevelSpeed(altitudeM: number, flight: FlightSpec = F16_FLIGHT): number {
  const air = atmosphere(altitudeM);
  const mass = combatMass(flight);
  const { aero,engine } = flight;
  const excess = (speed: number) => specificExcessPower(altitudeM,speed,1,mass,true,flight);
  let lastMach = Math.max(aero.waveDragPeakMach,aero.dragPolar?.mach.at(-1) ?? 0);
  for (const row of engine.maximum?.levels ?? []) lastMach = Math.max(lastMach,row.mach.at(-1)!);
  // Continue beyond the data until drag wins. A generic extrapolation can
  // lack a finite crossing in very thin air. Never report the search endpoint.
  let high = lastMach * air.speedOfSoundMps;
  while (true) {
    const margin = excess(high);
    if (!Number.isFinite(margin)) return Infinity;
    if (margin < 0) break;
    high *= 2;
  }
  const step = Math.max(1,high/2_000);
  for (let low = high-step; low > 0; low -= step) {
    if (excess(low) < 0) continue;
    if (availableLoadFactor(altitudeM,low,mass,flight) < 1) continue;
    return solveIncreasing(low,low+step,v => -excess(v),30);
  }
  return 0;
}

export function stallSpeed(altitudeM: number, massKg: number, flight: FlightSpec = F16_FLIGHT): number {
  const air = atmosphere(altitudeM);
  return Math.sqrt(
    (2 * massKg * GRAVITY_MPS2) / (air.densityKgM3 * flight.geometry.wingAreaM2 * limiterCl(flight)),
  );
}
