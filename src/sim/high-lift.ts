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
import { FULCRUM_LEF, fulcrumExtended, fulcrumReference } from "./fulcrum";
import { FLANKER_LE, flankerReference, flankerRetracted, flankerSchedule } from "./flanker";
import { TIGER_LE_MAX_RAD, TIGER_SWITCH, tigerFlaps, tigerUnits } from "./tiger";

type Air = ReturnType<typeof airData>;
export type WingState = Pick<FlcsState,
  "flapFraction"|"flapSetting"|"flapMode"|"leadingEdgeRad"|"aileronDroopRad"|"approachBlend"|"approachTrimRad"
  |"leadingEdgeLagRad"|"altFlaps"|"leadingEdgeOut"|"leadingEdgeInputs"|"leadingEdgeCm"|"sduLanding"|"canardBrake"|"flapsBlown"
  |"tigerStage"|"tigerHigh"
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
  state:WingState = {}, dt?:number, ground?:WheelSignals, pitchRateRadS = 0,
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
  if (flap.schedule === "tiger") return tigerWing(flight,air,alpha,gear,state,dt);
  let target = flapTarget(flap,selector,air.qbar);
  if (flap.blowUpKnots) {
    const knots = calibratedAirspeedFromMach(air.mach,air.pressurePa) * 3600/1852;
    const [up,down] = flap.blowUpKnots;
    state.flapsBlown = knots >= up || (knots > down && !!(dt !== undefined && state.flapsBlown));
    target = state.flapsBlown ? 0 : Math.min(1,selector);
  }
  state.flapFraction = dt === undefined ? target : moveToward(state.flapFraction ?? 0,target,dt/flap.strokeS);
  const wing = configuredAero(aero,gear,state.flapFraction);
  if (!flap.leadingEdge) return wing;
  let reference:number;
  if (flap.leadingEdge === "fulcrum") {
    const forced = gear > 0 || selector > 0;
    const q = dt === undefined ? 0 : pitchRateRadS;
    const previous = dt === undefined ? undefined : state.leadingEdgeOut;
    const out = fulcrumExtended(previous,alpha,q,air.mach,forced);
    const command = out ? FULCRUM_LEF.downRad : 0;
    const rate = FULCRUM_LEF.downRad/FULCRUM_LEF.strokeS;
    let span = dt ?? 0;
    const before = state.leadingEdgeInputs;
    if (dt !== undefined && before && previous !== undefined && out !== previous && !forced) {
      // Locate the switch inside the last step so the stroke starts on time.
      const at = (t:number) => fulcrumExtended(previous,lerp(before[0],alpha,t),lerp(before[1],q,t),
        lerp(before[2],air.mach,t),false) === out;
      let low = 0, high = 1;
      for (let i = 0; i < 20; i++) {
        const middle = (low+high)/2;
        if (at(middle)) high = middle;
        else low = middle;
      }
      span += (.5-high)*dt;
    }
    state.leadingEdgeOut = out;
    state.leadingEdgeInputs = dt === undefined ? undefined : [alpha,q,air.mach];
    // A settled solution has no switching history. Put the two-position
    // device at the steady reference, so trim keeps the fitted polar.
    state.leadingEdgeRad = dt === undefined ? (out && forced ? command : fulcrumReference(alpha,air.mach,0))
      : moveToward(state.leadingEdgeRad ?? command,command,span*rate);
    reference = fulcrumReference(alpha,air.mach,state.flapFraction);
  } else {
    const kmh = calibratedAirspeedFromMach(air.mach,air.pressurePa) * 3.6;
    const landing = gear > 0 ? 1 : 0;
    const retracted = flankerRetracted(kmh,air.mach,dt === undefined ? undefined : state.leadingEdgeOut);
    state.leadingEdgeOut = retracted;
    const command = landing ? FLANKER_LE.landingRad : retracted ? 0 : flankerSchedule(alpha);
    state.leadingEdgeRad = dt === undefined ? (landing ? command : flankerReference(alpha,kmh,air.mach,0))
      : actuate(state.leadingEdgeRad ?? command,command,FLANKER_LE.rateRadS,dt);
    const fade = flight.flcs.flanker?.takeoffLanding.fadeS ?? 0;
    const mode = dt === undefined || !fade ? landing : lerp(state.sduLanding ?? landing,landing,-Math.expm1(-dt/fade));
    state.sduLanding = Math.abs(mode-landing) < 1e-4 ? landing : mode;
    reference = flankerReference(alpha,kmh,air.mach,state.flapFraction);
  }
  const increment = leadingEdgeIncrement(alpha,state.leadingEdgeRad,reference);
  state.leadingEdgeCm = increment.cm;
  return {...wing, cmZero:wing.cmZero + increment.cm, leadingEdgeIncrement:{cl:increment.cl, cd:increment.cd}};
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

// DCS F-5E-3 flight manual §6.11: AC electric actuators drive both flap
// sets, and a mechanical link to the horizontal tail holds pitch trim as
// they move, so no pitching moment is added. The trailing-edge polar is
// the full 24/20 configuration. The leading edge adds the F-16 TP-1538
// increments only where it differs from 24° per 20° of trailing edge.
// https://www.digitalcombatsimulator.com/upload/iblock/528/DCS%20F-5%D0%95-3%20Flight%20Manual_ENG.pdf#page=108
function tigerWing(flight:FlightSpec, air:Air, alpha:number, gear:number, state:WingState, dt?:number): AeroSpec {
  const {aero} = flight;
  const flap = aero.highLift!;
  const knots = calibratedAirspeedFromMach(air.mach,air.pressurePa) * 3600/1852;
  const program = tigerFlaps(state.flapSetting ?? TIGER_SWITCH.auto,gear,tigerUnits(alpha),knots,air.mach,air.pressurePa,
    state.tigerStage,state.tigerHigh);
  state.tigerStage = program.stage;
  state.tigerHigh = program.high;
  const trailing = program.trailingDeg/20, leading = radians(program.leadingDeg);
  state.flapFraction = dt === undefined ? trailing : moveToward(state.flapFraction ?? 0,trailing,dt/flap.strokeS);
  state.leadingEdgeRad = dt === undefined ? leading
    : moveToward(state.leadingEdgeRad ?? 0,leading,dt*TIGER_LE_MAX_RAD/flap.strokeS);
  const wing = configuredAero(aero,gear,state.flapFraction);
  const increment = leadingEdgeIncrement(alpha,state.leadingEdgeRad,TIGER_LE_MAX_RAD*state.flapFraction);
  return {...wing, leadingEdgeIncrement:{cl:increment.cl, cd:increment.cd}};
}
