import { SORTIE_HZ } from "./runway";
import type { Touchdown } from "./flight-log";
import { totalFuelKg } from "./external-stores";
import type { SortieState } from "./sortie";
import type { MatchState } from "./types";

export interface TrackPoint {
  time: number;
  x: number;
  z: number;
  altitude: number;
}

export interface FlightTrack {
  samples: TrackPoint[];
  landings: {number:number; contact:Touchdown; point:TrackPoint}[];
  interval: number;
  airborneTicks: number;
  distance: number;
  maxAltitude: number;
  maxLoad: number;
  initialFuel: number;
  x: number;
  z: number;
}

export const MAX_SAMPLES = 1200;
export const MAX_LANDINGS = 12;

function sample(state: MatchState): TrackPoint {
  const {x,y,z} = state.aircraft[0]!.position;
  return {time:state.time,x,z,altitude:y};
}

export function startTrack(state: SortieState): FlightTrack {
  const first = sample(state);
  const jet = state.aircraft[0]!;
  return {
    samples:[first], landings:[], interval:SORTIE_HZ, distance:0, airborneTicks:0,
    maxAltitude:first.altitude, maxLoad:jet.loadFactor, initialFuel:totalFuelKg(state,jet),
    x:first.x, z:first.z,
  };
}

// Observe every completed step. Retain a bounded trace, independent of the
// instrument refresh rate. Thinning affects only the line drawn on the chart.
export function recordStep(track: FlightTrack, state: SortieState) {
  const jet = state.aircraft[0]!;
  const {x,y,z} = jet.position;
  const dx = x-track.x, dz = z-track.z;
  track.x = x;
  track.z = z;
  track.distance += Math.sqrt(dx*dx + dz*dz);
  track.maxAltitude = Math.max(track.maxAltitude,y);
  track.maxLoad = Math.max(track.maxLoad,jet.loadFactor);
  if (!state.sortie.weightOnWheels) track.airborneTicks++;
  // Preserve the exact wheel-contact tick, even after the route is thinned.
  const {last,landings} = state.sortie.log;
  const logged = track.landings.at(-1);
  if (last?.wire && logged?.number === landings && !logged.contact.wire) logged.contact.wire = last.wire;
  if (last?.time === state.time && logged?.number !== landings) {
    track.landings.push({number:landings,contact:{...last},point:sample(state)});
    if (track.landings.length > MAX_LANDINGS) track.landings.shift();
  }
  if (state.tick % track.interval !== 0) return;
  if (track.samples.length === MAX_SAMPLES) {
    track.interval *= 2;
    track.samples = track.samples.filter((_,i)=>i%2===0);
  }
  track.samples.push(sample(state));
}

export function trackPoints(track: FlightTrack, state: MatchState) {
  // Include the actual pause or loss even if it fell between samples.
  const points = track.samples.slice();
  if (points.at(-1)!.time !== state.time) points.push(sample(state));
  for (const {point} of track.landings) {
    const i = points.findIndex(p=>p.time >= point.time);
    if (i >= 0 && points[i]!.time !== point.time) points.splice(i,0,point);
  }
  return points;
}

export function inspectTrack(points:readonly TrackPoint[], time:number):TrackPoint {
  if (time <= points[0]!.time) return points[0]!;
  if (time >= points.at(-1)!.time) return points.at(-1)!;
  let lo=0, hi=points.length-1;
  while (lo+1 < hi) {
    const mid=(lo+hi)>>>1;
    if (points[mid]!.time < time) lo=mid;
    else hi=mid;
  }
  const a=points[lo]!, b=points[hi]!;
  if (b.time === time) return b;
  const t=(time-a.time)/(b.time-a.time);
  return {
    x:a.x + (b.x-a.x)*t, z:a.z + (b.z-a.z)*t,
    altitude:a.altitude + (b.altitude-a.altitude)*t, time,
  };
}
