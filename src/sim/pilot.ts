import { alphaForNormalForce } from "./aero";
import { GRAVITY_MPS2 } from "./atmosphere";
import type { FlightSpec } from "./config";
import { eagleAllowable, eagleStickFor } from "./eagle";
import { tigerAllowable } from "./tiger";
import { clamp, lerp, smooth } from "../math";

export interface PilotInputs {
  massKg: number;
  fuelKg: number;
  mach: number;
  dynamicPressurePa: number;
  trueAirspeedMps: number;
  thrustN: number;
  gravityLoad: number;
  pitchDatum: number;
  pitchRateRadS: number;
  rollStick: number;
}

const FULL_TRAVEL_BELOW = .85;
const RATE_LEAD = 2;

function allowableLoad(flight: FlightSpec, input: PilotInputs) {
  return flight.flcs.pilotLimit === "eagle"
    ? eagleAllowable(input.massKg, input.mach, input.rollStick)
    : tigerAllowable(input.fuelKg, input.mach, input.rollStick);
}

function availableLoad(flight: FlightSpec, input: PilotInputs) {
  const {aero, geometry} = flight;
  return (input.dynamicPressurePa*geometry.wingAreaM2*aero.clMax + input.thrustN*Math.sin(aero.clMaxAlphaRad))
    / (input.massKg*GRAVITY_MPS2);
}

function tigerStickFor(load: number, flight: FlightSpec, input: PilotInputs) {
  const {aero, geometry, flcs} = flight;
  const weight = input.massKg * GRAVITY_MPS2;
  const qS = input.dynamicPressurePa * geometry.wingAreaM2;
  const alpha = alphaForNormalForce(load*weight, qS, input.thrustN, aero);
  const speed = Math.max(input.trueAirspeedMps, 30);
  const steady = GRAVITY_MPS2 * (load-input.gravityLoad) / speed;
  const lead = RATE_LEAD * Math.max(0, input.pitchRateRadS-steady);
  const qHat = (steady - lead) * geometry.meanChordM / (2*speed);
  const tail = -(aero.cmZero + aero.cmAlpha*alpha + aero.cmQ*qHat) / aero.cmPitchCommand;
  const control = flcs.pitchControl;
  const gain = control.type === "linkage" ? control.gearingPa / (control.gearingPa+input.dynamicPressurePa) : 1;
  return (tail - input.pitchDatum) / (gain * Math.max(1-input.pitchDatum, 1e-6));
}

function limitStick(flight: FlightSpec, input: PilotInputs) {
  const load = allowableLoad(flight, input);
  const stick = flight.flcs.pilotLimit === "eagle"
    ? eagleStickFor(load + 1 - lerp(clamp(input.gravityLoad, 0, 1), 1, Math.min(Math.abs(input.rollStick), 1)))
    : tigerStickFor(load, flight, input);
  return clamp(stick, 0, 1);
}

// Pilot technique estimate, not part of either control system. Full aft
// game stick is the pull to the overload limit for the present weight,
// fuel and Mach, and full aft travel where lift cannot reach that limit.
// The two blend between 85% and 100% of the available load. On the F-5E
// linkage the pilot also eases off pitch rate above the steady pull rate.
export function pilotPitch(stick: number, flight: FlightSpec, input: PilotInputs) {
  if (!flight.flcs.pilotLimit || stick <= 0) return stick;
  const reach = availableLoad(flight, input) / allowableLoad(flight, input);
  const blend = smooth((reach - FULL_TRAVEL_BELOW) / (1 - FULL_TRAVEL_BELOW));
  if (!blend) return stick;
  return stick * lerp(1, limitStick(flight, input), blend);
}
