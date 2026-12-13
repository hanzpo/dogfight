import { moveToward, radians } from "../math";
import { configuredAero } from "./aero";
import type { airData } from "./air-data";
import type { AeroSpec, FlightSpec, HighLiftSpec } from "./config";
import { actuate, type FlcsState } from "./flcs";
import { hornetAero, hornetFlaps } from "./hornet";

type Air = ReturnType<typeof airData>;
export type WingState = Pick<FlcsState,"flapFraction"|"flapSetting"|"flapMode"|"leadingEdgeRad"|"aileronDroopRad">;

/** A passive actuator can be limited by either its speed schedule or the hinge load. */
export function flapTarget(flap:Extract<HighLiftSpec,{schedule?:undefined}>, command:number, qbar:number) {
  if (command <= 0) return 0;
  if (qbar <= flap.fullThroughPa) return Math.min(1,command);
  if (flap.cleanAtPa !== undefined) {
    if (qbar >= flap.cleanAtPa) return 0;
    const start = Math.sqrt(flap.fullThroughPa);
    const limit = (Math.sqrt(flap.cleanAtPa) - Math.sqrt(qbar)) / (Math.sqrt(flap.cleanAtPa) - start);
    return Math.min(command,limit);
  }
  return Math.min(command,(flap.fullThroughPa/qbar) ** (flap.hingeExponent ?? 1));
}

/** The same program runs at each candidate incidence during trim and once
 * per physics tick. Without a time step, solve for settled positions. */
export function wingAt(
  flight:FlightSpec, air:Air, alpha:number, gear:number, selector:number, wheels:boolean,
  state:WingState = {}, dt?:number,
): AeroSpec {
  const {aero,surfaces} = flight;
  const flap = aero.highLift;
  if (!flap) return configuredAero(aero,gear);
  if (flap.schedule === "hornet") {
    const program = hornetFlaps(selector,alpha,air.mach,air.pressurePa,wheels);
    state.flapSetting = selector;
    state.flapMode = program.mode;
    // NASA TM-107601 table 8.7. Both flap drives slew at 18°/s with
    // 1/20 s lag. Symmetric aileron droop uses the faster roll actuators.
    const rate = flap.travelRad/flap.strokeS;
    const travel = (actual:number, target:number) =>
      dt === undefined ? radians(target) : actuate(actual,radians(target),rate,dt,1/20);
    const trailing = travel((state.flapFraction ?? 0)*flap.travelRad,program.trailing);
    state.flapFraction = trailing/flap.travelRad;
    state.leadingEdgeRad = travel(state.leadingEdgeRad ?? 0,program.leading);
    const droop = radians(program.droop);
    state.aileronDroopRad = dt === undefined ? droop : actuate(state.aileronDroopRad ?? 0,droop,
      surfaces.aileronRateRadS,dt,surfaces.actuatorLag?.roll);
    return hornetAero(aero,gear,alpha,program,state.leadingEdgeRad,trailing,state.aileronDroopRad);
  }
  const target = flapTarget(flap,selector,air.qbar);
  state.flapFraction = dt === undefined ? target : moveToward(state.flapFraction ?? 0,target,dt/flap.strokeS);
  return configuredAero(aero,gear,state.flapFraction);
}
