import { F16_REFERENCE, massProperties } from "./mass-properties";
import { radians } from "../math";
import { F16_LOW_SPEED_RATES } from "./f16-rates";
import { VIPER_DRAG } from "./mach-drag";
import { VIPER_DRY, VIPER_MAX } from "./thrust-curves";

export const FLIGHT_HZ = 120;
export const FLIGHT_DT = 1 / FLIGHT_HZ;
// Full actuator travel on the replay wire, independent of stroke time and step size.
export const AIRBRAKE_TICKS = 102;

export const GEOMETRY = {
  wingAreaM2: 27.87,
  wingSpanM: 9.96,
  // The coefficient reference excludes the tips included in the outer span.
  referenceSpanM: F16_REFERENCE.spanM,
  meanChordM: 3.45,
  lengthM: 15.03,
  aspectRatio: (9.96 * 9.96) / 27.87,
} as const;

export const NOZZLE = {
  exitZM: -7.21,
  centreYM: -0.087,
  exitRadiusM: 0.47,
} as const;

/**
 * Where the F-16's centre of gravity is on its model, in body axes (right,
 * up, nose): 35% of the mean aerodynamic chord, the reference NASA's F-16
 * data is given about, measured off the model's wing as 1.37 m behind the
 * model's origin. The simulation's position is this point; everything drawn
 * or fired from the airframe is measured from here.
 */
export const F16_CG = [0, 0, -1.37] as const;

export const MASS = massProperties(9_200, 3_175, 0.6, F16_REFERENCE);

export const BASE_ENGINE = {
  militaryThrustSlN: 76_300,
  afterburnerThrustSlN: 129_000,
  afterburnerThreshold: 0.85,
  spoolUpTau: 0.9,
  spoolDownTau: 1.4,
  afterburnerTau: 0.55,
  // Both TSFC ratings use the total fuel flow per N of uninstalled
  // thrust at that rating, in kg/(N s).
  tsfcMilitary: 1.9e-5,
  tsfcAfterburner: 5.4e-5,
  idleFraction: 0.06,
  installationEfficiency: 0.95,
} as const;

export const BASE_AERO = {
  // F-16 steady lift fit including scheduled leading-edge deflection.
  clAlpha: 3.54,
  clZero: .097,
  clMaxAlphaRad: radians(36),
  clMax: 1.89,
  clSeparated: 0.42,
  cd0: 0.0215,
  gearCd: .018,
  inducedK: 0.1235,
  cdBroadside: 1.5,
  // Fade low-speed rate derivatives out by the transonic regime.
  rateFadeMach: .86,
  cyBeta: -1.05,
  // Body-axis force increments per nondimensional rotation rate.
  cxQ: 0, cyP: 0, cyR: 0, czQ: 0,
  // Unsteady increments per change of incidence, normalized by c/(2V).
  czAlphaDot: 0, cmAlphaDot: 0,
  cmZero: 0.02,
  cmAlpha: -0.34,
  cmQ: -5.2,
  clBeta: -0.105,
  clP: -0.31,
  clR: 0.075,
  cnBeta: 0.125,
  cnP: -0.028,
  cnR: -0.36,
  cmPitchCommand: 1.22,
  clRollCommand: 0.112,
  clYawCommand: 0.014,
  cnYawCommand: 0.078,
  cnRollCommand: -0.012,
  betaDepartureRad: radians(22),
  alphaDepartureRad: radians(32),
} as const;

export const SURFACES = {
  elevatorMaxRad: radians(25),
  aileronMaxRad: radians(21.5),
  rudderMaxRad: radians(30),
  elevatorRateRadS: radians(60),
  aileronRateRadS: radians(80),
  rudderRateRadS: radians(120),
} as const;

/** A linkage carries pilot input directly. An optional series servo
 * can add a bounded correction. A command channel has full authority. */
export type AxisControl =
  | { readonly type: "command" }
  | { readonly type: "linkage"; readonly servoTravel: number; readonly gearingPa: number;
      readonly damping: number; readonly damperOnly?: boolean };

export const FLCS = {
  pitchControl: { type:"command" } as AxisControl,
  rollControl: { type:"command" } as AxisControl,
  yawControl: { type:"command" } as AxisControl,
  maxLoadFactor: 9.0,
  minLoadFactor: -3.0,
  alphaLimitRad: radians(25),
  maxRollRateRadS: radians(308),
  rollAlphaFadeStartRad: radians(15),
  // Approximate authority schedules. The flight controller commands
  // surfaces only. Travel, rate limits and air loads act independently.
  slowTrimAlphaRad: radians(12),
  approachRollFraction: .52,
  approachPitchGain: .84,
  loadedRollReduction: .55,
  coordinationGain: 1,
  pitchRateGain: 0.28,
  pitchRateDamping: 0.06,
  alphaTrackingGain: 3.6,
  loadFeedbackGain: 2.6,
  alphaIntegralGain: 0.55,
  alphaIntegralLimitRad: radians(4),
  negativeAlphaLimitFraction: 0.5,
  rollRateGain: 0.16,
  yawDamperGain: 0.85,
  sideslipGain: 2.5,
  maxCommandedSideslipRad: radians(12),
  minGainScheduleQ: 1_500,
  referenceQ: 22_000,
} as const;

export const GUN = {
  name: "M61A1",
  /** How hard one round hits against a 20 mm round; the airframe damage table is written for 20 mm. */
  damageScale: 1,
  ammunition: 511,
  ratePerSecond: 100,
  muzzleVelocityMps: 1_036,
  projectileMassKg: 0.1021,
  projectileDiameterM: 0.020,
  ballisticCoefficientG1: 0.46,
  dispersionRad1Sigma: 0.0020,
  // The hydraulic drive takes the barrels to full speed in about 0.4 s.
  spinUpSeconds: 0.4,
  spinDownSeconds: 1.6,
  initialRateFraction: 0.3,
  /** One round in this many burns a tracer. */
  tracerEvery: 5,
  tracerBurnSeconds: 3.2,
  maxLifeSeconds: 6.0,
  boresightElevationRad: 0,
  // The port in the left strake shoulder, beside the seat.
  muzzleOffsetM: [-0.7, 0.3, 2.4] as const,
  burstLimit: 100,
} as const;

/**
 * An AIM-9M, near enough.
 *
 * Deliberately not an AIM-9X: a seeker that can look ninety degrees off the
 * nose turns every merge into whoever gets tone first. This one has to be
 * pointed at the target to acquire, sees a hot tailpipe far better than a cold
 * nose, and bleeds speed hard when it turns, so it can be out-flown.
 */
export const MISSILE = {
  name: "AIM-9M",
  carried: 2,
  launchMassKg: 86,
  propellantKg: 27,
  thrustN: 8_700,
  burnS: 5.0,
  referenceAreaM2: Math.PI * 0.0635 * 0.0635,
  /** Normal-force coefficient at the fins' limit; turn capability is this times dynamic pressure. */
  normalForceMax: 18,
  inducedDragK: 0.012,
  structuralLimitG: 35,
  navigationGain: 4,
  gimbalLimitRad: radians(40),
  trackRateLimitRadS: radians(35),
  /** Before launch the seeker is slaved to the nose and only sees this far off it. */
  acquisitionConeRad: radians(6),
  /** After losing a track the seeker looks this far around where it last was. */
  reacquireConeRad: radians(5),
  /** Instantaneous field of view: a flare inside it competes with the target. */
  instantaneousFovRad: radians(2.5),
  /** A tailpipe at military power, dead astern, is held out to this range. */
  lockRangeReferenceM: 8_000,
  /** Fraction of the lock signal the track survives down to once held. */
  trackHoldFraction: 0.6,
  /** Multiplies a flare's chance to pull the seeker: below 1 is better counter-countermeasures. */
  flareSusceptibility: 1,
  /** Scales the launch zone the HUD and the scripted pilot shoot inside. */
  rangeFactor: 1,
  armingS: 0.6,
  fuzeRadiusM: 9,
  lethalRadiusM: 12,
  maxFlightS: 40,
  minGuidedSpeedMps: 180,
  launchIntervalS: 1.0,
  /**
   * Wingtip rails, left then right, in body axes (right, up, nose): the
   * centre of the missile, just outboard of the launcher rail on the model's
   * wingtip, which runs from 2.3 to 3.5 m aft of the centre.
   */
  rails: [
    [-4.95, -0.08, -1.9],
    [4.95, -0.08, -1.9],
  ] as const,
} as const;

export const FLARE = {
  carried: 30,
  salvo: 2,
  salvoIntervalS: 0.25,
  burnS: 3.5,
  /** Against a tailpipe at military power dead astern, which is 1. */
  intensity: 3,
  ejectMps: 25,
  /** Deceleration is this times speed squared: a flare stops almost where it was dropped. */
  dragPerMetre: 0.004,
  /** Chance of pulling the seeker off per doubling by which the flare outshines the track; the rest is counter-countermeasures. */
  seduction: 0.12,
  /** However bright the flare, a seeker this good is not fooled more often than this. */
  maxSeduction: 0.5,
} as const;

/** Radar and missile-approach warning. */
export const RWR = {
  radarScanHalfAngleRad: radians(60),
  radarRangeM: 40_000,
  radarTrackRangeM: 15_000,
  missileWarningRangeM: 10_000,
} as const;

export const MIN_LETHAL_ENERGY_J = 3_000;

export const EARTH_RADIUS_M = 6_371_000;


/** The constants above, with the numbers widened so another airframe can supply its own. */
type Widen<V> = V extends number
  ? number
  : V extends string
    ? string
    : V extends readonly [number, number, number]
      ? readonly [number, number, number]
      : V;
type Numbers<T> = { readonly [K in keyof T]: Widen<T[K]> };

export type GeometrySpec = Numbers<typeof GEOMETRY>;
export type MassSpec = Numbers<typeof MASS>;
export interface ThrustCurve {
  readonly blendFromMach: number;
  readonly fullFromMach: number;
  /** Descending static pressure. Each altitude can cover a different Mach range. */
  readonly levels: readonly {
    pressurePa: number;
    mach: readonly number[];
    ratio: readonly number[];
  }[];
}
export type EngineSpec = Numbers<typeof BASE_ENGINE> & {
  readonly maximum: ThrustCurve;
  readonly military?: ThrustCurve;
};
type RateSample = readonly [
  alphaDeg:number, cxQ:number, cyP:number, cyR:number, czQ:number,
  clP:number, clR:number, cmQ:number, cnP:number, cnR:number,
];
export interface RateTable {
  readonly fullThroughMach: number;
  /** Small-angle pitch terms, faded with the low-speed data. */
  readonly cmAlpha?: number;
  readonly czAlphaDot?: number;
  readonly cmAlphaDot?: number;
  readonly rows: readonly [RateSample, RateSample, ...RateSample[]];
}
/** Full travel values for a high-lift configuration, referenced to the
 * same aerodynamic area as the clean aircraft. */
export type HighLiftSpec = {
  readonly travelRad: number;
  readonly intermediate?: number;
  readonly strokeS: number;
  readonly profileCd?: number;
  readonly clZero: number;
  readonly clAlpha: number;
  readonly inducedK?: number;
  /** Peak lift at full travel, where it differs from the clean peak. */
  readonly clMax?: number;
  readonly ground?: {
    readonly clIncrement?: number;
    readonly clGain?: number;
    readonly inducedRelief: number;
    readonly moment?: {
      readonly marginChange: number;
      readonly pivotCl: number;
      readonly referenceProximity: number;
    };
  };
} & ({ readonly schedule: "hornet" } | { readonly schedule: "viper" } | { readonly schedule: "tiger" } | {
  readonly schedule?: undefined;
  /** An automatic leading edge beside the selected trailing-edge flaps. */
  readonly leadingEdge?: "fulcrum" | "flanker";
  readonly fullThroughPa: number;
  /** Scheduled retraction ends here. Otherwise the limit is hinge load. */
  readonly cleanAtPa?: number;
  readonly hingeExponent?: number;
  /** A two-position switch that raises the flaps at the first calibrated
   * speed and lowers them again at the second. */
  readonly blowUpKnots?: readonly [retract:number, lower:number];
});

/** Automatic leading-edge devices of a delta. The steady polar already
 * holds them on their schedule. Only a departure from it adds increments. */
export interface LeadingEdgeSpec {
  readonly schedule: "mirage" | "gripen";
  readonly travelRad: number;
  readonly strokeS: number;
  /** Share of the lost leading-edge suction the device recovers. */
  readonly suction: number;
  /** Nose-up moment per unit lift with the device fully out. */
  readonly cmPerCl: number;
}
/** Foreplanes driven nose down on the runway to brake. */
export interface CanardBrakeSpec {
  readonly angleRad: number;
  readonly rateRadS: number;
  readonly areaM2: number;
  /** Pivot from the centre of gravity, body axes forward and up. */
  readonly armM: readonly [forward:number, up:number];
}

/** Rolling moment per full aileron deflection. Static pressure selects
 * between the altitude curves. Mach interpolates along each curve. */
export interface RollResponse {
  readonly pressuresPa: readonly [number, number];
  readonly rows: readonly (readonly [mach:number, lowAltitude:number, highAltitude:number])[];
  readonly fadeRad: readonly [start:number, end:number, retention:number];
}
/** Pitch control power against Mach, as a fraction of the low-speed
 * value, at a low and a high reference pressure. */
export interface PitchResponse {
  readonly pressuresPa: readonly [number, number];
  readonly rows: readonly (readonly [mach:number, lowAltitude:number, highAltitude:number])[];
}
/** Fitted landing increments relative to free flight. The independent
 * variable in the flight-test curves is sink rate in feet per second. */
export interface DynamicGround {
  readonly contactHeightM: number;
  readonly referenceCl: number;
  readonly sinkFps: readonly [number,number];
  readonly lift: readonly [base:number, gain:number];
  readonly drag: readonly [base:number, slope:number];
  readonly pitch: readonly [retracted:number, extended:number];
}
export interface DragPolar {
  /** Clean drag over Mach (columns) and squared lift coefficient (rows). */
  readonly mach: readonly number[];
  readonly clSquared: readonly number[];
  readonly cd: readonly (readonly number[])[];
  /** Signed term from a nonzero lift coefficient at minimum drag. */
  readonly linear?: readonly number[];
}
export type AeroSpec = Numbers<typeof BASE_AERO> & {
  readonly dragPolar: DragPolar;
  readonly dynamicGround?: DynamicGround;
  /** Optional point between zero incidence and peak lift. The change in
   * CL mirrors about clZero, with the same per-radian slope on both sides. */
  readonly liftKnot?: { readonly alphaRad: number; readonly deltaCl: number; readonly slope: number };
  readonly rollResponse?: RollResponse;
  readonly pitchResponse?: PitchResponse;
  readonly rateTable?: RateTable;
  readonly highLift?: HighLiftSpec;
  readonly leadingEdge?: LeadingEdgeSpec;
  readonly canardBrake?: CanardBrakeSpec;
  readonly flapFraction?: number;
  /** Lift and drag from a leading edge away from its steady schedule. */
  readonly leadingEdgeIncrement?: { readonly cl: number; readonly cd: number };
};
export type SurfaceSpec = Numbers<typeof SURFACES> & {
  /** Small-signal time constants in seconds, before reaching the slew limit. */
  readonly actuatorLag?: { readonly pitch: number; readonly roll: number; readonly yaw: number };
  /** Incidence range over which the available aileron throw reduces. */
  readonly aileronSchedule?: readonly [startRad:number, endRad:number, retention:number];
  /** Differential roll travel of one tail half at full aileron. */
  readonly differentialTailRad?: number;
  /** Positive magnitude of the nose-down stop for an asymmetric tail. */
  readonly elevatorDownRad?: number;
  /** Starting neutral position of the linkage. Air starts solve their own trim. */
  readonly initialElevatorRad?: number;
};
/** Takeoff and landing gains of a pitch-rate command system. Above the
 * break the incidence feeds back, so trim sets a hands-off incidence. */
export interface TakeoffLandingLaw {
  readonly breakRad: number;
  readonly alphaGain: number;
  readonly limitRad: number;
  readonly limitGain: number;
  readonly stickRateRadS: number;
  readonly rollFraction: number;
  readonly trimRad: readonly [low:number, high:number];
}
/** A stick stop or kicker that the pilot can pull through. Forces are in
 * kgf, with the stick force at full travel converting them to travel. */
export interface StickLimiter {
  readonly forceKgf: number;
  readonly fullTravelForceKgf: number;
}
/** Su-27 SDU: stick and pitch rate only with the gear down, and the
 * ОПР stop at the incidence and load limits in flight. */
export interface FlankerPitch {
  readonly limiter: StickLimiter & { readonly overrideAlphaRad: number };
  readonly takeoffLanding: { readonly rateGain: number; readonly fadeS: number; readonly trimPerS: number };
}
/** MiG-29 linkage: ARU-3V gearing, pitch trim and the СОС kicker. */
export interface FulcrumPitch {
  readonly limiter: StickLimiter & {
    readonly kickTo: number;
    readonly rate: number;
    readonly pitchLeadS: number;
    readonly releaseRad: number;
  };
  readonly trimPerS: number;
  readonly trimAuthority: number;
  /** Extra gearing pressure per unit of ARU rod retraction. */
  readonly aruGearing: number;
}
/** A stick detent the pilot can pull through. Inside it the stick asks for
 * load in proportion to travel, up to the detent load. Beyond it the
 * demand rises to the maximum load factor at the mechanical stop. */
export interface ElasticStop {
  readonly stick: number;
  readonly loadFactor: number;
}
/** F-15 pitch: ratio-changed linkage with series trim, and a CAS that
 * commands load from stick position through limited series servos. */
export interface EaglePitch {
  readonly maxRatio: number;
  readonly casIntegralRad: number;
  readonly casAuthorityRad: number;
  readonly casGainRadPerG: number;
  readonly rateGain: number;
  readonly washoutRadS: number;
  readonly casIntegralRadPerGs: number;
  readonly seriesTrimRadS: number;
  readonly trimPerS: number;
  readonly inhibitAlphaRad: number;
  readonly inhibitGain: number;
}
export type FlcsSpec = Numbers<typeof FLCS> & {
  readonly takeoffLanding?: TakeoffLandingLaw;
  readonly flanker?: FlankerPitch;
  readonly fulcrum?: FulcrumPitch;
  readonly elasticStop?: ElasticStop;
  readonly eagle?: EaglePitch;
  readonly pilotLimit?: "eagle" | "tiger";
};
export type GunSpec = Numbers<typeof GUN>;
export type MissileSpec = Numbers<Omit<typeof MISSILE, "rails">>;

/** Everything the flight model needs to know about one type of aeroplane. */
export interface FlightSpec {
  /** Reference incidence for a trimmed final approach, in still air. */
  approachAlphaRad?: number;
  geometry: GeometrySpec;
  mass: MassSpec;
  engine: EngineSpec;
  aero: AeroSpec;
  surfaces: SurfaceSpec;
  flcs: FlcsSpec;
}

// Standalone calls to the coefficient and thrust functions use the same
// data as the F-16 in flight. Other aircraft inherit only the common values.
export const ENGINE: EngineSpec = { ...BASE_ENGINE, military: VIPER_DRY, maximum: VIPER_MAX };
export const AERO: AeroSpec = { ...BASE_AERO, ...VIPER_DRAG };

export const F16_FLIGHT: FlightSpec = {
  geometry: GEOMETRY,
  mass: MASS,
  engine: ENGINE,
  approachAlphaRad: radians(11),
  aero: {
    ...AERO, rateTable:F16_LOW_SPEED_RATES,
    highLift: {
      schedule:"viper", travelRad:radians(20), strokeS:3,
      clZero:.205, clAlpha:3.54, profileCd:.0031,
      // Dynamic lift increment estimated from similar aspect ratios
      // in NASA TM-4799, figure 8. At h/b=.30 this adds 7.84% lift.
      ground:{clGain:.16,inducedRelief:.30},
    },
  },
  surfaces: { ...SURFACES, differentialTailRad:radians(5.375) },
  flcs: {
    ...FLCS,
    // GR1F-16CJ-1 §1, figs. 1-44 and 1-45 and §6, p. 6-2: pitch rate
    // command, incidence feedback from 10°, about 21° for 1 g, half the
    // cruise roll rate. Gains, stick rate and trim range are estimates.
    // https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=140
    takeoffLanding: {
      breakRad:radians(10), alphaGain:2, limitRad:radians(15), limitGain:2,
      stickRateRadS:radians(34), rollFraction:.5, trimRad:[radians(6),radians(14)],
    },
  },
};
