import { clamp, degrees, lerp, radians, sample, smooth } from "../math";
import { configuredAero } from "./aero";
import { calibratedAirspeedFromMach, impactRatio } from "./atmosphere";
import type { AeroSpec } from "./config";
import type { FlcsState } from "./flcs";

// A1-F18AC-NFM-000 §2.8.4, fig. 2-15. Breakpoints and impact-pressure
// relief from NASA TM-107601, fig. 9.2(d–h), for the baseline F-18.
// https://www.vmfa251.org/pdffiles/F18-ABCD-000.pdf#page=127
// https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=97
const PSF = 47.88026;
const rise = (x:number, low:number, high:number) => clamp((x-low)/(high-low),0,1);

export function hornetFlaps(
  selector:number, alphaRad:number, mach:number, pressurePa:number, wheels:boolean,
) {
  const alpha = degrees(alphaRad);
  const impact = impactRatio(mach) * pressurePa / PSF;
  const knots = calibratedAirspeedFromMach(mach,pressurePa) * 3600/1852;

  // AUTO is a manoeuvring schedule. The leading edge stays out at high
  // incidence while the trailing edge retracts again beyond the plateau.
  const offset = 3.4 * rise(mach,.76,.88);
  const autoLeading = Math.min(
    34 * rise(alpha,offset,offset+25.6),
    lerp(34,6,rise(impact,260,950)),
    sample(mach,[.93,.95,1,1.05,1.1,1.15],[34,31,25,15,7.5,0]),
  );
  const blend = rise(mach,.6,.9);
  const peak = lerp(17,9,blend) * (1-rise(mach,.9,1.05));
  const start = lerp(12.1,6.4,blend), end = lerp(13.5,13.2,blend);
  const autoTrailing = Math.min(
    peak * (rise(alpha,0,start) - rise(alpha,end,end+start)),
    lerp(17,5,rise(impact,600,835)),
  );

  // HALF and FULL share the leading-edge schedule and the first 30° of droop.
  // The manual gives 12° on wheels and a 17° reference at 8.1°.
  // Interpolate the approach schedule and estimate the relief knees
  // above the highest charted approach speeds (FULL 149, HALF 161).
  const mode = selector === 0 || (!wheels && knots >= 250) ? "AUTO" : selector === 1 ? "FULL" : "HALF";
  const approachLeading = clamp(12 + alpha * 5/8.1,0,34);
  const approach = mode === "AUTO" ? 0 : wheels ? 1 : smooth((250-knots)/10);
  const half = mode === "AUTO" ? 0 : wheels ? 1 : 1-rise(knots,200,250);
  const extra = mode !== "FULL" ? 0 : wheels ? 1 : 1-rise(knots,165,200);
  const leading = wheels ? approach*12 : lerp(autoLeading,approachLeading,approach);
  const trailing = lerp(wheels ? 0 : autoTrailing,30,half) + 15*extra;
  const droop = 30*half + 12*extra;
  return {mode, approach, leading, trailing, droop, autoLeading, autoTrailing, approachLeading} as const;
}

// NASA TM-102692 figures 17–18. Small-perturbation derivatives per radian
// read from the solid wind-tunnel curves. Reference them
// to the scheduled wing and the two approach polars already in the model.
// https://ntrs.nasa.gov/api/citations/19900019262/downloads/19900019262.pdf#page=58
const AOA = [4,8,16,24,28,32,40,48,56,60];
const CZ_TEF = [-.92,-.92,-.89,-.79,-.74,-.69,-.63,-.57,-.47,-.41];
const CM_TEF = [.16,.148,.125,.09,.073,.063,.075,.082,.087,.093];
const CZ_LEF = [.125,.116,.097,.061,.018,-.006,-.006,.002,-.04,-.085];
const CM_LEF = [-.12,-.126,-.12,-.086,-.08,-.07,-.035,-.012,-.012,-.006];

/** Infer the landing contribution from measured outboard droop. The
 * inboard flaps and leading edges have slower actuators. Their error from
 * that reference changes both normal force and pitching moment. A switch
 * movement alone cannot change the aerodynamic coefficients. */
export function hornetAero(
  aero:AeroSpec, gear:number, alphaRad:number, program:ReturnType<typeof hornetFlaps>,
  leadingRad:number, trailingRad:number, droopRad:number,
) {
  const droop = degrees(droopRad);
  const half = clamp(droop/30,0,1);
  const extra = clamp((droop-30)/12,0,1);
  const wing = configuredAero(aero,gear,(30*half + 15*extra)/45);
  const df = trailingRad - radians(lerp(program.autoTrailing,30,half) + 15*extra);
  const dl = leadingRad - radians(lerp(program.autoLeading,program.approachLeading,half));
  const alpha = degrees(alphaRad);
  const dcZ = sample(alpha,AOA,CZ_TEF)*df + sample(alpha,AOA,CZ_LEF)*dl;
  const dcM = sample(alpha,AOA,CM_TEF)*df + sample(alpha,AOA,CM_LEF)*dl;
  const attached = 1 - smooth((Math.abs(alpha)-35)/25);
  return {
    ...wing,
    clZero: wing.clZero - dcZ*Math.cos(alphaRad)*attached,
    cmZero: wing.cmZero + dcM*attached,
  };
}

// A1-F18AC-NFM-000 §§2.8.2.8, 8.2.5 and 11.1.2. The landing law
// holds a reference incidence, with increasing force per degree beyond
// 12° and about 25° available at the aft stop. The gradient is estimated.
// https://www.vmfa251.org/pdffiles/F18-ABCD-000.pdf#page=433
export function approachIncidence(stick:number, trimRad:number) {
  const trim = degrees(trimRad);
  if (stick < 0) return radians(lerp(trim,-12,-stick));
  // Model stick force as piecewise linear in incidence. Double the
  // force gradient above the knee, then invert to recover incidence.
  const force = lerp(trim+Math.max(0,trim-12),12 + 2*(25-12),stick);
  return radians(force < 12 ? force : 12 + (force-12)/2);
}

/** Trim changes the reference, never the aircraft's pitch or its velocity.
 * A short hat input is a tenth of a degree. Slew after the initial tap. */
export function trimApproach(
  state:FlcsState, direction:number, dt:number, [low,high]:readonly [number,number] = [radians(4),radians(12)],
) {
  if (state.approachTrimRad === undefined || state.flapMode === "AUTO" || !direction) {
    state.trimHoldS = 0;
    return;
  }
  const held = Math.sign(state.trimHoldS ?? 0) === direction ? Math.abs(state.trimHoldS!) : 0;
  const slew = Math.max(0,held+dt-.22) - Math.max(0,held-.22);
  const increment = (held ? 0 : .1) + 1.6*slew;
  state.approachTrimRad = clamp(state.approachTrimRad+radians(direction*increment),low,high);
  state.trimHoldS = direction*(held+dt);
}
