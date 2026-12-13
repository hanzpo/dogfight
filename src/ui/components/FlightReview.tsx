import { useMemo, useState } from "react";
import { CarrierDeck, shipTrack } from "../../sim/carrier-motion";
import { BASE, groundAt } from "../../sim/airfield";
import { SORTIE_HZ } from "../../sim/runway";
import { inspectTrack, trackPoints, type FlightTrack, type TrackPoint } from "../../sim/flight-track";
import type { MatchState } from "../../sim/types";
import { totalFuelKg } from "../../sim/external-stores";
import { frameAll, frameChart } from "../flightChart";
import { clockTime } from "../flightSession";
import { FlightChart } from "./FlightChart";
import { LandingLog } from "./FlightMenu";

const empty = new Set<number>();

/** Use the actual sample times. The last step can be shorter than the others. */
export function altitudeProfile(points:readonly TrackPoint[], ship = false) {
  const duration = points.at(-1)!.time || 1;
  const terrain = points.map(({x,z,time}) => {
    if (ship) {
      const track = shipTrack(time);
      if (Math.hypot(x-track.x,z-track.z)<180) return new CarrierDeck(time,track).heightAt(x,z) ?? 0;
    }
    return groundAt(x,z);
  });
  const ceiling = Math.max(BASE.height+20, ...terrain, ...points.map(p=>p.altitude)) * 1.1;
  const x = (i:number)=>(1000*points[i]!.time/duration).toFixed(2);
  const y = (height:number)=>(100-100*height/ceiling).toFixed(2);
  const line = (heights:number[])=>heights.map((height,i)=>x(i)+","+y(height)).join(" ");
  return {
    ground:line(terrain)+" 1000,100 0,100",
    flight:line(points.map(p=>p.altitude)),
    y,
  };
}

export function FlightReview({state,track,back,returnToFlight}:{
  state:MatchState;
  track:FlightTrack;
  back:()=>void;
  returnToFlight?:()=>void;
}) {
  const flight = state.sortie!;
  const jet = state.aircraft[0]!;
  const points = useMemo(()=>trackPoints(track,state),[track,state]);
  const hasShip = !!flight.carrier;
  const profile = useMemo(()=>altitudeProfile(points,hasShip),[points,hasShip]);
  const [view,setView] = useState(()=>frameAll(points));
  const [time,setTime] = useState(state.time);
  const fraction = state.time ? time/state.time*1000 : 0;
  const cursor = inspectTrack(points,time);
  const selected = track.landings.find(l=>l.point.time===time);
  const selectLanding = (number:number) => {
    const landing = track.landings.find(l=>l.number===number);
    setTime(landing?.point.time ?? state.time);
    setView(landing ? frameChart(landing.point,850) : frameAll(points));
  };
  const scrub = (value:number) => {
    const point = inspectTrack(points,state.time*value/1000);
    setTime(point.time);
    if (Math.max(Math.abs(point.x-view.x), Math.abs(point.z-view.z)) > view.span*.44)
      setView(frameChart(point, view.span));
  };
  const at = clockTime(cursor.time);
  const height = Math.round(cursor.altitude);
  const summary = [
    ["Airborne", clockTime(track.airborneTicks/SORTIE_HZ)],
    ["Distance", (track.distance/1000).toFixed(1) + " km"],
    ["Max altitude", Math.round(track.maxAltitude)+" m"],
    ["Peak load", track.maxLoad.toFixed(1)+" G"],
    ["Fuel used", Math.round(track.initialFuel-totalFuelKg(state,jet))+" kg"],
    ["Landings", String(flight.log.landings)],
  ];
  return <div className="map-workspace review-workspace">
    <div className="map-sheet">
      <FlightChart view={view} changeView={setView} points={[]} track={points} cursor={cursor}
        carrierTime={flight.carrier && cursor.time}
        spent={empty} route={flight.freeFlight ? undefined : flight.vehicles}/>
      <div className="flight-profile">
        <div className="profile-label">
          <time>{at}</time><span>Altitude</span><strong>{height} m</strong><time>{clockTime(state.time)}</time>
        </div>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden>
          <polygon points={profile.ground} fill="#546b6c"/>
          <polyline points={profile.flight} fill="none" stroke="#97dff8" strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>
          {track.landings.map(({point,number})=>
            <path key={number} d={"M"+1000*point.time/(state.time || 1)+" 0v100"} stroke="#9df6d3" strokeDasharray="3 3"
              strokeWidth="1" vectorEffect="non-scaling-stroke"/>)}
          <path d={"M"+fraction+" 0v100"} stroke="#ff9054" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
        </svg>
        <span aria-hidden style={{left:"clamp(5px, "+(fraction/10)+"%, 100% - 5px)", top:profile.y(cursor.altitude)+"%"}}/>
        <input type="range" autoFocus data-initial-focus aria-label="Inspect flight" aria-valuetext={at+" · "+height+" m"}
          min="0" max="1000" value={Math.round(fraction)} onChange={event=>scrub(event.currentTarget.valueAsNumber)}/>
      </div>
    </div>
    <div className="map-sidebar">
      <dl className="flight-totals">
        {summary.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {track.landings.length > 0 && <select className="landing-picker" aria-label="Jump to landing"
        value={selected?.number ?? 0} onChange={e=>selectLanding(Number(e.target.value))}>
        <option value={0}>{selected ? "Full flight" : "Jump to landing"}</option>
        {track.landings.map(({number,contact})=><option key={number} value={number}>
          Landing {number} · {clockTime(contact.time)}
        </option>)}
      </select>}
      <LandingLog log={selected ? {last:selected.contact,landings:selected.number,airborne:false} : flight.log}/>
    </div>
    <div className="map-actions">
      {returnToFlight && <button type="button" className="quiet" onClick={back}>Back</button>}
      <button type="button" className="primary" onClick={returnToFlight ?? back}>
        {returnToFlight ? "Resume flight" : "Debrief"}
      </button>
    </div>
  </div>;
}
