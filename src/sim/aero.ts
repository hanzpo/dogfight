import { clamp, degrees, lerp, sample, smooth, solveIncreasing } from "../math";
import { inducedRise } from "./mach-drag";
import { AERO, GEOMETRY, type AeroSpec } from "./config";

export interface AeroCoefficients {
  cl: number;
  cd: number;
  cy: number;
  groundCm: number;
  stalled: boolean;
}

/** The selector sets the maximum requested travel. At higher speeds either
 * schedule the surface back to clean, or limit it by actuator hinge load. */
export function flapTarget(aero: AeroSpec, command: number, qbar: number) {
  const flap = aero.highLift;
  if (!flap || command <= 0) return 0;
  if (qbar <= flap.fullThroughPa) return Math.min(1,command);
  if (flap.cleanAtPa !== undefined) {
    if (qbar >= flap.cleanAtPa) return 0;
    const start = Math.sqrt(flap.fullThroughPa);
    const limit = (Math.sqrt(flap.cleanAtPa) - Math.sqrt(qbar)) / (Math.sqrt(flap.cleanAtPa) - start);
    return Math.min(command,limit);
  }
  return Math.min(command,(flap.fullThroughPa/qbar) ** (flap.hingeExponent ?? 1));
}

/** Both trim and the force solver consume the same polar. The configuration
 * here is actual travel, independent of what the pilot selected. */
export function configuredAero(aero: AeroSpec, gearFraction = 0, flapFraction = 0): AeroSpec {
  const flap = aero.highLift;
  const cd0 = aero.cd0 + gearFraction * aero.gearCd;
  if (!flap || !flapFraction) return gearFraction ? {...aero,cd0} : aero;
  // Incremental profile drag follows the square of the exposed depth.
  const depth = Math.sin(flap.travelRad * flapFraction) / Math.sin(flap.travelRad);
  return {
    ...aero, cd0:cd0 + (flap.profileCd ?? 0)*depth*depth, flapFraction,
    clZero:lerp(aero.clZero,flap.clZero,flapFraction),
    clAlpha:lerp(aero.clAlpha,flap.clAlpha,flapFraction),
    inducedK:lerp(aero.inducedK,flap.inducedK ?? aero.inducedK,flapFraction),
  };
}

/** Interpolate torque coefficients, never the actual angular velocity.
 * Keep the yaw/roll ratio for the two moments from the same surface. */
export function rollAtFlow(aero: AeroSpec, alphaRad: number, mach: number, pressurePa: number): AeroSpec {
  const table = aero.rollResponse;
  if (!table) return aero;
  const { rows, pressuresPa:[low,high], fadeRad:[start,end,retention] } = table;
  const altitude = clamp((pressurePa-low)/(high-low),0,1);
  let i = 1;
  while (i < rows.length-1 && mach > rows[i]![0]) i++;
  const a = rows[i-1]!, b = rows[i]!;
  const t = clamp((mach-a[0])/(b[0]-a[0]),0,1);
  const authority = lerp(lerp(a[1],a[2],altitude),lerp(b[1],b[2],altitude),t);
  const cl = authority * lerp(1,retention,smooth((Math.abs(alphaRad)-start)/(end-start)));
  return {...aero,clRollCommand:cl,cnRollCommand:cl*aero.cnRollCommand/aero.clRollCommand};
}

/** Sample once per step. The table is for longitudinal flow. Its influence
 * vanishes in pure sideslip, in reverse flow and above the subsonic range.
 * Keep the steady force polar and the unsampled airframe spec intact. */
export function aeroAtFlow(aero: AeroSpec, alphaRad: number, betaRad: number, mach: number): AeroSpec {
  const table = aero.rateTable;
  if (!table || mach >= aero.waveDragOnsetMach) return aero;
  const {rows,fullThroughMach} = table;
  const angle = degrees(alphaRad);
  const low = rows[0][0], high = rows[rows.length-1]![0];
  const a = clamp(angle,low,high);
  const machFade = smooth((mach-fullThroughMach)/(aero.waveDragOnsetMach-fullThroughMach));
  // A short table must not impose its last measured rate throughout
  // separated flow. Fade out over one attached-flow interval at most.
  const margin = Math.min(degrees(aero.clMaxAlphaRad),180-Math.abs(a));
  if (Math.abs(angle-a) >= margin) return aero;
  const edgeFade = smooth(Math.abs(angle-a)/margin);
  const weight = (1-machFade) * (1-edgeFade) * Math.cos(betaRad)**2;
  let i = 0, j = rows.length-1;
  while (j-i > 1) {
    const middle = (i+j) >> 1;
    if (a < rows[middle]![0]) j = middle;
    else i = middle;
  }
  const from = rows[i]!, to = rows[j]!;
  const f = (a-from[0])/(to[0]-from[0]);
  const sample = (col:number, fallback:number) => lerp(fallback,lerp(from[col]!,to[col]!,f),weight);
  return {
    ...aero,
    cmAlpha:lerp(aero.cmAlpha,table.cmAlpha ?? aero.cmAlpha,weight),
    czAlphaDot:lerp(aero.czAlphaDot,table.czAlphaDot ?? aero.czAlphaDot,weight),
    cmAlphaDot:lerp(aero.cmAlphaDot,table.cmAlphaDot ?? aero.cmAlphaDot,weight),
    cxQ:sample(1,aero.cxQ), cyP:sample(2,aero.cyP), cyR:sample(3,aero.cyR), czQ:sample(4,aero.czQ),
    clP:sample(5,aero.clP), clR:sample(6,aero.clR), cmQ:sample(7,aero.cmQ),
    cnP:sample(8,aero.cnP), cnR:sample(9,aero.cnR),
  };
}

// Beyond the measured envelope this is a continuous approximation. A
// separated plate has zero lift broadside and opposite lift in reverse.
function separation(alpha: number, peak: number) {
  return smooth((Math.abs(alpha) - peak) / (Math.PI/3 - peak));
}

/** Cubic Hermite rise in CL, with endpoint slopes normalized by the
 * secant. For a > 0, b >= 0 and a+b <= 3 the interior slope is positive. */
function liftRise(angle: number, width: number, rise: number, startSlope: number, endSlope = 0) {
  const x = angle / width;
  const a = startSlope * width / rise;
  const b = endSlope * width / rise;
  return rise * (x * (a + x * (3 - 2*a - b + x * (a + b - 2))));
}

/** Match the slope on both sides of each join, reaching zero slope at
 * each peak. The controller can invert the entire attached interval. */
export function liftCoefficient(alphaRad: number, aero: AeroSpec = AERO): number {
  const peak = aero.clMaxAlphaRad;
  const magnitude = Math.abs(alphaRad);
  const sign = alphaRad < 0 ? -1 : 1;
  const limit = sign * aero.clMax;
  if (magnitude > peak) {
    const detached = aero.clSeparated * Math.sin(2 * alphaRad);
    return lerp(limit, detached, separation(alphaRad, peak));
  }
  const knot = aero.liftKnot;
  if (knot && magnitude < knot.alphaRad) {
    return aero.clZero + sign * liftRise(magnitude,knot.alphaRad,knot.deltaCl,aero.clAlpha,knot.slope);
  }
  const start = knot?.alphaRad ?? 0;
  const base = aero.clZero + sign * (knot?.deltaCl ?? 0);
  return base + sign * liftRise(magnitude-start,peak-start,Math.abs(limit-base),knot?.slope ?? aero.clAlpha);
}

/** Invert the attached branch of qS CL + T sin(alpha). Both inputs may
 * be divided by weight for a requested load, or by qS for a coefficient. */
export function alphaForNormalForce(
  force: number, qS: number, thrust: number, aero: AeroSpec,
): number {
  const peak = aero.clMaxAlphaRad;
  const atZero = qS * aero.clZero;
  if (force === atZero) return 0;
  return solveIncreasing(force < atZero ? -peak : 0, force < atZero ? 0 : peak,
    alpha => qS*liftCoefficient(alpha,aero) + thrust*Math.sin(alpha) - force, 28);
}

export function alphaForLiftCoefficient(cl: number, aero: AeroSpec = AERO): number {
  return alphaForNormalForce(cl,1,0,aero);
}

export function waveDrag(mach: number, aero: AeroSpec = AERO): number {
  if (mach <= aero.waveDragOnsetMach) return 0;
  if (mach <= aero.waveDragPeakMach) {
    const t = (mach - aero.waveDragOnsetMach) / (aero.waveDragPeakMach - aero.waveDragOnsetMach);
    return aero.waveDragPeak * t * t * (3 - 2 * t);
  }
  const decay = Math.exp(-(mach - aero.waveDragPeakMach) / 0.9);
  return aero.waveDragSupersonicFloor + (aero.waveDragPeak - aero.waveDragSupersonicFloor) * decay;
}

/** Smoothly lose the ground increment by one span above the surface. */
function groundProximity(heightAboveGroundM: number, spanM: number) {
  return (1 - clamp(heightAboveGroundM/spanM,0,1)) ** 2;
}

function dragFromLiftCoefficient(cl: number, mach: number, aero: AeroSpec = AERO, groundFactor = 1): number {
  const table = aero.dragPolar;
  const cl2 = cl * cl;
  if (!table || mach <= table.mach[0]!) {
    return aero.cd0 + waveDrag(mach,aero) + inducedRise(mach,aero.inducedK) * cl2 * groundFactor;
  }
  const { mach:axis, clSquared, cd } = table;
  // Interpolate in CL² so a parabolic polar stays parabolic. Extend the
  // final slope for higher loads. Camber introduces signed lift drag.
  let i = 1;
  while (i < clSquared.length - 1 && cl2 > clSquared[i]!) ++i;
  const t = (cl2-clSquared[i-1]!) / (clSquared[i]!-clSquared[i-1]!);
  const zero = sample(mach,axis,cd[0]!);
  const lower = i === 1 ? zero : sample(mach,axis,cd[i-1]!);
  const total = lerp(lower,sample(mach,axis,cd[i]!),t);
  // Gear and flap drag remain in cd0. Ground effect acts on induced drag.
  const camber = table.linear ? cl * sample(mach,axis,table.linear) : 0;
  const delta = zero - cd[0]![0]! + camber + (total-zero) * groundFactor;
  const w = smooth((mach-axis[0]!) / (axis[1]!-axis[0]!));
  return aero.cd0 + lerp(aero.inducedK*cl2*groundFactor,delta,w);
}

export function coefficients(
  alphaRad: number,
  betaRad: number,
  mach: number,
  heightAboveGroundM: number,
  aero: AeroSpec = AERO,
  spanM: number = GEOMETRY.wingSpanM,
  sinkMps = 0,
): AeroCoefficients {
  const proximity = groundProximity(heightAboveGroundM,spanM);
  const attached = 1 - separation(alphaRad, aero.clMaxAlphaRad);
  // Alpha is undefined in pure lateral flow. Remove all dependence on
  // its value as the longitudinal flow approaches zero.
  const longitudinal = Math.cos(betaRad) ** 2;
  const free = liftCoefficient(alphaRad,aero);
  const ground = aero.highLift?.ground;
  const deployed = ground ? aero.flapFraction ?? 0 : 0;
  const liftFactor = 1 + lerp(.08,ground?.clGain ?? 0,deployed) * proximity;
  const liftIncrement = (ground?.clIncrement ?? 0) * proximity * deployed * attached;
  let cl = (free * liftFactor + liftIncrement) * longitudinal;
  const induced = 1 - lerp(.30,ground?.inducedRelief ?? .30,deployed) * proximity;
  // Increased static margin near the surface gives a nose-down moment at
  // positive lift. The extra term fades out with attached longitudinal flow.
  const moment = ground?.moment;
  let groundCm = moment && deployed && proximity
    ? -moment.marginChange * Math.max(0,free-moment.pivotCl) * Math.min(1,proximity/moment.referenceProximity)
      * deployed * longitudinal * attached
    : 0;
  const pressureDrag = aero.cdBroadside * Math.sin(alphaRad) ** 2 * (1 - attached) * longitudinal;
  const sideslipDrag = 1.35 * (1 - longitudinal);
  let polar = dragFromLiftCoefficient(cl,mach,aero,induced);
  const dynamic = aero.dynamicGround;
  if (dynamic && heightAboveGroundM < dynamic.contactHeightM + spanM && free > 0) {
    // Measured increments already include the drag change from altered
    // circulation. Blend the two complete polars to avoid counting it twice.
    const descent = clamp(sinkMps/.3048,...dynamic.sinkFps);
    const inverse = 1/(1+descent);
    const fade = smooth(free/dynamic.referenceCl) * attached;
    const clearance = clamp((heightAboveGroundM-dynamic.contactHeightM)/spanM,0,1);
    const effect = (1-clearance)**3 * longitudinal;
    const baseline = free * longitudinal;
    const lift = dynamic.lift[0] + dynamic.lift[1]*inverse;
    const drag = dynamic.drag[0] + dynamic.drag[1]*descent;
    const pitch = lerp(dynamic.pitch[0],dynamic.pitch[1],aero.flapFraction ?? 0)*inverse;
    cl = lerp(cl,baseline + effect*lift,fade);
    polar = lerp(polar,dragFromLiftCoefficient(baseline,mach,aero) + effect*drag,fade);
    groundCm = lerp(groundCm,effect*pitch,fade);
  }
  const cd = polar + pressureDrag + sideslipDrag;
  const cy = aero.cyBeta * Math.sin(betaRad) * Math.cos(betaRad);
  return { cl, cd, cy, groundCm, stalled: Math.abs(alphaRad) > aero.clMaxAlphaRad };
}

export interface MomentCoefficients {
  roll: number;
  pitch: number;
  yaw: number;
}

export function momentCoefficients(
  alphaRad: number,
  betaRad: number,
  pHat: number,
  qHat: number,
  rHat: number,
  pitchCommand: number,
  rollCommand: number,
  yawCommand: number,
  aero: AeroSpec = AERO,
  alphaDotHat = 0,
): MomentCoefficients {
  // A departure flag has hysteresis. It must never switch the physical
  // forces discontinuously as a sensor crosses a threshold.
  const spanFlow = Math.cos(betaRad) ** 2;
  const attached = 1 - separation(alphaRad, aero.clMaxAlphaRad);
  const lateral = smooth((Math.abs(betaRad) - aero.betaDepartureRad) / .3);
  const eff = .20 + .80 * attached * spanFlow * (1 - .75*lateral);
  const cnBeta = aero.cnBeta * (1 - 2.4*lateral);
  const incidence = lerp(.5 * Math.sin(2 * alphaRad), alphaRad, attached);
  const pitch =
    (aero.cmZero + aero.cmAlpha * incidence) * spanFlow +
    aero.cmQ * qHat + aero.cmAlphaDot * alphaDotHat + aero.cmPitchCommand * pitchCommand * eff;
  const roll =
    aero.clBeta * betaRad +
    aero.clP * pHat +
    aero.clR * rHat +
    (aero.clRollCommand * rollCommand + aero.clYawCommand * yawCommand) * eff;
  const yaw =
    cnBeta * betaRad +
    aero.cnP * pHat +
    aero.cnR * rHat +
    (aero.cnYawCommand * yawCommand + aero.cnRollCommand * rollCommand) * eff;
  return { roll, pitch, yaw };
}
