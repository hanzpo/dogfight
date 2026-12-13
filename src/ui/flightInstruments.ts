import type { ThumbZones } from "./input/touch";
import { CARRIER_NAME, LAUNCH_TRACKS, SHUTTLE_START } from "../sim/carrier-layout";
import { CarrierDeck, shipTrack } from "../sim/carrier-motion";
import { deckApproach } from "../sim/carrier-start";
import { launchToe, PICKUP } from "../sim/carrier-gear";
import { deckSpeed } from "../sim/flight-log";
import { nearestBase } from "../sim/airfield";
import { designators, toLocal, WORLD } from "../sim/world";
import { clamp, degrees } from "../math";
import { FLIGHT_RADIUS } from "../sim/practice";
import { GEAR_TICKS } from "../sim/runway";
import { destination, MISSION_RADIUS, steeringBase, steeringToCarrier, steeringToChoice, type Sortie } from "../sim/sortie";
import type { AircraftState } from "../sim/types";
import { AIRFRAMES, type AirframeId } from "../sim/airframes";

export function tenths(value: number) {
  return Math.abs(value) < .05 ? "0.0" : value.toFixed(1);
}

// The direction of a near-zero velocity is undefined. Match the threshold
// used to draw the flight path marker and leave the line blank while parked.
export function alphaLabel(jet: Pick<AircraftState, "velocity" | "aoaRad">, prefix: string) {
  return jet.velocity.lengthSq() > 1 ? prefix + " " + tenths(degrees(jet.aoaRad)) : "";
}

/** The Hornet indicates the selected program, not an angle. Call out
 * the AUTO override when a landing detent is still selected at speed. */
/** The reference incidence the landing law holds, while the pilot can trim it. */
export function trimLabel({approachTrimRad,flapMode}: Pick<AircraftState["flcs"],"approachTrimRad"|"flapMode">) {
  return approachTrimRad === undefined || flapMode === "AUTO" ? "" : "TRIM " + degrees(approachTrimRad).toFixed(1);
}

/** Pitch trim moves the stick datum: on the MiG-29 linkage at all times,
 * on the Su-27 in TAKEOFF-LANDING mode, and in the Hornet and Viper laws. */
export function pitchTrim(airframe: AirframeId, flcs: Pick<AircraftState["flcs"],"approachTrimRad"|"flapMode"|"sduLanding">) {
  const law = AIRFRAMES[airframe].flcs;
  return !!trimLabel(flcs) || !!law.fulcrum || !!law.eagle || !!law.flanker && (flcs.sduLanding ?? 0) > 0;
}

export function flapLabel(
  {flapFraction = 0,flapSetting,flapMode,altFlaps,leadingEdgeLagRad,leadingEdgeRad = 0,tigerStage}:
    Pick<AircraftState["flcs"],"flapFraction"|"flapSetting"|"flapMode"|"altFlaps"|"leadingEdgeLagRad"|"leadingEdgeRad"
      |"tigerStage">,
  travelRad = 0,
) {
  if (tigerStage !== undefined) {
    const mode = ["UP","FXD","AUTO","FULL"][Math.round((flapSetting ?? 2/3)*3)];
    const position = Math.round(degrees(leadingEdgeRad)) + "/" + Math.round(degrees(travelRad*flapFraction));
    return position === "0/0" ? mode === "AUTO" ? "" : "FLP " + mode : "FLP " + mode + " " + position;
  }
  if (flapMode) {
    const selected = flapSetting === 1 ? "FULL" : flapSetting ? "HALF" : "AUTO";
    return selected === flapMode ? "FLP " + selected : selected + "/" + flapMode;
  }
  const angle = Math.round(degrees(travelRad*flapFraction));
  if (leadingEdgeLagRad !== undefined) return (altFlaps ? "ALT " : "") + (angle || altFlaps ? "FLP " + angle : "");
  const selected = Math.round(degrees(travelRad*(flapSetting ?? flapFraction)));
  if (angle !== selected) return "FLP " + angle + "/" + selected;
  return angle ? "FLP " + angle : "";
}

/** Idle configuration needs no annunciation. Gear travel, braking and a missing
 * undercarriage on short final do. Independent of the camera and input device. */
export function configuration(s: Sortie | undefined, airbrakeTicks = 0) {
  const airbrake = airbrakeTicks > 0 ? "SPD BRK" : "";
  if (!s) return {gear:"", brake:airbrake};
  const flight = s.phase === "flight";
  const gear = s.gearTicks > 0 && s.gearTicks < GEAR_TICKS
    ? s.gearDown ? "GEAR EXT" : "GEAR RET"
    : flight && s.gearTicks === GEAR_TICKS ? "GEAR" : "";
  const brake = flight ? airbrake : s.brake ? "BRK" : "";
  const hook = s.carrier?.hookDown && !s.carrier.cable ? "HOOK" : "";
  return {gear, brake:[brake,hook].filter(Boolean).join(" ")};
}

/** Keep the upper corners for the two 44px buttons and the gear switch in
 * landscape. The selection chevron extends another 11px to the left. */
export function instrumentColumns(width:number, halfWidth:number, wideTouch:boolean) {
  const stores = width/2 - halfWidth - 58;
  const engine = width/2 + halfWidth + 66;
  return wideTouch ? {stores:Math.max(128,stores), engine:Math.min(width-110,engine)} : {stores,engine};
}

/** Keep the airspeed indication live even at rest on a moving ship.
 * Give the pilot a separate taxi speed in the same units. */
export function deckReadout(s: Sortie | undefined, jet: AircraftState, speedScale: number) {
  const op = s?.carrier;
  if (!op?.onDeck) return "";
  return "DECK " + Math.round(deckSpeed(jet,new CarrierDeck(op.time))*speedScale);
}

/** Use deck coordinates for both the approaching aircraft and the
 * launch attachment. The pointer does not fly or steer the aircraft. */
export function deckNotice(s: Sortie, jet: AircraftState) {
  const op = s.carrier;
  if (!op || jet.airframe !== "fa18c") return "";
  if (op.cable) {
    const wire = "WIRE " + (op.cable.wire+1);
    return jet.controls.throttle < .15 ? wire : wire + "  IDLE";
  }
  if (op.bolterAt !== undefined && op.time-op.bolterAt < 3) return "BOLTER";
  if (op.shuttle) {
    if (op.shuttle.release !== undefined) return "";
    const id = "CAT " + (op.shuttle.track+1);
    return op.bar < 1 ? id + "  LINK" : jet.controls.throttle < .8 ? id + "  THR 80%+" : id + "  READY";
  }
  if (jet.position.y > 220) return "";
  const track = shipTrack(op.time);
  if (Math.hypot(jet.position.x-track.x,jet.position.z-track.z) > 2800) return "";
  const deck = new CarrierDeck(op.time,track);
  if (op.onDeck && !op.hookDown) {
    const toe = launchToe(deck,jet.position,jet.orientation);
    const i = LAUNCH_TRACKS.findIndex(x=>Math.abs(x-toe.x)<2*PICKUP.across);
    const dz = SHUTTLE_START-toe.z;
    if (i >= 0 && dz > -PICKUP.along && op.reset?.track !== i) {
      const id = "CAT "+(i+1);
      if (op.track === i) return id;
      if (dz < 12 && jet.velocity.distanceTo(deck.velocityAt(jet.position)) >= PICKUP.speedMps) return id+"  SLOW";
      if (dz < PICKUP.along) return id+"  ALIGN";
      return id+"  "+Math.round(dz)+" M";
    }
  }
  if (s.phase === "flight" && jet.velocity.y < -.4) {
    const {remaining,right} = deckApproach(deck.local(jet.position));
    if (remaining > 30 && remaining < 2200 && Math.abs(right)<Math.max(24,.16*remaining) &&
        jet.velocity.clone().applyQuaternion(deck.inverse).z > 25) {
      if (!s.gearDown) return "CHECK GEAR";
      if (!op.hookDown) return "CHECK HOOK";
    }
  }
  return "";
}

export function fieldAlert(s: Sortie, jet: AircraftState) {
  const {x, y, z} = jet.position;
  const cx = x - WORLD.x, cz = z - WORLD.z;
  const margin = (s.freeFlight ? FLIGHT_RADIUS : MISSION_RADIUS) - Math.hypot(cx, cz);
  if (margin < 5000 && cx * jet.velocity.x + cz * jet.velocity.z > 0)
    return "LIMIT " + Math.max(0, margin / 1000).toFixed(1) + " KM";
  const deck = deckNotice(s,jet);
  if (deck) return deck;
  const base = nearestBase(x, z);
  const {u, v} = toLocal(base, x, z);
  const along = jet.velocity.x * base.sin + jet.velocity.z * base.cos;
  const across = jet.velocity.x * base.cos - jet.velocity.z * base.sin;
  if (s.phase === "flight" && !s.gearDown && jet.velocity.y < -.5 && y < base.height + 120 &&
      Math.abs(u) < 180 && Math.abs(v) < base.halfLength + 2200 &&
      Math.abs(along) > Math.abs(across) * 3 &&
      (v * along < 0 || Math.abs(v) < base.halfLength)) return "CHECK GEAR";
  return "";
}

export function navCaption(s: Sortie, jet: AircraftState) {
  const target = destination(s, jet.position);
  const distance = jet.position.distanceTo(target);
  const range = distance < 995 ? Math.round(distance / 10) * 10 + " M" : (distance / 1000).toFixed(1) + " KM";
  if (steeringToCarrier(s)) return CARRIER_NAME.toUpperCase() + "  " + range;
  const cue = s.scenario?.cue;
  if (cue && !cue.runway) return cue.label.toUpperCase() + "  " + range;
  const base = steeringBase(s, jet.position);
  const objective = s.vehicles[s.focus];
  if (base) {
    const end = designators(base)[toLocal(base, target.x, target.z).v < 0 ? 0 : 1];
    return (base.kind === "main" && !steeringToChoice(s) ? "RWY " : base.name.toUpperCase() + " ") + end + "  " + range;
  }
  if (!objective) return range;
  if (s.scenario) {
    const ring = s.vehicles.slice(0, s.focus).filter(v => v.kind === "Ring").length + 1;
    return (objective.kind === "Ring" ? "RING " + ring : "TGT") + "  " + range;
  }
  const label = objective.kind === "Ring" ? "RING" : "PT";
  return label + " " + (s.focus + 1) + "  " + range;
}

/** Fade the runway symbol as the actual markings fill the approach. Measure
 * from the entire strip so the symbol doesn't flip behind the pilot at the
 * threshold, or reappear as the nearest end changes during a low pass. */
export function runwayCueOpacity(jet: AircraftState, base = nearestBase(jet.position.x, jet.position.z)) {
  const {x,y,z} = jet.position;
  const {u, v} = toLocal(base, x, z);
  const along = Math.max(0,Math.abs(v) - base.halfLength);
  const range = Math.hypot(along, 3*u, 4*(y - base.height));
  return clamp((range - 320) / 650, 0, 1);
}

/** Mobile reserves the entire control footprint, including hidden actions.
 * The scales extend farther sideways than the 63px and 72px primary figures.
 * Hide the scales before reducing the figures on a very small phone.
 */
export function touchReadouts(width: number, offset: number, zones: ThumbZones) {
  const cx = width / 2;
  const room = zones.right - zones.left;
  const scale = clamp((room - 64) / 151, .72, 1);
  const speed = Math.max(cx - offset, zones.left + 8 + 63 * scale);
  const alt = Math.min(cx + offset, zones.right - 8 - 72 * scale);
  const scales = speed - zones.left >= 118 && zones.right - alt >= 132;
  return { speed, alt, scale, scales };
}
