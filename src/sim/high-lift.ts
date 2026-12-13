import { clamp, lerp, moveToward, radians } from "../math";
import { configuredAero } from "./aero";
import type { airData } from "./air-data";
import { calibratedAirspeedFromMach } from "./atmosphere";
import type { AeroSpec, FlightSpec } from "./config";
import { deltaWing } from "./delta-edge";
import { actuate, type FlcsState } from "./flcs";
import { hornetAero, hornetFlaps } from "./hornet";
import {
  flaperonFraction, LEADING_EDGE, leadingEdgeIncrement, leadingEdgeLead, leadingEdgeSchedule, takeoffLandingGains,
} from "./viper";

type Air = ReturnType<typeof airData>;
export type WingState = Pick<FlcsState,
  "flapFraction"|"flapSetting"|"flapMode"|"leadingEdgeRad"|"aileronDroopRad"|"approachBlend"|"approachTrimRad"
  |"leadingEdgeLagRad"|"altFlaps"|"canardBrake"
> & Partial<Pick<FlcsState,"commandedAlphaRad">>;
export interface WheelSignals {
  mainLegs: number;
  mainWheelSpeedMps: number;
  idle: boolean;
  noseLeg?: boolean;
}

/** A passive actuator can be limited by either its speed schedule or the hinge load. */
export function flapTarget(
  flap:{fullThroughPa:number; cleanAtPa?:number; hingeExponent?:number}, command:number, qbar:number,
) {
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
  state:WingState = {}, dt?:number, ground?:WheelSignals,
): AeroSpec {
  const {aero,surfaces} = flight;
  const flap = aero.highLift;
  if (!flap) return aero.leadingEdge ? deltaWing(flight,air,alpha,gear,state,dt,ground) : configuredAero(aero,gear);
  if (flap.schedule === "hornet") {
    const program = hornetFlaps(selector,alpha,air.mach,air.pressurePa,wheels);
    state.flapSetting = selector;
    state.flapMode = program.mode;
    // §11.1.1 gives approximately 240 KCAS for the flight control
    // changeover, §2.8.4 gives 250 for the light. Fade control commands
    // across that band and filter a pilot switch change separately.
    const mix = state.approachBlend ?? program.approach;
    state.approachBlend = dt === undefined ? program.approach
      : lerp(mix,program.approach,-Math.expm1(-dt/.45));
    if (program.approach > 0) {
      // Aircraft already in trim start in balance. On entering approach
      // in flight, pick up the measured incidence within the trim range.
      state.approachTrimRad ??= wheels ? radians(6)
        : dt === undefined ? alpha : clamp(alpha,radians(4),radians(12));
    } else if (!selector && state.approachBlend < 1e-6) {
      state.approachTrimRad = undefined;
    }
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
  if (flap.schedule === "viper") return viperWing(flight,air,alpha,gear,selector > 0,state,dt,ground);
  const target = flapTarget(flap,selector,air.qbar);
  state.flapFraction = dt === undefined ? target : moveToward(state.flapFraction ?? 0,target,dt/flap.strokeS);
  return configuredAero(aero,gear,state.flapFraction);
}

function viperWing(
  flight:FlightSpec, air:Air, alpha:number, gear:number, handle:boolean, state:WingState, dt?:number,
  ground?:WheelSignals,
): AeroSpec {
  const {aero,flcs} = flight;
  const knots = calibratedAirspeedFromMach(air.mach,air.pressurePa) * 3600/1852;
  const altFlaps = !!state.altFlaps;
  const target = flaperonFraction(handle || altFlaps,knots);
  state.flapFraction = dt === undefined ? target : moveToward(state.flapFraction ?? 0,target,dt/aero.highLift!.strokeS);
  const gains = takeoffLandingGains(handle,altFlaps,knots) ? 1 : 0;
  const blend = dt === undefined ? gains : lerp(state.approachBlend ?? (state.leadingEdgeRad === undefined ? gains : 0),gains,-Math.expm1(-dt/.5));
  state.approachBlend = gains || blend >= 1e-6 ? blend : undefined;
  const law = flcs.takeoffLanding;
  if (law && gains) {
    const [low,high] = law.trimRad;
    state.approachTrimRad ??= dt === undefined && !ground ? clamp(alpha,low,high) : law.breakRad;
    if (ground && ground.mainWheelSpeedMps >= LEADING_EDGE.spinUpMps) state.approachTrimRad = law.breakRad;
  } else if (state.approachBlend === undefined) {
    state.approachTrimRad = undefined;
  }
  const ratio = air.pressurePa > 0 ? air.qbar/air.pressurePa : 0;
  const {lag,lead} = dt === undefined ? {lag:alpha,lead:alpha} : leadingEdgeLead(alpha,state.leadingEdgeLagRad ?? alpha,dt);
  state.leadingEdgeLagRad = lag;
  const hold = !!ground && (ground.mainLegs >= 2 || (ground.idle && ground.mainWheelSpeedMps > LEADING_EDGE.spinUpMps));
  const command = hold ? LEADING_EDGE.upRad : leadingEdgeSchedule(lead,ratio);
  state.leadingEdgeRad = dt === undefined ? command
    : actuate(state.leadingEdgeRad ?? command,command,LEADING_EDGE.rateRadS,dt,LEADING_EDGE.lagS);
  const wing = configuredAero(aero,gear,state.flapFraction);
  const increment = leadingEdgeIncrement(alpha,state.leadingEdgeRad,leadingEdgeSchedule(alpha,ratio));
  return {...wing, cmZero:wing.cmZero + increment.cm, leadingEdgeIncrement:{cl:increment.cl, cd:increment.cd}};
}
