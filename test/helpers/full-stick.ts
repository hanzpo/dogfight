import { Vector3 } from "three";
import { createAircraft } from "../../src/sim/aircraft";
import type { AirframeId } from "../../src/sim/airframes";
import { FLIGHT_DT } from "../../src/sim/config";
import { stepAircraft } from "../../src/sim/flight-model";
import { startInFlight } from "../../src/sim/trim";
import type { AircraftState } from "../../src/sim/types";

export const FULL_STICK_POINTS = [
  [250,1500],[330,1500],[400,3000],[450,8000],[200,3000],[150,1500],[300,6000],[350,300],
] as const;

/** Trim level at full power, then hold the stick on the aft stop. */
export function fullAftStick(
  id: AirframeId, speedMps: number, altitudeM: number, seconds = 5, stick = 1, roll = 0,
  limit?: (jet: AircraftState) => number,
) {
  const jet = createAircraft({id:"pull",team:"blue",headingDeg:0,position:new Vector3(0,altitudeM,0)},id);
  startInFlight(jet,speedMps);
  jet.commandedControls = {pitch:stick,roll,yaw:0,throttle:1,fire:false};
  let peak = -Infinity, alpha = 0, onset = Infinity, excess = -Infinity;
  for (let i=0;i<seconds/FLIGHT_DT;i++) {
    stepAircraft(jet,FLIGHT_DT,{groundHeightM:-1e4,weightOnWheels:false});
    peak = Math.max(peak,jet.loadFactor);
    alpha = Math.max(alpha,jet.aoaRad);
    if (limit) excess = Math.max(excess,jet.loadFactor-limit(jet));
    if (onset === Infinity && jet.loadFactor >= 8.5) onset = (i+1)*FLIGHT_DT;
  }
  return {peak, alpha, onset, excess, jet};
}
