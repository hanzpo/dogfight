import {
  F16_CG,
  F16_FLIGHT,
  FLCS,
  GUN,
  MISSILE,
  NOZZLE,
  SURFACES,
  type AxisControl,
  type FlightSpec,
  type GunSpec,
  type MissileSpec,
} from "./config";
import { EAGLE_DRAG, flankerDrag, fulcrumDrag, gripenDrag, hornetDrag, mirageDrag, tigerDrag } from "./mach-drag";
import {
  AL31_DRY, AL31_MAX, EAGLE_MAX, F404_DRY, F404_MAX, FULCRUM_MAX, MIRAGE_DRY, MIRAGE_MAX, TIGER_MAX,
} from "./thrust-curves";
import { J10_FLIGHT } from "./j10-flight";
import { CANARD_BRAKE, LEADING_EDGE_FLAP } from "./gripen";
import { SLATS } from "./mirage";
import { massProperties } from "./mass-properties";
import { aero, deltaLift, engine, flcs, geometry, inducedK, scaledMass } from "./flight-spec";
import { GRAVITY_MPS2, pressureAtKeas } from "./atmosphere";
import {
  F5_LOW_SPEED_RATES, F15_LOW_SPEED_RATES, FA18_LOW_SPEED_RATES, GRIPEN_LOW_SPEED_RATES,
  MIG29_LOW_SPEED_RATES, MIG29_ROLL, MIRAGE_LOW_SPEED_RATES, SU27_LOW_SPEED_RATES,
} from "./subsonic-rates";
import { HIT_VOLUMES, type HitVolume } from "./damage";
import { radians } from "../math";

export const COMBAT_AIRFRAME_IDS = ["f16c", "mig29a", "fa18c", "f15c", "su27s", "m2000c", "f5e", "jas39c", "j10a"] as const;
export const AIRFRAME_IDS = COMBAT_AIRFRAME_IDS;
export type AirframeId = (typeof AIRFRAME_IDS)[number];

/** Body axes, metres: right, up, nose. The model's origin is the middle of its length. */
export type BodyPoint = readonly [number, number, number];

/** What the stand-in model is built from until a real one is dropped in. */
export interface PlaceholderShape {
  fuselageRadiusM: number;
  wing: "trapezoid" | "delta";
  /** Leading-edge root, back from the nose, as a fraction of length. */
  wingRootAt: number;
  wingRootChordM: number;
  wingTipChordM: number;
  wingSweepDeg: number;
  tailplane: boolean;
  fins: 1 | 2;
  finCantDeg: number;
  finHeightM: number;
  canards: boolean;
}

export interface Airframe extends FlightSpec {
  id: AirframeId;
  name: string;
  /** The kind of fight it wins, in two or three words. */
  role: string;
  gun: GunSpec;
  /** Every muzzle of a multi-gun fit, fired in turn. The gun's own muzzle when not given. */
  muzzles?: readonly BodyPoint[];
  missile: MissileId;
  /** Heat against an F-16 at the same power: engine count, size and how hot they run. */
  infrared: number;
  nozzles: readonly BodyPoint[];
  nozzleRadiusM: number;
  /** Launch rails in the order they are fired. */
  rails: readonly BodyPoint[];
  /** A pylon this tall rises from each missile's back to the wing, for rails that hang under it. */
  pylonHeightM?: number;
  cockpitEye: BodyPoint;
  /**
   * Centre of gravity on the model. Nozzles, rails, the cockpit eye, the gun
   * muzzle and hit volumes are all given on the model, as measured off it;
   * `fromModel` turns them into positions from the centre of gravity, which
   * is the point the simulation moves and turns about.
   */
  cg: BodyPoint;
  /** Hit volumes placed on the model; the F-16's, stretched, when not given. */
  hitVolumes?: readonly HitVolume[];
  /** A real model at this path replaces the placeholder: nose along +z, up +y, metres, origin mid-length. */
  model?: string;
  /** Turns a model that was exported facing another way, so its source file need not change. */
  modelYawDeg?: number;
  placeholder: PlaceholderShape;
}

// ---------------------------------------------------------------- guns

const BK27 = {
  ...GUN,
  name: "BK-27",
  damageScale: 1.7,
  ammunition: 120,
  ratePerSecond: 28,
  tracerEvery: 4,
  muzzleVelocityMps: 1_025,
  projectileMassKg: 0.26,
  projectileDiameterM: 0.027,
  ballisticCoefficientG1: 0.55,
  dispersionRad1Sigma: 0.0021,
  spinUpSeconds: 0.03,
  initialRateFraction: 1,
  muzzleOffsetM: [-0.6, -0.2, 2.8] as const,
} satisfies GunSpec;

export const GUNS = {
  m61: GUN,
  gsh301: {
    ...GUN,
    name: "GSh-30-1",
    damageScale: 2.3,
    ammunition: 150,
    ratePerSecond: 25,
    muzzleVelocityMps: 860,
    projectileMassKg: 0.39,
    projectileDiameterM: 0.03,
    ballisticCoefficientG1: 0.62,
    dispersionRad1Sigma: 0.0024,
    // A single barrel fires at full rate at once; there is nothing to spin up.
    spinUpSeconds: 0.03,
    initialRateFraction: 1,
    tracerEvery: 4,
    muzzleOffsetM: [0.9, 0.35, 3.6] as const,
  },
  defa554: {
    ...GUN,
    name: "2× DEFA 554",
    damageScale: 1.9,
    ammunition: 250,
    // Two guns at their high rate of 1,800 rounds a minute each.
    ratePerSecond: 60,
    tracerEvery: 4,
    muzzleVelocityMps: 815,
    projectileMassKg: 0.24,
    projectileDiameterM: 0.03,
    ballisticCoefficientG1: 0.5,
    dispersionRad1Sigma: 0.0026,
    spinUpSeconds: 0.03,
    initialRateFraction: 1,
    muzzleOffsetM: [0, -0.5, 2.5] as const,
  },
  m39: {
    ...GUN,
    name: "2× M39A2",
    damageScale: 1,
    ammunition: 560,
    ratePerSecond: 50,
    muzzleVelocityMps: 1_030,
    dispersionRad1Sigma: 0.0024,
    spinUpSeconds: 0.03,
    initialRateFraction: 1,
    muzzleOffsetM: [0, 0.3, 5.5] as const,
  },
  bk27: BK27,
  type233: {
    ...BK27,
    name: "Type 23-3",
    damageScale: 1.3,
    ammunition: 200,
    ratePerSecond: 57,
    muzzleVelocityMps: 715,
    projectileMassKg: 0.175,
    projectileDiameterM: 0.023,
  },
} satisfies Record<string, GunSpec>;

// ---------------------------------------------------------------- missiles

const { rails: _rails, ...AIM9M } = MISSILE;

/**
 * Every missile is held to an AIM-9M's seeker or a little either side of it,
 * so none of them hands its carrier the merge. The R-73's real sight could
 * look far off the nose from a helmet; this one cannot.
 */
export const MISSILES = {
  aim9m: AIM9M,
  aim9p: {
    ...AIM9M,
    name: "AIM-9P",
    gimbalLimitRad: radians(30),
    acquisitionConeRad: radians(4.5),
    lockRangeReferenceM: 6_500,
    flareSusceptibility: 1.3,
    thrustN: 8_000,
    rangeFactor: 0.9,
  },
  r60m: {
    ...AIM9M,
    name: "R-60M",
    launchMassKg: 44,
    propellantKg: 13,
    thrustN: 5_600,
    burnS: 4,
    referenceAreaM2: Math.PI * 0.06 * 0.06,
    normalForceMax: 20,
    structuralLimitG: 42,
    lockRangeReferenceM: 7_000,
    fuzeRadiusM: 5,
    lethalRadiusM: 8,
    flareSusceptibility: 1.2,
    rangeFactor: 0.7,
  },
  // Held to the AIM-9M outright: with a longer motor and a helmet sight it
  // made the Su-27 the best jet in any missile fight.
  r73: {
    ...AIM9M,
    name: "R-73",
  },
  magic2: {
    ...AIM9M,
    name: "Magic II",
    launchMassKg: 89,
    propellantKg: 27,
    thrustN: 8_900,
    normalForceMax: 20,
    structuralLimitG: 45,
    rangeFactor: 0.95,
  },
  irist: {
    ...AIM9M,
    name: "IRIS-T",
    launchMassKg: 87,
    normalForceMax: 22,
    structuralLimitG: 50,
    flareSusceptibility: 0.7,
  },
  aim7m: {
    ...AIM9M,
    name: "AIM-7M",
    launchMassKg: 231,
    propellantKg: 60,
    thrustN: 20_000,
    burnS: 7,
    referenceAreaM2: Math.PI * 0.1015 * 0.1015,
    normalForceMax: 16,
    structuralLimitG: 25,
    navigationGain: 3.5,
    gimbalLimitRad: radians(50),
    trackRateLimitRadS: radians(20),
    fuzeRadiusM: 12,
    lethalRadiusM: 15,
    maxFlightS: 75,
    minGuidedSpeedMps: 200,
    rangeFactor: 4,
  },
  r27r: {
    ...AIM9M,
    name: "R-27R",
    launchMassKg: 253,
    propellantKg: 70,
    thrustN: 27_000,
    burnS: 6,
    referenceAreaM2: Math.PI * 0.115 * 0.115,
    normalForceMax: 16,
    structuralLimitG: 25,
    navigationGain: 3.5,
    gimbalLimitRad: radians(50),
    trackRateLimitRadS: radians(20),
    fuzeRadiusM: 12,
    lethalRadiusM: 15,
    maxFlightS: 75,
    minGuidedSpeedMps: 200,
    rangeFactor: 4,
  },
  r27er: {
    ...AIM9M,
    name: "R-27ER",
    launchMassKg: 350,
    propellantKg: 120,
    thrustN: 35_000,
    burnS: 8,
    referenceAreaM2: Math.PI * 0.13 * 0.13,
    normalForceMax: 15,
    structuralLimitG: 25,
    navigationGain: 3.5,
    gimbalLimitRad: radians(50),
    trackRateLimitRadS: radians(20),
    fuzeRadiusM: 12,
    lethalRadiusM: 15,
    maxFlightS: 90,
    minGuidedSpeedMps: 200,
    rangeFactor: 5.5,
  },
  super530d: {
    ...AIM9M,
    name: "Super 530D",
    launchMassKg: 270,
    propellantKg: 75,
    thrustN: 28_000,
    burnS: 6,
    referenceAreaM2: Math.PI * 0.1315 * 0.1315,
    normalForceMax: 16,
    structuralLimitG: 25,
    navigationGain: 3.5,
    gimbalLimitRad: radians(50),
    trackRateLimitRadS: radians(20),
    fuzeRadiusM: 12,
    lethalRadiusM: 15,
    maxFlightS: 75,
    minGuidedSpeedMps: 200,
    rangeFactor: 4.5,
  },
  aim120c: {
    ...AIM9M,
    name: "AIM-120C",
    launchMassKg: 161,
    propellantKg: 50,
    thrustN: 15_000,
    burnS: 8,
    referenceAreaM2: Math.PI * 0.089 * 0.089,
    normalForceMax: 18,
    structuralLimitG: 40,
    navigationGain: 4,
    gimbalLimitRad: radians(50),
    trackRateLimitRadS: radians(25),
    fuzeRadiusM: 10,
    lethalRadiusM: 13,
    maxFlightS: 80,
    minGuidedSpeedMps: 200,
    rangeFactor: 4.5,
  },
} satisfies Record<string, MissileSpec>;

export type MissileId = keyof typeof MISSILES;

// ---------------------------------------------------------------- airframes

// These schedules describe the game aircraft. Hydraulic gearing,
// damper gains and limited servo travel are estimates in normalized axes.
function linkage(servoTravel: number, gearingPa: number, damping: number): AxisControl {
  return {type:"linkage",servoTravel,gearingPa,damping};
}

function pylons(outM: number, along: number, up: number): readonly BodyPoint[] {
  return [
    [-outM, up, along],
    [outM, up, along],
  ];
}

const SLUG_FT2_TO_KG_M2 = 1.355_818;

// AFIT/GAE/ENY/90D-16, appendix A, table II. Half fuel, gear up.
// https://zaretto.com/sites/zaretto.com/files/F-15-data/ADA230462.pdf#page=84
const EAGLE = {
  massKg: 37_000 * .45359237,
  ixx: 25_480 * SLUG_FT2_TO_KG_M2,
  iyy: 166_620 * SLUG_FT2_TO_KG_M2,
  izz: 186_930 * SLUG_FT2_TO_KG_M2,
  ixz: -1_000 * SLUG_FT2_TO_KG_M2,
};

// NASA TP-1999-206573, table 3. Unmodified aircraft at 60% fuel.
// https://ntrs.nasa.gov/api/citations/19990019364/downloads/19990019364.pdf#page=17
const HORNET = {
  massKg: 31_980 * .45359237,
  ixx: 22_040 * SLUG_FT2_TO_KG_M2,
  iyy: 124_554 * SLUG_FT2_TO_KG_M2,
  izz: 139_382 * SLUG_FT2_TO_KG_M2,
  ixz: -2_039 * SLUG_FT2_TO_KG_M2,
};

// NASA TM X-3556, table II, airplane loading 1 (55% fuel). The
// principal moments are tabulated in SI. Assume zero cross inertia
// because the paper does not resolve the principal-axis inclination.
// https://ntrs.nasa.gov/api/citations/19980227417/downloads/19980227417.pdf#page=22
const TIGER_CLEAN = {
  massKg: 57_827 / GRAVITY_MPS2,
  ixx: 4_610, iyy: 52_063, izz: 55_317, ixz: 0,
};

/** The F-16's hit table with each volume moved onto another model: same damage, new place and size. */
function onModel(places: Record<HitVolume["subsystem"], [BodyPoint, number]>): readonly HitVolume[] {
  return HIT_VOLUMES.map((volume) => ({
    ...volume,
    offset: places[volume.subsystem][0],
    radiusM: places[volume.subsystem][1],
  }));
}

const F16C: Airframe = {
  ...F16_FLIGHT,
  id: "f16c",
  name: "F-16C",
  role: "All-rounder",
  gun: GUNS.m61,
  missile: "aim9m",
  infrared: 1,
  nozzles: [[0, NOZZLE.centreYM, NOZZLE.exitZM]],
  nozzleRadiusM: NOZZLE.exitRadiusM,
  rails: MISSILE.rails,
  cockpitEye: [0, 1.05, 3.3],
  cg: F16_CG,
  model: "/F16_Clean.glb",
  placeholder: {
    fuselageRadiusM: 0.62, wing: "trapezoid", wingRootAt: 0.45, wingRootChordM: 5.0, wingTipChordM: 1.1,
    wingSweepDeg: 40, tailplane: true, fins: 1, finCantDeg: 0, finHeightM: 2.4, canards: false,
  },
};

// Practical Aerodynamics §6.2.2, figs. 6.1 and 6.2: from M .85 static
// stability rises and the taileron loses effect, so a full pull reaches
// the incidence of fig. 6.2 near the ground and the load of fig. 6.1 at
// 12 km. The model keeps one pitch derivative set, so the table scales
// control power only; it is fitted to those figures.
// https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/180.webp
const MIG29_PITCH = {
  pressuresPa:[89_875,19_330],
  rows:[[.8,1,1],[.85,1,1],[.9,.742,.911],[.95,.476,.801],[1,.506,.5],[1.1,.597,.35],[1.2,.568,.26],[1.4,.568,.319],
    [1.7,.568,.386],[2,.568,.412],[2.35,.568,.412]],
} as const;

/** The F-16's rival: more thrust, a harder first turn, higher angle of attack; fewer, heavier rounds and a thirsty pair of engines. */
const MIG29A: Airframe = {
  id: "mig29a",
  name: "MiG-29A",
  role: "Brawler",
  geometry: geometry(38, 11.36, 17.32, 3.768),
  mass: scaledMass(11_000, 3_380, 0.6, 11.36, 17.32),
  engine: engine(98_800, 162_600, 2.2e-5, 5.9e-5, { maximum: FULCRUM_MAX, spoolUpTau: 0.8 }),
  aero: aero({
    rateTable:MIG29_LOW_SPEED_RATES, rollResponse:MIG29_ROLL, pitchResponse:MIG29_PITCH,
    cmAlpha:-.60, cmQ:-9.8, cmPitchCommand:1.02,
    // Practical Aerodynamics, figs. 2.2, 8.2–8.4. Fit the attached-flow
    // branch through 24°. The peak and stroke time are estimates.
    clZero:.06, clAlpha:4.10, clMax:1.61, clMaxAlphaRad:radians(35), clSeparated:.5,
    ...fulcrumDrag(inducedK(11.36,38,.64)), gearCd:.030, alphaDepartureRad:radians(38),
    highLift:{
      leadingEdge:"fulcrum", travelRad:radians(25), strokeS:3, fullThroughPa:10_000, hingeExponent:.9,
      clZero:.24, clAlpha:3.80, inducedK:.16,
      ground:{
        clIncrement:.15, inducedRelief:.60,
        // Approximate change from 9% to 26% static margin at half a
        // metre of tyre clearance in the MiG-29 CFD comparison.
        moment:{marginChange:.17, pivotCl:.45, referenceProximity:.57},
      },
    },
  }),
  surfaces: {
    ...SURFACES, elevatorMaxRad:radians(35), elevatorDownRad:radians(15),
    differentialTailRad:radians(5), rudderMaxRad:radians(25),
    aileronMaxRad:radians(20), aileronRateRadS:radians(54),
    aileronSchedule:[radians(18),radians(24),.25],
  },
  flcs: flcs(9, 26, 170, {
    // The fitted feel gearing stays. The pitch damper authority and gain are estimates.
    pitchControl:{type:"linkage",damperOnly:true,servoTravel:.3,gearingPa:9600,damping:.23},
    yawControl:linkage(.42,14000,.43),
    // Five degrees of damper authority. Gearing and gain are fitted.
    rollControl:{type:"linkage",damperOnly:true,servoTravel:.25,gearingPa:400_000,damping:.04},
    slowTrimAlphaRad:radians(13), loadedRollReduction:.36, coordinationGain:.78,
    pitchRateGain:.32, pitchRateDamping:.09, yawDamperGain:.91, rollAlphaFadeStartRad:radians(16.8),
    // GAF T.O. 1F-MIG29-1, pp. 1-63 and 1-67: 80% trim authority and a
    // 17 kp override. The stick force at full travel is an estimate. The
    // ARU gearing share brings a full pull near the ground at high
    // subsonic speed to about the 9 g limit; it is an estimate.
    fulcrum:{
      limiter:{forceKgf:17, fullTravelForceKgf:25, kickTo:-.1, rate:4, pitchLeadS:.2, releaseRad:radians(2)},
      trimPerS:.1, trimAuthority:.8, aruGearing:.6,
    },
  }),
  // The GSh-30-1 is in the root of the left wing-root extension.
  gun: { ...GUNS.gsh301, muzzleOffsetM: [-1.1, 0.12, 2.0] as const },
  missile: "r60m",
  infrared: 1.5,
  // The glass runs 1.81 to 4.56 m forward and rises 1.45 m. The visor
  // sits below it, on centre. The outboard wing skin sits 0.16 m down.
  nozzles: [[-0.88, -0.486, -7.174], [0.88, -0.486, -7.174]],
  nozzleRadiusM: 0.441,
  // Under the outer wing, on a short pylon, nose well ahead of the leading edge.
  rails: pylons(4.3, -3.2, -0.37),
  pylonHeightM: 0.12,
  cockpitEye: [0, 1.241, 3.16],
  // A quarter of the way along the mean aerodynamic chord of the wing that
  // has the MiG's published 38 m² with the model's tip and trailing edge:
  // 3.79 m long, its leading edge 0.69 m behind the origin.
  cg: [0, 0, -1.64],
  hitVolumes: onModel({
    cockpit: [[0, 1.3, 3.2], 1.2],
    "forward-fuselage": [[0, 0.3, 0.8], 1.7],
    "left-wing": [[-3.6, -0.1, -3.4], 1.95],
    "right-wing": [[3.6, -0.1, -3.4], 1.95],
    engine: [[0, -0.3, -4.9], 1.55],
    tail: [[0, 1.4, -6.3], 1.5],
  }),
  model: "/aircraft/mig29a.glb",
  placeholder: {
    fuselageRadiusM: 0.7, wing: "trapezoid", wingRootAt: 0.42, wingRootChordM: 5.6, wingTipChordM: 1.2,
    wingSweepDeg: 42, tailplane: true, fins: 2, finCantDeg: 8, finHeightM: 2.2, canards: false,
  },
};

/** Points its nose at angles nothing else can; wins slow and loses fast, because it cannot get its energy back. */
const FA18C: Airframe = {
  id: "fa18c",
  approachAlphaRad:radians(8.1),
  name: "F/A-18C",
  role: "Slow-speed knife fighter",
  geometry: { ...geometry(37.16, 11.43, 17.07, 3.51), referenceSpanM:37.4 * .3048 },
  // NASA TM-110216 table 2.3. Use only changes with fuel from the
  // modified vehicle. Extend the light-to-heavy slope above 8,004 lb.
  // https://ntrs.nasa.gov/api/citations/19960027892/downloads/19960027892.pdf#page=19
  mass: massProperties(10_400, 4_900, .55, HORNET, {
    referenceFill: .6,
    segments: [
      [2_002.7/10_800, .776, 1.571, 2.111, -.113],
      [1, .386, 3.433, 3.576, -.231],
    ],
  }),
  engine: engine(97_900, 158_400, 2.3e-5, 4.9e-5, { military: F404_DRY, maximum: F404_MAX }),
  aero: aero({
    rateTable:FA18_LOW_SPEED_RATES,
    highLift:{
      schedule:"hornet", travelRad:radians(45), intermediate:2/3, strokeS:2.5,
      clZero:.728, clAlpha:4.3, profileCd:.0179,
    },
    cmAlpha:-.21, cmQ:-7.8, cmPitchCommand:1.15,
    clAlpha: 4.3, clMax: 2.12, clMaxAlphaRad: radians(36), clSeparated: 0.7,
    ...hornetDrag(inducedK(11.43, 37.16, .7)),
    alphaDepartureRad: radians(55), betaDepartureRad: radians(26),
  }),
  // NASA TM-107601, table 8.7. Symmetric roll uses the smaller
  // aileron stop. The remaining downward travel is for flap deflection.
  // https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=87
  surfaces: {
    elevatorMaxRad:radians(24), elevatorDownRad:radians(10.5),
    aileronMaxRad:radians(25), rudderMaxRad:radians(30),
    elevatorRateRadS:radians(40), aileronRateRadS:radians(100), rudderRateRadS:radians(61),
    actuatorLag:{ pitch:1/30, roll:1/48, yaw:1/40 },
  },
  flcs: flcs(7.5, 35, 240, {
    slowTrimAlphaRad:radians(14), approachRollFraction:.42, approachPitchGain:.7, loadedRollReduction:.43,
    alphaTrackingGain:3.2, pitchRateGain:.33, yawDamperGain:.95, sideslipGain:2.8,
  }),
  // The M61 sits on top of the nose, just behind the radome.
  gun: { ...GUNS.m61, ammunition: 578, muzzleOffsetM: [0, 0.47, 6.5] as const },
  missile: "aim9m",
  infrared: 1.4,
  // Measured off the model: nozzle exits, the wingtip rails, and a seat under
  // the canopy, which runs from 1.8 to 5.2 m forward with its top at 1.44 m.
  nozzles: [[-0.56, 0.03, -7.99], [0.56, 0.03, -7.99]],
  // The opening at the exit, not the petals' widest point upstream of it.
  nozzleRadiusM: 0.33,
  // On the outboard face of each tip rail, level with it: the rail runs 5.68
  // to 5.86 m out, so the missile's axis sits its own radius and a hair beyond
  // that, with its nose well ahead of the wing's leading edge.
  rails: [
    [-5.935, -0.055, -2.2],
    [5.935, -0.055, -2.2],
  ],
  cockpitEye: [0, 1.2, 4.0],
  // A quarter of the way back along its mean aerodynamic chord, which the
  // model's wing puts 3.29 m long with its leading edge 0.49 m behind the
  // origin -- and the 37 m² it measures is the real Hornet's wing area.
  cg: [0, 0, -1.31],
  hitVolumes: onModel({
    cockpit: [[0, 1.0, 3.5], 1.05],
    "forward-fuselage": [[0, 0.2, 1.2], 1.6],
    "left-wing": [[-3.6, 0.05, -2.7], 1.9],
    "right-wing": [[3.6, 0.05, -2.7], 1.9],
    engine: [[0, 0, -5.3], 1.6],
    tail: [[0, 1.7, -6.6], 1.6],
  }),
  model: "/aircraft/fa18c.glb",
  // Exported nose-aft, along -z.
  modelYawDeg: 180,
  placeholder: {
    fuselageRadiusM: 0.68, wing: "trapezoid", wingRootAt: 0.43, wingRootChordM: 4.8, wingTipChordM: 1.7,
    wingSweepDeg: 26, tailplane: true, fins: 2, finCantDeg: 20, finHeightM: 2.3, canards: false,
  },
};

/** The energy fighter: the most thrust and the biggest wing, wins going up; a big, hot target that is slow to roll. */
const F15C: Airframe = {
  id: "f15c",
  name: "F-15C",
  role: "Energy fighter",
  geometry: geometry(56.5, 13.05, 19.43, 4.86),
  // Slopes estimated from NASA TP-3627 fig. 14(a), gross 30,035 to
  // 40,000 lb. Transfer the shape by fraction of its 11,600 lb capacity.
  // Extend the last slope to full fuel. Hold cross inertia constant.
  // https://ntrs.nasa.gov/api/citations/19970001362/downloads/19970001362.pdf#page=29
  mass: massProperties(12_700, 6_100, .5, EAGLE, {
    referenceFill: .5,
    segments: [
      [2_465/11_600, .06, .24, .24],
      [4_965/11_600, 2.87, 2.93, 5.44],
      [7_465/11_600, 3.71, 3.29, 6.52],
      [1, 4.42, 3.23, 6.82],
    ],
  }),
  engine: engine(125_000, 202_000, 2.1e-5, 5.5e-5, { maximum: EAGLE_MAX }),
  aero: aero({
    rateTable:F15_LOW_SPEED_RATES,
    // NASA F-15 flight tests, equations 10–13. The model CG is about
    // 2.55 m high at main-wheel contact with 9° of pitch.
    // https://ntrs.nasa.gov/api/citations/19950005778/downloads/19950005778.pdf#page=24
    dynamicGround:{
      contactHeightM:2.55, referenceCl:.65, sinkFps:[.7,6.5],
      lift:[.02,.2], drag:[.035,-.005], pitch:[-.035,-.06],
    },
    // Stabilator power fitted to the F-15B elevator sweep, about 1° of
    // trimmed incidence per degree of stabilator up to the onset of wing
    // rock near 21°. TN D-7941 trims the scale model at 28° with 23° of
    // full aft mechanical stabilator.
    // https://apps.dtic.mil/sti/tr/pdf/ADA230462.pdf#page=48
    // https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=41
    cmAlpha:-.57, cmQ:-9.1, cmPitchCommand:1.04*radians(26)*.57,
    // T.O. 1F-15C-1 §3.9: two-position flaps with a blow-up switch at about
    // 250 knots that lowers them again at about 240.
    // https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=19
    highLift:{
      travelRad:radians(30), strokeS:2, fullThroughPa:pressureAtKeas(240), cleanAtPa:pressureAtKeas(250),
      blowUpKnots:[250,240], clZero:.24, clAlpha:4.2, profileCd:.0024,
    },
    clAlpha: 4.2, clMax: 1.55, clMaxAlphaRad: radians(28),
    cd0: .0196, dragPolar: EAGLE_DRAG,
    inducedK: inducedK(13.05, 56.5, 0.64), alphaDepartureRad: radians(34),
  }),
  // NASA TM-72861 table I and the control system description. Slew rates are estimates
  // from the modified ACTIVE simulation (Shin, table 2).
  surfaces: {
    elevatorMaxRad:radians(26), elevatorDownRad:radians(15), differentialTailRad:radians(6),
    aileronMaxRad:radians(20), rudderMaxRad:radians(30),
    elevatorRateRadS:radians(46), aileronRateRadS:radians(100), rudderRateRadS:radians(105),
  },
  flcs: flcs(9, 27, 205, {
    pilotLimit:"eagle",
    // NASA TM-72861 appendix: ±10° of pitch CAS and ±5° of yaw CAS. The
    // yaw damper acts through that servo. Roll gearing is an estimate.
    pitchControl:linkage(10/26,9700,.21), rollControl:linkage(.36,6600,.055), yawControl:linkage(5/30,10500,0),
    slowTrimAlphaRad:radians(12), approachRollFraction:.63, loadedRollReduction:.42, coordinationGain:.9,
    pitchRateGain:.31, pitchRateDamping:.08, rollRateGain:.17,
    // TN D-7941 fig. 11(a) and table 2: the stick moves the stabilator at
    // 1.54°/cm, and the CAS adds 1°/g of C* error through a proportional
    // path and an integrator held to ±2.5°, with .133 s of pitch rate
    // washed out at .54 rad/s on the 3/8-scale model, scaled by √.375 to
    // full size. T.O. 1F-15C-1 §3.11.1: the series trim keeps the aircraft
    // trimmed in the air with no stick movement, and on the ground runs
    // slowly toward the stop on the side of the stick. The series trim
    // rate, trim rate and the stall inhibitor threshold and gain are
    // estimates.
    // https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=25
    eagle:{
      maxRatio:1.54*13.5/26, casAuthorityRad:radians(10), casGainRadPerG:radians(1),
      casIntegralRadPerGs:radians(1), casIntegralRad:radians(2.5),
      rateGain:.133/Math.sqrt(.375), washoutRadS:.54*Math.sqrt(.375), seriesTrimRadS:radians(1), trimPerS:.06,
      inhibitAlphaRad:radians(25), inhibitGain:3,
    },
  }),
  // The M61 is in the root of the right wing, above the intake.
  gun: { ...GUNS.m61, ammunition: 940, muzzleOffsetM: [1.75, 0.1, 0.9] as const },
  missile: "aim9m",
  infrared: 2,
  // Measured off the model: nozzle exits and their openings, the canopy,
  // which runs from 2.4 to 6.4 m forward with its top at 1.05 m, and the
  // wing's underside, 0.1 m below the datum 3.8 m out.
  nozzles: [[-0.7, -0.58, -8.515], [0.7, -0.58, -8.515]],
  nozzleRadiusM: 0.5,
  // Under the wing on its pylon, nose ahead of the leading edge.
  rails: pylons(3.8, -2.0, -0.28),
  pylonHeightM: 0.12,
  cockpitEye: [0, 0.75, 4.7],
  // A quarter of the way along the mean aerodynamic chord of the wing that
  // has the Eagle's published 56.5 m² with the model's tip and trailing
  // edge: 4.79 m long, its leading edge 1.0 m behind the origin.
  cg: [0, 0, -2.2],
  hitVolumes: onModel({
    cockpit: [[0, 0.55, 4.6], 1.35],
    "forward-fuselage": [[0, 0, 1.5], 1.95],
    "left-wing": [[-4.2, -0.1, -3.2], 2.2],
    "right-wing": [[4.2, -0.1, -3.2], 2.2],
    engine: [[0, -0.4, -5.8], 1.75],
    tail: [[0, 1.6, -7.8], 1.7],
  }),
  model: "/aircraft/f15c.glb",
  placeholder: {
    fuselageRadiusM: 0.8, wing: "trapezoid", wingRootAt: 0.44, wingRootChordM: 7.0, wingTipChordM: 1.8,
    wingSweepDeg: 45, tailplane: true, fins: 2, finCantDeg: 0, finHeightM: 3.0, canards: false,
  },
};

/** Endurance: agile for its size and full of fuel; the biggest, hottest thing in the sky and slow to roll. */
const SU27S: Airframe = {
  id: "su27s",
  name: "Su-27S",
  role: "Long-haul brawler",
  geometry: geometry(62, 14.7, 21.9, 4.68),
  // Scale the ideal model's radii of gyration by 5.5 (tables 1–2).
  // Assume positive Ixz and the same normalized distribution at all fills.
  // https://ijtech.eng.ui.ac.id/download/article/179#page=6
  mass: massProperties(16_380, 9_400, .55, {
    massKg:232.96, ixx:28.31*5.5**2, iyy:131.5*5.5**2, izz:157.2*5.5**2, ixz:3.2*5.5**2,
  }),
  engine: engine(149_000, 245_200, 2.1e-5, 5.4e-5, { military: AL31_DRY, maximum: AL31_MAX }),
  aero: aero({
    rateTable:SU27_LOW_SPEED_RATES,
    highLift:{
      leadingEdge:"flanker", travelRad:radians(18), strokeS:2, fullThroughPa:17_014,
      clZero:.16, clAlpha:4.4, inducedK:.142, profileCd:.0026,
      ground:{clIncrement:.15,inducedRelief:.30},
    },
    cmAlpha:-.095, cmQ:-8.2, cmPitchCommand:1.08,
    clAlpha: 4.2, clMax: 2.02, clMaxAlphaRad: radians(30), clSeparated: 0.55,
    ...flankerDrag(inducedK(14.7, 62, .74)), alphaDepartureRad: radians(40),
  }),
  surfaces: SURFACES,
  // The ОПР limits incidence to 24° below M .5. The stop's override range,
  // the full-travel stick force and the direct-mode gains are estimates.
  flcs: flcs(9, 24, 180, {
    rollControl:linkage(.32,6800,.06), yawControl:linkage(.46,12000,.49),
    slowTrimAlphaRad:radians(13), approachRollFraction:.64, loadedRollReduction:.38, coordinationGain:.85,
    pitchRateGain:.36, rollRateGain:.2, alphaTrackingGain:3.3,
    rollAlphaFadeStartRad:radians(15.6), negativeAlphaLimitFraction:.5*26/24,
    flanker:{
      limiter:{forceKgf:15, fullTravelForceKgf:25, overrideAlphaRad:radians(30)},
      takeoffLanding:{rateGain:.35, fadeS:.5, trimPerS:.1},
    },
  }),
  // The GSh-30-1 is in the root of the right wing-root extension.
  gun: { ...GUNS.gsh301, muzzleOffsetM: [0.8, 0.5, 4.6] as const },
  missile: "r73",
  infrared: 1.8,
  // Rim centres and clear radius on the Blender model of blue 388.
  nozzles: [[-1.192, -0.084, -9.335], [1.192, -0.084, -9.335]],
  nozzleRadiusM: 0.442,
  rails: [
    [-7.47, -0.02, -4.3],
    [7.47, -0.02, -4.3],
  ],
  cockpitEye: [0, 1.7, 5.6],
  // A quarter of the way along the mean aerodynamic chord of the wing with
  // the published 62 m² and the model's tip and trailing edge: 4.60 m long,
  // its leading edge 0.56 m behind the origin.
  cg: [0, 0, -1.71],
  hitVolumes: onModel({
    cockpit: [[0, 1.4, 5.6], 1.54],
    "forward-fuselage": [[0, 0.4, 2.5], 2.2],
    "left-wing": [[-4.6, 0.15, -3.2], 2.49],
    "right-wing": [[4.6, 0.15, -3.2], 2.49],
    engine: [[0, -0.4, -6.5], 1.98],
    tail: [[0, 1.6, -6.8], 1.91],
  }),
  model: "/aircraft/su27s.glb",
  placeholder: {
    fuselageRadiusM: 0.85, wing: "trapezoid", wingRootAt: 0.42, wingRootChordM: 6.8, wingTipChordM: 1.6,
    wingSweepDeg: 42, tailplane: true, fins: 2, finCantDeg: 0, finHeightM: 3.2, canards: false,
  },
};

/** A delta: the hardest first turn in the sky, and the fastest to bleed the speed it turned with. */
const M2000C: Airframe = {
  id: "m2000c",
  approachAlphaRad:radians(13),
  name: "Mirage 2000C",
  role: "First-turn delta",
  geometry: geometry(41, 9.13, 14.36, 5.5),
  mass: scaledMass(7_500, 3_160, 0.6, 9.13, 14.36),
  engine: engine(64_300, 95_100, 2.2e-5, 5.6e-5, { military: MIRAGE_DRY, maximum: MIRAGE_MAX }),
  aero: aero({
    rateTable:MIRAGE_LOW_SPEED_RATES,
    cmAlpha:.12, cmZero:-.008, cmQ:-6.2, cmPitchCommand:.93,
    ...deltaLift(2.45,3.24), clMax: 1.78, clMaxAlphaRad: radians(31), clSeparated: 0.6, clZero: 0.02,
    ...mirageDrag(inducedK(9.13, 41, .66)),
    alphaDepartureRad: radians(38),
    // Manuel Pilote §2.1.3–2.1.4: two pairs of automatic slats, full stroke
    // in 2.6 s. Their 30° travel, suction share and moment are estimates.
    leadingEdge:{schedule:"mirage", travelRad:radians(30), strokeS:SLATS.strokeS, suction:.5, cmPerCl:.02},
  }),
  surfaces: SURFACES,
  // Manuel Pilote §2.1.4, pp. 48 and 51: load command, elastic stop at 43.2
  // of 54 mm aft, about 8.5 g there in AIR/AIR, 290°/s. The 9 g at the
  // mechanical stop is an estimate.
  // https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=48
  flcs: flcs(9, 29, 290, {
    slowTrimAlphaRad:radians(15), approachRollFraction:.45, approachPitchGain:.72, loadedRollReduction:.5,
    alphaTrackingGain:3.35, pitchRateGain:.26, rollRateGain:.15,
    elasticStop:{stick:43.2/54, loadFactor:8.5},
  }),
  // Two DEFA 554s under the intakes; the left one stands for both.
  gun: { ...GUNS.defa554, muzzleOffsetM: [-0.45, -0.18, 1.2] as const },
  muzzles: [[-0.45, -0.18, 1.2], [0.45, -0.18, 1.2]],
  missile: "magic2",
  infrared: 1.1,
  // The eye and exhaust follow the pilot and inner lip in the Blender model.
  nozzles: [[0, 0.56, -7.18]],
  nozzleRadiusM: 0.482,
  rails: pylons(3.3, -3.1, -0.2),
  pylonHeightM: 0.12,
  cockpitEye: [0, 1.157, 3.117],
  // A quarter of the way along the mean aerodynamic chord of the wing with
  // the published 41 m² and the model's tip and trailing edge: 5.53 m long,
  // its leading edge 0.46 m ahead of the origin.
  cg: [0, 0, -0.92],
  hitVolumes: onModel({
    cockpit: [[0, 0.9, 3.0], 0.98],
    "forward-fuselage": [[0, 0.3, 1.0], 1.4],
    "left-wing": [[-2.6, 0.1, -2.9], 1.59],
    "right-wing": [[2.6, 0.1, -2.9], 1.59],
    engine: [[0, 0.45, -4.6], 1.26],
    tail: [[0, 2.0, -5.5], 1.22],
  }),
  model: "/aircraft/m2000c.glb",
  placeholder: {
    fuselageRadiusM: 0.62, wing: "delta", wingRootAt: 0.38, wingRootChordM: 8.0, wingTipChordM: 0.3,
    wingSweepDeg: 58, tailplane: false, fins: 1, finCantDeg: 0, finHeightM: 2.6, canards: false,
  },
};

// NASA CR-96008 table VI-B, F-5A with missiles at 40,000 ft: control power
// over stability falls to .21 of its M .875 value at M 1.25, and with the
// dive brake at M 1.4 to about .17. Held at 1 through M .95; the blend
// between is an estimate.
// https://ntrs.nasa.gov/api/citations/19690022405/downloads/19690022405.pdf#page=75
const TIGER_PITCH = {
  pressuresPa:[101_325,18_750],
  rows:[[.95,1,1],[1.25,.21,.21],[1.4,.174,.174],[2,.174,.174]],
} as const;

/** Small and cool: hard to see, hard to lock and hard to hit, and outclassed on paper by everything here. */
const F5E: Airframe = {
  id: "f5e",
  name: "F-5E",
  role: "Underdog",
  geometry: geometry(17.30, 8.13, 14.45, 2.4557),
  mass: massProperties(4_350, 2_000, 0.6, TIGER_CLEAN),
  engine: engine(31_000, 44_400, 2.7e-5, 6.4e-5, { maximum: TIGER_MAX, spoolUpTau: .7 }),
  aero: aero({
    rateTable:F5_LOW_SPEED_RATES,
    // Approximate F-5A control derivative per radian, scaled to full aft travel.
    cmAlpha:-.85, cmQ:-10.0, cmPitchCommand:1.24*radians(17), pitchResponse:TIGER_PITCH,
    clZero:.04, clAlpha:3.6, clMax:1.54, clMaxAlphaRad:radians(31),
    // DCS F-5E-3 manual §6.11: automatic maneuvering flaps, 24° leading and
    // 20° trailing edge at full travel. T.O. 1F-5E-1 fig. 6-1 shows the
    // 24/20 stall about 7 knots below the 0/0 stall, about 11% more peak
    // lift; read from the chart, an estimate. The 3 s stroke is an estimate.
    // https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf#page=248
    highLift:{
      schedule:"tiger", travelRad:radians(20), strokeS:3, clZero:.2, clAlpha:3.6, clMax:1.54*1.11, profileCd:.0033,
    },
    ...tigerDrag(inducedK(8.13, 17.30, .84)),
    alphaDepartureRad: radians(32),
  }),
  // Normal travel from NASA TM X-3556. The 1.5 degree trim and actuator
  // speed are estimates. The same trim persists when the wheels unload.
  surfaces: {
    ...SURFACES, differentialTailRad:0, elevatorMaxRad:radians(17), elevatorDownRad:radians(5.5), initialElevatorRad:radians(1.5),
  },
  flcs: flcs(7.3, 26, 240, {
    pilotLimit:"tiger",
    // The linkage's half-travel pressure is an estimate.
    pitchControl:linkage(0,FLCS.referenceQ,.26), rollControl:linkage(0,8900,.035), yawControl:linkage(0,12600,.44),
    slowTrimAlphaRad:radians(12), approachRollFraction:.65, loadedRollReduction:.32, coordinationGain:.62,
    pitchRateDamping:.1, yawDamperGain:.72,
  }),
  // Two M39s in the top of the nose; the left one stands for both.
  gun: { ...GUNS.m39, muzzleOffsetM: [-0.25, 0.33, 4.6] as const },
  muzzles: [[-0.25, 0.33, 4.6], [0.25, 0.33, 4.6]],
  missile: "aim9p",
  infrared: 0.4,
  // Measured off the model, which `tools/models/jets/f5e.py` builds from the
  // three-view: nozzle exits and their openings, a seat under the canopy's
  // highest point, and a missile beside each tip rail, nose ahead of the tip.
  nozzles: [[-0.265, 0.47, -7.2], [0.265, 0.47, -7.2]],
  nozzleRadiusM: 0.2,
  rails: [
    [-4.115, 0.06, -2.0],
    [4.115, 0.06, -2.0],
  ],
  cockpitEye: [0, 1.05, 1.9],
  // Quarter-chord on the mesh, whose leading edge starts .87 m aft of the origin.
  cg: [0, 0, -1.48],
  hitVolumes: onModel({
    cockpit: [[0, 0.9, 2.2], 0.93],
    "forward-fuselage": [[0, 0.3, 0.3], 1.33],
    "left-wing": [[-2.2, 0.06, -1.9], 1.51],
    "right-wing": [[2.2, 0.06, -1.9], 1.51],
    engine: [[0, 0.35, -4.2], 1.2],
    tail: [[0, 1.6, -5.2], 1.16],
  }),
  model: "/aircraft/f5e.glb",
  placeholder: {
    fuselageRadiusM: 0.55, wing: "trapezoid", wingRootAt: 0.47, wingRootChordM: 3.6, wingTipChordM: 0.7,
    wingSweepDeg: 32, tailplane: true, fins: 1, finCantDeg: 0, finHeightM: 2.0, canards: false,
  },
};

/** Small and quick, the newest jet here; kept honest with a modest engine and a short magazine. */
const JAS39C: Airframe = {
  id: "jas39c",
  approachAlphaRad:radians(12),
  name: "Gripen C",
  role: "Precision dogfighter",
  geometry: geometry(25.54, 8.4, 14.1, 3.8),
  mass: scaledMass(6_800, 2_400, 0.6, 8.4, 14.1),
  engine: engine(54_000, 80_500, 2.1e-5, 5.3e-5, { military: F404_DRY, maximum: F404_MAX }),
  aero: aero({
    rateTable:GRIPEN_LOW_SPEED_RATES,
    cmAlpha:.15, cmZero:-.01, cmQ:-6.9, cmPitchCommand:1.09,
    ...deltaLift(3,3.32), clMax: 1.88, clMaxAlphaRad: radians(29), clSeparated: 0.55,
    ...gripenDrag(inducedK(8.4, 25.54, .74)),
    alphaDepartureRad: radians(36),
    // The suction share and moment of the flaps are estimates.
    leadingEdge:{
      schedule:"gripen", travelRad:LEADING_EDGE_FLAP.travelRad,
      strokeS:LEADING_EDGE_FLAP.travelRad/LEADING_EDGE_FLAP.rateRadS, suction:.5, cmPerCl:.02,
    },
    canardBrake:CANARD_BRAKE,
  }),
  surfaces: SURFACES,
  // Saab Gripen Aggressor fact sheet: +9/−3 g and more than 300°/s. The
  // 26° limit is an estimate. SHK RM 1993:3 gives 20° and 8 g, after a
  // waiver from 7 g, for the 1993 test software.
  // https://www.saab.com/globalassets/products/aeronautics/gripen-c-series/20190219_aggressor-v18-final.pdf#page=5
  flcs: flcs(9, 26, 300, {
    slowTrimAlphaRad:radians(13), approachRollFraction:.48, approachPitchGain:.78, loadedRollReduction:.5,
    alphaTrackingGain:3.85, pitchRateGain:.31, rollRateGain:.18,
  }),
  // The BK 27 is under the left intake housing.
  gun: { ...GUNS.bk27, muzzleOffsetM: [-0.72, -0.17, 1.2] as const },
  missile: "aim9m",
  infrared: 0.85,
  // Visual dimensions measured at the exit of the edited Gripen mesh.
  nozzles: [[0, 0.53, -7.24]],
  nozzleRadiusM: 0.356,
  rails: [
    [-4.13, 0.42, -3.575],
    [4.13, 0.42, -3.575],
  ],
  cockpitEye: [0, 1.12, 3.0],
  // A quarter of the way along the mean aerodynamic chord of the wing with
  // the published 25.54 m² and the model's tip and trailing edge: 3.62 m
  // long, its leading edge 1.39 m behind the origin.
  cg: [0, 0, -2.3],
  hitVolumes: onModel({
    cockpit: [[0, 1.0, 3.0], 0.93],
    "forward-fuselage": [[0, 0.35, 1.2], 1.34],
    "left-wing": [[-2.4, 0.42, -2.6], 1.51],
    "right-wing": [[2.4, 0.42, -2.6], 1.51],
    engine: [[0, 0.5, -4.6], 1.2],
    tail: [[0, 2.0, -5.3], 1.16],
  }),
  model: "/aircraft/jas39c.glb",
  placeholder: {
    fuselageRadiusM: 0.6, wing: "delta", wingRootAt: 0.45, wingRootChordM: 6.4, wingTipChordM: 0.6,
    wingSweepDeg: 50, tailplane: false, fins: 1, finCantDeg: 0, finHeightM: 2.3, canards: true,
  },
};

const J10A: Airframe = {
  ...J10_FLIGHT,
  id: "j10a",
  name: "J-10A",
  role: "Canard delta",
  gun: { ...GUNS.type233, muzzleOffsetM: [-0.45, -0.92, 2.4] as const },
  missile: "magic2",
  infrared: 1,
  nozzles: [[0, 0, -8.215]],
  nozzleRadiusM: .477,
  rails: [
    [-4.05, -1.153, -4.19],
    [4.05, -1.153, -4.19],
  ],
  pylonHeightM: 0.4,
  cockpitEye: [0, .965, 3.795],
  cg: [0, 0, -1.33],
  hitVolumes: onModel({
    cockpit: [[0, .94, 3.795], .97],
    "forward-fuselage": [[0, .1, 1.79], 1.32],
    "left-wing": [[-2.55, .04, -3.51], 1.62],
    "right-wing": [[2.55, .04, -3.51], 1.62],
    engine: [[0, 0, -5.23], 1.24],
    tail: [[0, 1.4, -5.95], 1.28],
  }),
  model: "/aircraft/j10a.glb",
  placeholder: {
    fuselageRadiusM: .78, wing: "delta", wingRootAt: .44, wingRootChordM: 6.4, wingTipChordM: .65,
    wingSweepDeg: 52, tailplane: false, fins: 1, finCantDeg: 0, finHeightM: 2.44, canards: true,
  },
};

export const AIRFRAMES: Record<AirframeId, Airframe> = {
  f16c: F16C,
  mig29a: MIG29A,
  fa18c: FA18C,
  f15c: F15C,
  su27s: SU27S,
  m2000c: M2000C,
  f5e: F5E,
  jas39c: JAS39C,
  j10a: J10A,
};

/** A point measured on the model, as a position from the centre of gravity. */
/** The muzzle the next round leaves from, counted down with the ammunition so twin guns alternate. */
export function muzzleFor(frame: Pick<Airframe, "gun" | "muzzles">, ammo: number): BodyPoint {
  const list = frame.muzzles;
  return list?.length ? list[ammo % list.length]! : frame.gun.muzzleOffsetM;
}

/** Whether this round shows as a tracer: one in a few, until the compound burns out. */
export function burnsTracer(gun: GunSpec, id: number, age: number): boolean {
  return id % gun.tracerEvery === 0 && age < gun.tracerBurnSeconds;
}

export function fromModel(frame: Pick<Airframe, "cg">, point: BodyPoint): BodyPoint {
  return [point[0] - frame.cg[0], point[1] - frame.cg[1], point[2] - frame.cg[2]];
}

export const DEFAULT_AIRFRAME: AirframeId = "f16c";

export function isCombatAirframeId(value: unknown): value is (typeof COMBAT_AIRFRAME_IDS)[number] {
  return typeof value === "string" && (COMBAT_AIRFRAME_IDS as readonly string[]).includes(value);
}

export function isAirframeId(value: unknown): value is AirframeId {
  return typeof value === "string" && (AIRFRAME_IDS as readonly string[]).includes(value);
}

export function airframe(id: AirframeId | undefined): Airframe {
  return AIRFRAMES[id ?? DEFAULT_AIRFRAME] ?? F16C;
}

export function missileSpec(kind: MissileId | undefined): MissileSpec {
  return MISSILES[kind ?? "aim9m"] ?? MISSILES.aim9m;
}
