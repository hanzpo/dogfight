import { clamp, moveToward, smooth } from "../math";
import { configuredAero, liftCoefficient } from "./aero";
import type { airData } from "./air-data";
import type { AeroSpec, CanardBrakeSpec, FlightSpec, LeadingEdgeSpec } from "./config";
import { actuate, type FlcsState } from "./flcs";
import { gripenFlaps } from "./gripen";
import { mirageSlats } from "./mirage";

type Air = ReturnType<typeof airData>;
export type EdgeState = Partial<Pick<FlcsState,"leadingEdgeRad"|"canardBrake"|"commandedAlphaRad">>;
export interface EdgeGround {
  mainLegs: number;
  noseLeg?: boolean;
  idle: boolean;
}

// Polhamus, NASA TN D-3767, eq. 15: with no leading-edge suction the drag
// due to lift is CL tan α. Slats and flaps hold the delta on its
// minimum-drag polar (NASA TM-75793, §7, plate 6), so retracting one
// below its schedule gives back part of the suction already in the polar.
// The Mirage manual, §2.1.6, calls the slats destabilising.
// https://ntrs.nasa.gov/api/citations/19670003842/downloads/19670003842.pdf#page=12
// https://ntrs.nasa.gov/api/citations/19800013819/downloads/19800013819.pdf#page=6
export function edgeIncrement(aero: AeroSpec, alphaRad: number, departure: number, edge: LeadingEdgeSpec) {
  if (!departure) return {cd:0, cm:0};
  const peak = aero.clMaxAlphaRad;
  const attached = 1 - smooth((Math.abs(alphaRad)-peak)/(Math.PI/3-peak));
  const cl = liftCoefficient(alphaRad,aero);
  const suction = Math.max(0,cl*Math.tan(alphaRad) - aero.inducedK*cl*cl);
  return {
    cd:edge.suction * suction * Math.max(0,departure) * attached,
    cm:-edge.cmPerCl * cl * departure * attached,
  };
}

// Flat plate normal force past stall, Hoerner, Fluid-Dynamic Drag, ch. 3:
// about 1.17 broadside.
export function canardBrakeLoads(brake: CanardBrakeSpec, alphaRad: number, fraction: number, flight: FlightSpec) {
  if (!fraction) return {cl:0, cd:0, cm:0};
  const {wingAreaM2, meanChordM} = flight.geometry;
  const force = (deflection:number) => {
    const normal = 1.17 * Math.sin(alphaRad - deflection);
    return {x:normal*Math.sin(deflection), z:normal*Math.cos(deflection)};
  };
  const down = force(brake.angleRad*fraction), free = force(0);
  const x = down.x - free.x, z = down.z - free.z;
  const c = Math.cos(alphaRad), s = Math.sin(alphaRad);
  const area = brake.areaM2 / wingAreaM2;
  const [forward,up] = brake.armM;
  return {
    cl:(z*c + x*s) * area,
    cd:(z*s - x*c) * area,
    cm:(forward*z - up*x) * area / meanChordM,
  };
}

function schedule(edge: LeadingEdgeSpec, alphaRad: number, mach: number, gear: number) {
  return edge.schedule === "mirage" ? mirageSlats(alphaRad,gear) : gripenFlaps(alphaRad,mach);
}

/** Without a time step the devices sit on their schedule, as in trim. */
export function deltaWing(
  flight: FlightSpec, air: Air, alpha: number, gear: number, state: EdgeState, dt?: number, ground?: EdgeGround,
): AeroSpec {
  const {aero} = flight;
  const edge = aero.leadingEdge!;
  const wing = configuredAero(aero,gear);
  // Mirage manual §2.1.3: the slat command also takes a pre-command from
  // the pitch stick. Lead the incidence with the commanded value.
  const lead = dt === undefined || edge.schedule !== "mirage" ? alpha : Math.max(alpha,state.commandedAlphaRad ?? alpha);
  const target = edge.travelRad * schedule(edge,lead,air.mach,gear);
  state.leadingEdgeRad = dt === undefined ? target
    : actuate(state.leadingEdgeRad ?? target,target,edge.travelRad/edge.strokeS,dt);
  const reference = edge.travelRad * schedule(edge,alpha,air.mach,0);
  const increment = edgeIncrement(aero,alpha,(reference-state.leadingEdgeRad)/edge.travelRad,edge);
  const brake = aero.canardBrake;
  let canard = {cl:0, cd:0, cm:0};
  if (brake) {
    const wanted = ground && ground.mainLegs >= 2 && ground.noseLeg && ground.idle ? 1 : 0;
    state.canardBrake = dt === undefined ? wanted
      : moveToward(state.canardBrake ?? wanted,wanted,brake.rateRadS*dt/brake.angleRad);
    canard = canardBrakeLoads(brake,alpha,clamp(state.canardBrake,0,1),flight);
  }
  return {
    ...wing,
    cmZero:wing.cmZero + increment.cm + canard.cm,
    leadingEdgeIncrement:{cl:canard.cl, cd:increment.cd + canard.cd},
  };
}
