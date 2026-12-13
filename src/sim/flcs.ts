import { approachIncidence, trimApproach } from "./hornet";
import { aruExtension, aruTravel, FULCRUM_LEF, fulcrumAlphaLimit } from "./fulcrum";
import { flankerAlphaLimit } from "./flanker";
import { EAGLE_BOOST, EAGLE_STICK, eagleCasLimits, eagleCommand, eagleInterconnect, eagleRatio, eagleRollRatio } from "./eagle";
import { takeoffLandingAlpha, takeoffLandingRate } from "./viper";
import { GRAVITY_MPS2 } from "./atmosphere";
import { alphaForNormalForce, liftCoefficient } from "./aero";
import { F16_FLIGHT, FLCS, type AxisControl, type ElasticStop, type FlcsSpec, type FlightSpec, type SurfaceSpec } from "./config";
import { clamp, lerp, moveToward, radians } from "../math";

export interface SurfaceCommands {
  pitch: number;
  roll: number;
  yaw: number;
}

export interface FlcsState extends SurfaceCommands {
  /** Neutral elevator displacement of a trimmed mechanical linkage. */
  pitchDatum: number;
  /** High-lift actuator position, stored separately from wheel or gear state. */
  flapFraction?: number;
  /** Symmetric deflections, positive down. */
  leadingEdgeRad?: number;
  leadingEdgeLagRad?: number;
  /** MiG-29 LEF commanded out, or Su-27 leading edge retracted for speed. */
  leadingEdgeOut?: boolean;
  /** Incidence, pitch rate and Mach at the last MiG-29 LEF decision. */
  leadingEdgeInputs?: readonly [number, number, number];
  /** Pitching moment of the leading edge away from its steady schedule. */
  leadingEdgeCm?: number;
  /** Su-27 SDU TAKEOFF-LANDING mode in the pitch command mix. */
  sduLanding?: number;
  /** Neutral of a stick-and-rate pitch path, moved by trim. */
  directDatum?: number;
  /** Stick position after a limiter stop, and the stop itself. */
  stickPosition?: number;
  limiterStop?: number;
  kickerEngaged?: boolean;
  /** F-15 CAS integrator, its pitch rate washout, the mechanical
   * stabilator command and the flap blow-up switch. */
  casIntegral?: number;
  /** F-5E auto flap stage and the fixed-flap altitude latch. */
  tigerStage?: number;
  tigerHigh?: boolean;
  casWashout?: number;
  mechanicalPitch?: number;
  flapsBlown?: boolean;
  altFlaps?: boolean;
  aileronDroopRad?: number;
  /** Fraction of the foreplane travel to the braking position. */
  canardBrake?: number;
  /** The Hornet's active program can differ from the cockpit selector. */
  flapMode?: "AUTO" | "HALF" | "FULL";
  /** Pilot selection, independent of actual surface travel. */
  flapSetting?: number;
  /** Fraction of the takeoff and landing control law in the command mix. */
  approachBlend?: number;
  /** Hornet reference incidence and signed duration of the current trim input. */
  approachTrimRad?: number;
  trimHoldS?: number;
  /** Fixed elevator trim for a start inside ground effect. */
  pitchBias?: number;
  /** Low-speed neutral incidence if trimmed away from the default schedule. */
  slowTrimAlphaRad?: number;
  /** Filtered wheel switch for the elevator command path. */
  wheelBlend?: number;
  pitchWashout: number;
  alphaIntegralRad: number;
  commandedAlphaRad: number;
  yawWashout: number;
  departed: boolean;
  commandedG: number;
  limiterActive: boolean;
}

export function createFlcsState(surfaces?: SurfaceSpec): FlcsState {
  const datum = surfaces
    ? clamp((surfaces.initialElevatorRad ?? 0) / surfaces.elevatorMaxRad,pitchMinimum(surfaces),1)
    : 0;
  return {
    pitch: datum,
    roll: 0,
    yaw: 0,
    pitchDatum: datum,
    pitchWashout: 0,
    alphaIntegralRad: 0,
    commandedAlphaRad: 0,
    yawWashout: 0,
    departed: false,
    commandedG: 1,
    limiterActive: false,
  };
}

export interface FlcsInputs {
  weightOnWheels?: boolean;
  gearFraction?: number;
  pitchStick: number;
  pitchTrim?: number;
  rollStick: number;
  yawPedal: number;
  alphaRad: number;
  betaRad: number;
  p: number;
  q: number;
  r: number;
  trueAirspeedMps: number;
  dynamicPressurePa: number;
  /** Measured load normal to relative airflow, along the lift axis. */
  loadFactor: number;
  massKg: number;
  /** Actual axial force after spool, fuel and installation effects. */
  thrustN: number;
  incidenceHoldRateRadS: number;
  pitchCouplingNm: number;
  mach?: number;
  altitudeM?: number;
  /** Lift-axis load that gravity alone would give in unaccelerated flight. */
  gravityLoad?: number;
}

export function gainSchedule(dynamicPressurePa: number, flcs: FlcsSpec = FLCS): number {
  return clamp(flcs.referenceQ / Math.max(dynamicPressurePa, flcs.minGainScheduleQ), 0.25, 2.5);
}

type PitchReference = Pick<FlcsState,"slowTrimAlphaRad"|"approachBlend"|"approachTrimRad">;

export function pitchDemand(
  stick:number, liftPerWeight:number, flight:FlightSpec, reference?:PitchReference, thrustPerWeight = 0,
) {
  const law = flight.flcs.takeoffLanding;
  const trim = reference?.approachTrimRad ?? law?.breakRad;
  const approach = reference?.approachBlend ?? 0;
  if (trim !== undefined && approach > 0) {
    const alpha = law ? takeoffLandingAlpha(stick,trim,law) : approachIncidence(stick,trim);
    const goalG = liftPerWeight * liftCoefficient(alpha,flight.aero) + thrustPerWeight*Math.sin(alpha);
    if (approach === 1) return {alpha, goalG, speedLimited:false, loadAuthority:0};
    const up = loadDemand(stick,liftPerWeight,flight,reference?.slowTrimAlphaRad,thrustPerWeight);
    return {
      alpha:lerp(up.alpha,alpha,approach), goalG:lerp(up.goalG,goalG,approach),
      speedLimited:up.speedLimited, loadAuthority:up.loadAuthority*(1-approach),
    };
  }
  return loadDemand(stick,liftPerWeight,flight,reference?.slowTrimAlphaRad,thrustPerWeight);
}

/** Convert a pilot demand into a reachable command. At cruise, the stick
 * requests load. As dynamic pressure falls, distribute the remaining lift
 * across the travel instead of mapping the whole aft range to the stop.
 * The rational response is monotone, bounded and exactly linear for k=1. */
function loadDemand(
  stick: number, liftPerWeight: number, flight: FlightSpec, slowTrimAlphaRad = flight.flcs.slowTrimAlphaRad,
  thrustPerWeight = 0,
) {
  const { aero, flcs } = flight;
  const aft = stick >= 0;
  const alphaStop = aft ? flcs.alphaLimitRad : -flcs.alphaLimitRad * flcs.negativeAlphaLimitFraction;
  // Normal load includes the component of thrust perpendicular to
  // the relative airflow. Use the same force law to find the limit and
  // to invert the demand. At rest with no thrust, use the limiting CL
  // schedule for surface commands while the attainable load stays zero.
  const unloaded = liftPerWeight === 0 && thrustPerWeight === 0;
  const scale = unloaded ? 1 : liftPerWeight;
  const normal = (alpha:number) => scale*liftCoefficient(alpha,aero) + thrustPerWeight*Math.sin(alpha);
  const stop = normal(alphaStop);
  const trim = normal(slowTrimAlphaRad);
  const speedLimited = unloaded || trim <= 1;
  const level = speedLimited ? trim : 1;
  const gLimit = aft ? flcs.maxLoadFactor : flcs.minLoadFactor;
  const limit = unloaded || Math.abs(stop) < Math.abs(gLimit) ? stop : gLimit;
  const range = Math.abs(limit-level);
  const reserve = unloaded ? 0 : clamp((trim - .8)/.45,0,1);
  const gradient = clamp(Math.abs(gLimit-1) / Math.max(range,1e-6),1,6);
  const k = lerp(1,gradient,reserve*reserve*(3-2*reserve));
  // Preserve the small-signal g gradient into the flare. Above the knee,
  // match the linear segment's derivative and reach the limit at full stick.
  const knee = .6;
  const x = k * Math.abs(stick);
  const tail = (k - 1) / ((1-knee)*(k-knee));
  const fraction = x <= knee ? x : knee + (x-knee) / (1+tail*(x-knee));
  const detent = aft && !unloaded ? flcs.elasticStop : undefined;
  const goal = detent ? elasticDemand(Math.abs(stick),detent,level,limit,gLimit) : lerp(level,limit,fraction);
  const alpha = speedLimited && stick === 0 ? slowTrimAlphaRad
    : alphaForNormalForce(goal,scale,thrustPerWeight,aero);
  return {
    goalG:unloaded ? 0 : goal, speedLimited, alpha,
    loadAuthority:unloaded ? 0 : clamp(Math.abs(stop/gLimit)-1,0,1),
  };
}

// Where lift runs out first, the detent keeps its share of the range.
function elasticDemand(stick: number, detent: ElasticStop, level: number, limit: number, gLimit: number) {
  const held = lerp(level,limit,(detent.loadFactor-1)/(gLimit-1));
  if (stick <= detent.stick) return lerp(level,held,stick/detent.stick);
  return lerp(held,limit,(stick-detent.stick)/(1-detent.stick));
}

// The actuator state is proportional to actual displacement. Both
// directions use the same radians per unit, including across neutral.
export function pitchMinimum(surfaces: SurfaceSpec) {
  return -(surfaces.elevatorDownRad ?? surfaces.elevatorMaxRad) / surfaces.elevatorMaxRad;
}

function equilibriumPitch(alpha: number, qHat: number, { aero }: FlightSpec) {
  return -(aero.cmZero + aero.cmAlpha * alpha + aero.cmQ * qHat) / aero.cmPitchCommand;
}

/** Initialize the same zero-rate solution that the neutral control law sees. */
export function trimFlcs(
  alpha: number, qbar: number, massKg: number, flight: FlightSpec, thrustN: number, groundCm = 0,
) {
  const liftPerWeight = qbar * flight.geometry.wingAreaM2 / (massKg * GRAVITY_MPS2);
  const reference = pitchDemand(0,liftPerWeight,flight,undefined,thrustN / (massKg*GRAVITY_MPS2));
  const state = createFlcsState();
  if (groundCm) state.pitchBias = -groundCm / flight.aero.cmPitchCommand;
  state.pitch = clamp(equilibriumPitch(alpha,0,flight) + (state.pitchBias ?? 0),pitchMinimum(flight.surfaces),1);
  state.pitchDatum = state.pitch;
  state.commandedAlphaRad = alpha;
  // In the incidence regime the load integrator must be free to unwind.
  // Store the trimmed neutral point in the stick schedule itself. As speed
  // rises, the ordinary one-g branch takes over without a mode switch.
  if (reference.speedLimited) {
    // A failed trim against the stop must leave the aft stick usable.
    if (alpha < flight.flcs.alphaLimitRad) state.slowTrimAlphaRad = alpha;
  } else {
    const limit = flight.flcs.alphaIntegralLimitRad;
    state.alphaIntegralRad = clamp(alpha-reference.alpha,-limit,limit);
  }
  return state;
}

/** A mechanical channel retains its stick path and rate damper. The
 * augmentation servo cannot displace the linkage beyond its own travel. */
export function driveAxis(
  axis: AxisControl, command: number, stick: number, rate: number, pressure: number, datum = 0, bias = 0,
) {
  if (axis.type === "command") return clamp(command,-1,1);
  const pilot = datum + stick * axis.gearingPa / (axis.gearingPa+pressure);
  const damper = rate * axis.damping;
  if (axis.damperOnly) return clamp(pilot - clamp(damper-bias,-axis.servoTravel,axis.servoTravel),-1,1);
  const lever = pilot - damper;
  return clamp(lever + clamp(command-lever,-axis.servoTravel,axis.servoTravel),-1,1);
}

/** A preloaded stop. Input is pilot force over the force at full travel.
 * Up to the stop the stick follows it, the next band of force only loads
 * the preload, and beyond that the stick moves on with the force. */
export function stickThroughStop(input: number, stop: number, band: number) {
  if (input <= stop) return input;
  return Math.max(stop,input-band);
}

function trimStep(state: FlcsState, direction: number, perS: number, dt: number) {
  if (!direction) {
    state.trimHoldS = 0;
    return 0;
  }
  const held = Math.sign(state.trimHoldS ?? 0) === direction ? Math.abs(state.trimHoldS!) : 0;
  state.trimHoldS = direction*(held+dt);
  return direction*perS*(held ? dt : Math.max(dt,.1));
}

// GAF T.O. 1F-MIG29-1, pp. 1-61 to 1-68. A mechanical linkage, trimmed
// over 80% of the taileron travel, with the ARU stops and series dampers
// that also cancel the LEF pitching moment while the LEF are out, the
// flaps up and the dampers on. The kicker pushes the stick forward of
// neutral at the incidence limit, or earlier with pitch rate, until 17 kp
// more is applied. Practical Aerodynamics §4.3, figs. 4.8–4.9: the ARU
// also raises the stick-to-taileron ratio as its rod retracts. Its share
// on top of the fitted feel schedule, the kick position, its rate, lead
// and release margin are estimates.
// https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/105.webp
// https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=84
function fulcrumPitch(state: FlcsState, input: FlcsInputs, flight: FlightSpec, rate: number, dt: number) {
  const { flcs, aero, surfaces } = flight;
  const spec = flcs.fulcrum!;
  const lower = pitchMinimum(surfaces);
  const trim = trimStep(state,input.pitchTrim ?? 0,spec.trimPerS,dt);
  const datum = clamp((state.pitchDatum ?? 0) + trim,lower*spec.trimAuthority,spec.trimAuthority);
  state.pitchDatum = datum;
  const {limiter} = spec;
  const band = limiter.forceKgf / limiter.fullTravelForceKgf;
  const free = 1 + band;
  const armed = !input.weightOnWheels && !(input.gearFraction ?? 0);
  const limit = fulcrumAlphaLimit(state.leadingEdgeRad ?? 0);
  const predicted = input.alphaRad + limiter.pitchLeadS*Math.max(0,input.q);
  const engaged = armed && (predicted >= limit || (!!state.kickerEngaged && predicted > limit-limiter.releaseRad));
  let stop = state.limiterStop ?? free;
  if (engaged && !state.kickerEngaged) stop = Math.min(stop,state.stickPosition ?? input.pitchStick);
  stop = moveToward(stop,engaged ? limiter.kickTo : free,limiter.rate*dt);
  state.kickerEngaged = engaged;
  state.limiterStop = stop;
  const position = stickThroughStop(input.pitchStick,stop,band);
  state.stickPosition = position;
  state.limiterActive = input.pitchStick > stop;
  state.alphaIntegralRad = 0;
  state.commandedG = input.loadFactor;
  state.commandedAlphaRad = input.alphaRad;
  const speedOfSound = input.mach ? input.trueAirspeedMps/input.mach : 340.294;
  const extension = aruExtension(input.trueAirspeedMps,input.altitudeM ?? 0,speedOfSound);
  const travel = aruTravel(extension);
  const lever = position * (position < 0 ? datum-lower : 1-datum);
  const out = (state.leadingEdgeRad ?? 0) / FULCRUM_LEF.downRad * (state.flapFraction ? 0 : 1);
  const bias = -(state.leadingEdgeCm ?? 0) / aero.cmPitchCommand * out;
  const gearing = input.dynamicPressurePa * (1 + spec.aruGearing*(1-extension));
  const tail = driveAxis(flcs.pitchControl,0,lever,rate,gearing,datum,bias);
  return clamp(tail,lower*travel.down,travel.up);
}

// T.O. 1F-15C-1 §§3.11.1 and 3.14.1 and NASA TM-72861 appendix. The stick
// moves the stabilator through the pitch ratio changer, the series trim
// unloads the CAS, and the CAS commands load from stick position with
// washed-out pitch rate damping and a stall inhibitor. TN D-7941 fig. 11
// and table 2 give the loop shape and the scale-model gains; the full-scale
// gains, the trim rate and the inhibitor threshold are estimates.
// https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=25
function eaglePitch(state: FlcsState, input: FlcsInputs, flight: FlightSpec, dt: number) {
  const { flcs, surfaces } = flight;
  const spec = flcs.eagle!;
  const lower = pitchMinimum(surfaces);
  const max = surfaces.elevatorMaxRad;
  let datum = clamp((state.pitchDatum ?? 0) + trimStep(state,input.pitchTrim ?? 0,spec.trimPerS,dt),lower,1);
  const stick = input.pitchStick;
  const lever = stick * (stick < 0 ? EAGLE_STICK.forwardM/EAGLE_STICK.aftM : 1);
  const ratio = eagleRatio(flight,input.dynamicPressurePa,input.trueAirspeedMps);
  const trimStepMax = spec.seriesTrimRadS/max*dt;
  if (input.weightOnWheels && Math.abs(stick) > .1) datum = clamp(datum + Math.sign(stick)*trimStepMax,lower,1);
  const mechanical = clamp(datum + lever*ratio,-EAGLE_BOOST.downRad/max,EAGLE_BOOST.upRad/max);
  state.mechanicalPitch = mechanical * max;
  const command = eagleCommand(stick);
  state.casWashout = (state.casWashout ?? 0) + (input.q - (state.casWashout ?? 0)) * -Math.expm1(-dt*spec.washoutRadS);
  const washed = input.q - state.casWashout;
  const limits = eagleCasLimits(mechanical*max,spec.casAuthorityRad);
  const up = limits.up/max, down = limits.down/max;
  const error = command - 1 - (input.loadFactor - (input.gravityLoad ?? 1));
  const inhibit = spec.inhibitGain * Math.max(0,input.alphaRad - spec.inhibitAlphaRad);
  const fixed = (spec.casGainRadPerG*error - spec.rateGain*washed - inhibit)/max;
  const held = spec.casIntegralRad/max;
  let integral = state.casIntegral ?? 0;
  let next = integral + spec.casIntegralRadPerGs/max * error * dt;
  if (inhibit > 0) next = Math.min(next,integral);
  const free = clamp(fixed + integral,-down,up);
  if (input.weightOnWheels) integral *= Math.exp(-dt/.5);
  else if (free === fixed + integral || Math.abs(next) < Math.abs(integral)) integral = clamp(next,-held,held);
  if (!input.weightOnWheels && Math.abs(stick) < .1 && !inhibit) {
    const moved = clamp(datum + clamp(integral,-trimStepMax,trimStepMax),lower,1) - datum;
    datum += moved;
    integral -= moved;
  }
  state.pitchDatum = datum;
  state.casIntegral = integral;
  state.commandedG = command;
  state.commandedAlphaRad = input.alphaRad;
  state.limiterActive = false;
  return clamp(mechanical + clamp(fixed + integral,-down,up),lower,1);
}

/** Stick position where the commanded incidence or load reaches the limit. */
function flankerStop(
  input: FlcsInputs, flight: FlightSpec, command: FlightSpec, state: FlcsState, liftPerWeight: number,
  thrustPerWeight: number,
) {
  const alpha = flankerAlphaLimit(input.mach ?? 0);
  const over = (stick:number) => {
    const demand = pitchDemand(stick,liftPerWeight,command,state,thrustPerWeight);
    return demand.alpha >= alpha || demand.goalG >= flight.flcs.maxLoadFactor;
  };
  if (over(0)) return 0;
  if (!over(1)) return 1;
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low+high)/2;
    if (over(middle)) high = middle;
    else low = middle;
  }
  return low;
}

function longitudinal(
  state: FlcsState, input: FlcsInputs, flight: FlightSpec, speed: number, schedule: number, dt: number,
) {
  const { flcs, geometry } = flight;
  state.pitchWashout += (input.q - state.pitchWashout) * -Math.expm1(-dt/1.2);
  const rate = input.q - state.pitchWashout;
  if (flcs.fulcrum) return fulcrumPitch(state,input,flight,rate,dt);
  if (flcs.eagle) return eaglePitch(state,input,flight,dt);
  const lower = pitchMinimum(flight.surfaces);
  const datum = state.pitchDatum ?? 0;
  // Map each half of the mechanical stick to the physical travel left
  // on that side of trim. The damper still acts on surface displacement.
  const lever = input.pitchStick * (input.pitchStick < 0 ? datum-lower : 1-datum);
  const drive = (command:number) => Math.max(lower,driveAxis(flcs.pitchControl,command,lever,rate,
    input.dynamicPressurePa,datum));
  if (flcs.pitchControl.type === "linkage" && flcs.pitchControl.servoTravel === 0) {
    state.limiterActive = false;
    state.alphaIntegralRad = 0;
    state.commandedG = input.loadFactor;
    state.commandedAlphaRad = input.alphaRad;
    return drive(0);
  }
  const liftPerWeight = input.dynamicPressurePa * geometry.wingAreaM2 / (input.massKg * GRAVITY_MPS2);
  const thrustPerWeight = input.thrustN / (input.massKg * GRAVITY_MPS2);
  const flanker = flcs.flanker;
  const direct = flanker ? state.sduLanding ?? 0 : 0;
  let stick = input.pitchStick;
  let command = flight;
  if (flanker) {
    // Su-27SK РЛЭ book 1, §4 and book 2, §9. The ОПР works in FLIGHT mode
    // only: a 15 kgf step at the permitted incidence or load. The
    // full-travel force and the override incidence are estimates.
    // https://ru.djvu.online/file/aZDrdK2pk5MFY
    // https://studfile.net/preview/6713501/page:9/
    const {limiter} = flanker;
    command = {...flight, flcs:{...flcs, alphaLimitRad:limiter.overrideAlphaRad,
      negativeAlphaLimitFraction:flcs.alphaLimitRad*flcs.negativeAlphaLimitFraction/limiter.overrideAlphaRad}};
    const stop = flankerStop(input,flight,command,state,liftPerWeight,thrustPerWeight);
    state.limiterStop = stop;
    const band = limiter.forceKgf / limiter.fullTravelForceKgf;
    stick = lerp(stickThroughStop(input.pitchStick,stop,band),input.pitchStick,direct);
    state.stickPosition = stick;
  }
  const demand = pitchDemand(stick,liftPerWeight,command,state,thrustPerWeight);
  const approach = state.approachBlend ?? 0;
  const law = flcs.takeoffLanding;
  const landing = law && approach > 0 ? approach : 0;
  const held = landing ? pitchDemand(input.pitchStick,liftPerWeight,flight,{...state,approachBlend:0},thrustPerWeight)
    : demand;
  const min = -flcs.alphaLimitRad * flcs.negativeAlphaLimitFraction;
  const max = flanker ? flanker.limiter.overrideAlphaRad : flcs.alphaLimitRad;
  const raw = demand.alpha + state.alphaIntegralRad * (1-approach);
  const target = clamp(raw,min,max);
  state.commandedAlphaRad = target;
  state.commandedG = demand.goalG;
  state.limiterActive = !input.weightOnWheels && (flanker ? direct < .5 && input.pitchStick > state.limiterStop!
    : raw >= max-1e-7 || raw <= min+1e-7);

  // Measured load feedback supplements the incidence loop. Convert its
  // error into an equivalent change of incidence using the local pressure.
  const error = demand.goalG - input.loadFactor;
  const liftSlope = liftPerWeight * flight.aero.clAlpha + thrustPerWeight * Math.cos(input.alphaRad);
  // Leave rapid tracking to the rate loop. Bias correction should
  // not accumulate while the aircraft is still pitching to a new demand.
  const tracking = 1 / (1 + (error / 1.5)**2 + ((target-input.alphaRad)/radians(1))**2);
  // With no lift in reserve, asking for more g as lift falls past
  // stall would introduce positive feedback. Incidence takes priority.
  const feedbackAngle = error / Math.max(8,liftSlope);
  const blend = held.loadAuthority * clamp(Math.abs(input.pitchStick)*3,0,1);
  const gain = flcs.alphaTrackingGain
    * (law ? 1 : lerp(1,flcs.approachPitchGain,state.approachBlend ?? input.gearFraction ?? 0));
  const cruiseAlpha = landing ? clamp(held.alpha + state.alphaIntegralRad * (1-approach),min,max) : target;
  const cruiseAngle = landing ? (held.goalG - input.loadFactor) / Math.max(8,liftSlope) : feedbackAngle;
  const cruise = input.incidenceHoldRateRadS + gain * (cruiseAlpha-input.alphaRad)
    + blend * flcs.loadFeedbackGain * cruiseAngle;
  const qCommand = landing ? lerp(cruise,clamp(takeoffLandingRate(input.pitchStick,input.alphaRad,
    state.approachTrimRad ?? law!.breakRad,law!),
    (flcs.minLoadFactor-1)*GRAVITY_MPS2/speed,(flcs.maxLoadFactor-1)*GRAVITY_MPS2/speed),landing) : cruise;
  // A rolling aircraft can pitch with zero aerodynamic pitching moment.
  // Request the extra elevator needed to oppose that moment, scheduling
  // down the compensation where dynamic pressure gives little authority.
  const pitchScale = Math.max(input.dynamicPressurePa,flcs.minGainScheduleQ)
    * geometry.wingAreaM2 * geometry.meanChordM * flight.aero.cmPitchCommand;
  const pitchTrim = equilibriumPitch(input.alphaRad,qCommand * geometry.meanChordM/(2*speed),flight)
    + input.pitchCouplingNm / pitchScale;
  const feedback = flcs.pitchRateGain * schedule;
  const damping = flcs.pitchRateDamping * rate;
  // As the nose wheel unloads, the main gear reaction still resists
  // rotation. Dampen the transient rate in the direct elevator path.
  const ground = input.pitchStick + equilibriumPitch(0,0,flight) - feedback*(input.q+rate);
  let air = pitchTrim + feedback * (qCommand - input.q) + (state.pitchBias ?? 0);
  if (flanker && direct > 0) {
    // Su-27SK РЛЭ book 2, §9: TAKEOFF-LANDING moves the stabilator by stick
    // and pitch rate only. The rate gain and trim rate are estimates.
    const {rateGain,trimPerS} = flanker.takeoffLanding;
    const neutral = clamp((state.directDatum ?? state.pitch) + trimStep(state,input.pitchTrim ?? 0,trimPerS,dt),lower,1);
    state.directDatum = neutral;
    const lever = input.pitchStick * (input.pitchStick < 0 ? neutral-lower : 1-neutral);
    air = lerp(air,neutral + lever - rateGain*input.q,direct);
  } else if (flanker) {
    state.directDatum = undefined;
  }
  // Only filter the switch for command mixing. Use one centre-to-stop
  // actuator transit as the filter time constant in both directions.
  // Contact impulses, wheel loads and indicated gear state stay immediate.
  const onWheels = input.weightOnWheels ? 1 : 0;
  const tau = flight.surfaces.elevatorMaxRad / flight.surfaces.elevatorRateRadS;
  const previous = state.wheelBlend ?? onWheels;
  state.wheelBlend = lerp(previous,onWheels,-Math.expm1(-dt/tau));
  const request = lerp(air,ground,state.wheelBlend) - damping;

  const actual = drive(request);
  const stop = (raw >= max && error > 0) || (raw <= min && error < 0) || ((request-actual)*error > 1e-10);
  if (input.weightOnWheels || state.departed || demand.speedLimited || approach > .001 || direct > .001) {
    state.alphaIntegralRad *= Math.exp(-dt/.5);
  } else if (!stop) {
    // Integrate an incidence error. A fixed radians-per-g conversion
    // makes trim recovery slow in a flare and too fast at high pressure.
    state.alphaIntegralRad = clamp(state.alphaIntegralRad + flcs.alphaIntegralGain*tracking*feedbackAngle*dt,
      -flcs.alphaIntegralLimitRad,flcs.alphaIntegralLimitRad);
  }
  return actual;
}

function lateral(
  state: FlcsState, input: FlcsInputs, flight: FlightSpec, speed: number, schedule: number, dt: number,
) {
  const { aero, flcs, geometry } = flight;
  const halfSpan = geometry.referenceSpanM / (2 * speed);
  const pHat = input.p * halfSpan;
  const rHat = input.r * halfSpan;
  const fade = clamp(1 - .65 * (Math.abs(input.alphaRad) - flcs.rollAlphaFadeStartRad)
    / (flcs.alphaLimitRad - flcs.rollAlphaFadeStartRad), .35, 1);
  // Both push and pull can exhaust the yaw authority during a roll.
  const loadLimit = 1 - flcs.loadedRollReduction * Math.abs(input.pitchStick);
  const law = flcs.takeoffLanding;
  const approach = state.approachBlend ?? (law ? 0 : input.gearFraction ?? 0);
  const gearLimit = law ? 1 : lerp(1,flcs.approachRollFraction,approach);
  // Leave yaw authority to arrest growing sideslip in a loaded roll.
  // Only reduce the requested rate. External moments can still exceed it.
  const slip = clamp((Math.abs(input.betaRad)/aero.betaDepartureRad-.12)/.6,0,1);
  const used = clamp((Math.abs(state.yaw)-.35)/.55,0,1);
  const yawMargin = 1 - .7 * slip * used;
  // Schedule the rate demand with equivalent airspeed. Keep the same
  // low-pressure floor as the gain schedule so the stick works at rest.
  const pressure = clamp(input.dynamicPressurePa,flcs.minGainScheduleQ,flcs.referenceQ);
  const speedRatio = Math.sqrt(pressure/flcs.referenceQ);
  const scheduled = input.rollStick * flcs.maxRollRateRadS * fade * loadLimit * gearLimit * speedRatio;
  const rollRate = law ? lerp(scheduled,input.rollStick*flcs.maxRollRateRadS*law.rollFraction,approach) : scheduled;
  const pCommand = rollRate * Math.cos(input.alphaRad) * yawMargin * (state.departed ? .3 : 1);
  const rollTrim = -(aero.clP*pCommand*halfSpan + aero.clBeta*input.betaRad + aero.clR*rHat) / aero.clRollCommand;
  // The F-15 roll and yaw linkages carry the ratio changer and the
  // aileron-rudder interconnect. The CAS still senses stick force.
  const eagle = !!flcs.eagle;
  const mechanical = state.mechanicalPitch ?? 0;
  const rollStick = eagle ? input.rollStick * eagleRollRatio(mechanical,input.gearFraction ?? 0,input.r) : input.rollStick;
  const interconnect = eagle && !input.weightOnWheels
    ? eagleInterconnect(mechanical,state.flapFraction ?? 0,input.mach ?? 0) * rollStick
      * flight.surfaces.aileronMaxRad / flight.surfaces.rudderMaxRad : 0;
  let roll = driveAxis(flcs.rollControl,rollTrim + flcs.rollRateGain * schedule * (pCommand-input.p),
    rollStick,input.p,input.dynamicPressurePa);

  const range = flight.surfaces.aileronSchedule;
  if (range) {
    const [start,end,retention] = range;
    const t = clamp((input.alphaRad-start)/(end-start),0,1);
    const travel = lerp(1,retention,t*t*(3-2*t));
    roll = clamp(roll,-travel,travel);
  }

  // A roll about the stability axis requires r = p tan(alpha). Start the
  // rudder with the roll request. The physical damper and its washout
  // still sense the actual rates, including any external disturbances.
  const slope = flcs.coordinationGain * Math.tan(clamp(input.alphaRad,-.6,.6));
  const yawError = input.r - slope*input.p;
  state.yawWashout += (yawError-state.yawWashout) * -Math.expm1(-dt/1.5);
  const betaCommand = -input.yawPedal * flcs.maxCommandedSideslipRad;
  const yawTrim = -(aero.cnBeta*betaCommand + aero.cnP*pHat + aero.cnR*rHat + aero.cnRollCommand*roll) / aero.cnYawCommand;
  const yawDemand = clamp(yawTrim,-1,1) + flcs.sideslipGain * schedule * (input.betaRad-betaCommand)
    + flcs.yawDamperGain * schedule * (slope*pCommand - input.r + state.yawWashout);
  const yaw = driveAxis(flcs.yawControl,yawDemand,input.yawPedal + interconnect,yawError-state.yawWashout,
    input.dynamicPressurePa);
  return {roll,yaw};
}

/** Control laws may update controller memory, never aircraft motion. */
export function controlLaws(
  state: FlcsState, input: FlcsInputs, dt: number, flight: FlightSpec = F16_FLIGHT,
): SurfaceCommands {
  const { aero, flcs } = flight;
  const schedule = gainSchedule(input.dynamicPressurePa,flcs);
  const speed = Math.max(input.trueAirspeedMps,30);
  if (Math.abs(input.alphaRad) > aero.alphaDepartureRad || Math.abs(input.betaRad) > aero.betaDepartureRad) {
    state.departed = true;
  } else if (Math.abs(input.alphaRad) < .35 && Math.abs(input.betaRad) < .17 && Math.abs(input.r) < .5) {
    state.departed = false;
  }
  const law = flcs.takeoffLanding;
  if (state.flapMode || (law && state.approachTrimRad !== undefined)) {
    trimApproach(state,input.pitchTrim ?? 0,dt,law?.trimRad);
  }
  const pitch = longitudinal(state,input,flight,speed,schedule,dt);
  const {roll,yaw} = lateral(state,input,flight,speed,schedule,dt);
  return {pitch,roll,yaw};
}

/**
 * Exact step with a held demand. Far from the target the actuator slews
 * at its rate limit. Once the remaining error is rate × tau it follows
 * a first-order response, even if the transition falls within this step.
 */
export function actuate(value: number, target: number, rate: number, dt: number, tau = 0) {
  if (dt === 0 || rate === 0 || value === target) return value;
  if (tau === 0) return moveToward(value,target,rate*dt);
  const error = target - value;
  const lineTime = Math.max(0, Math.abs(error)/rate - tau);
  if (lineTime >= dt) return moveToward(value,target,rate*dt);
  const remaining = Math.min(Math.abs(error), rate*tau);
  return target - Math.sign(error)*remaining*Math.exp(-(dt-lineTime)/tau);
}

/** Every control architecture drives the same rate- and travel-limited actuators. */
export function stepActuators(
  state: SurfaceCommands, wanted: SurfaceCommands, dt: number, surfaces: FlightSpec["surfaces"],
) {
  const { actuatorLag } = surfaces;
  state.pitch = actuate(state.pitch,clamp(wanted.pitch,pitchMinimum(surfaces),1),
    surfaces.elevatorRateRadS/surfaces.elevatorMaxRad,dt,actuatorLag?.pitch);
  state.roll = actuate(state.roll,clamp(wanted.roll,-1,1),
    surfaces.aileronRateRadS/surfaces.aileronMaxRad,dt,actuatorLag?.roll);
  state.yaw = actuate(state.yaw,clamp(wanted.yaw,-1,1),
    surfaces.rudderRateRadS/surfaces.rudderMaxRad,dt,actuatorLag?.yaw);
}

export function stepFlcs(state: FlcsState, input: FlcsInputs, dt: number, flight: FlightSpec = F16_FLIGHT): FlcsState {
  stepActuators(state,controlLaws(state,input,dt,flight),dt,flight.surfaces);
  return state;
}
