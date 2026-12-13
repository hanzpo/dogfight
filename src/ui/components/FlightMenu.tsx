import { useState } from "react";
import type { FlightLog } from "../../sim/flight-log";
import type { StartPosition } from "../../sim/flight-start";
import type { ViewMode } from "../../viewer";
import type { LiveMatch } from "../hooks/useLiveMatch";
import { VIEWS } from "../hooks/useFlightView";
import { clockTime, progress, type Series } from "../flightSession";
import { keyLabel } from "../input/bindings";
import { MODES, startChoices, type Setup } from "../setup";
import { Volume } from "./Volume";
import { CARRIER_NAME, CARRIER_ID } from "../../sim/carrier-layout";
import { baseById } from "../../sim/world";

export function SeriesLine({score}: {score:Series}) {
  return <span className="series-line" aria-label={"You " + score.won + ", AI " + score.lost + ", draws " + score.drawn}>
    You <strong>{score.won}</strong><i/> <strong>{score.lost}</strong> AI
    {score.drawn > 0 && <small>{score.drawn} {score.drawn === 1 ? "draw" : "draws"}</small>}
  </span>;
}

export function LandingLog({log}:{log:FlightLog}) {
  const touchdown = log.last;
  if (!touchdown) return null;
  const offset = Math.round(touchdown.rightOfCentreM);
  const deck = touchdown.base === CARRIER_ID;
  const strip = deck ? (touchdown.wire ? "Wire " + touchdown.wire : "Deck") :
    touchdown.runway ? "RWY " + touchdown.runway : "Off strip";
  return <section className="landing-log" aria-label="Last touchdown">
    <div><span>Landing {log.landings}</span>
      <strong>{strip}</strong></div>
    {touchdown.base && <div><span>{log.recovered ? "Landed at" : "Base"}</span>
      <strong>{deck ? CARRIER_NAME : baseById(touchdown.base).name}</strong></div>}
    <div><span>Sink rate</span><strong>{touchdown.sinkMps.toFixed(1)} m/s</strong></div>
    {deck && <div><span>Deck-relative speed</span><strong>{Math.round(touchdown.speedMps * 3.6)} km/h</strong></div>}
    {touchdown.runway || deck ? <>
      <div><span>Centreline</span><strong>{Math.abs(offset)} m{offset === 0 ? "" : offset > 0 ? " R" : " L"}</strong></div>
      <div><span>{deck ? "Past stern" : "Past threshold"}</span><strong>{Math.round(touchdown.fromThresholdM)} m</strong></div>
    </> : <div><span>Ground speed</span><strong>{Math.round(touchdown.speedMps * 3.6)} km/h</strong></div>}
  </section>;
}

export interface DisplayOptions {
  view: ViewMode;
  setView: (next: ViewMode) => void;
  instruments: boolean;
  setInstruments: (on: boolean) => void;
}

export function DisplayControls({display,hudKey}: {display:DisplayOptions; hudKey?:string}) {
  return <div className="display-controls">
    <label>
      <select value={display.view} aria-label="Camera" onChange={e=>display.setView(e.target.value as ViewMode)}>
        {VIEWS.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}
      </select>
    </label>
    <label>
      <input type="checkbox" data-menu-key={hudKey} checked={display.instruments} onChange={e=>display.setInstruments(e.target.checked)}/>
      HUD {hudKey && <kbd>{keyLabel(hudKey)}</kbd>}
    </label>
  </div>;
}

export function FlightMenu({match, setup, display, audio, aircraft, series, resume, openMap, controls, loadout,
  replay, review, restart, save, restore, leave, scenarios, abandon, shared}: {
  match: LiveMatch;
  setup: Setup;
  display: DisplayOptions;
  audio: {volume:number; setVolume:(n:number)=>void};
  aircraft: string;
  series: Series;
  resume: ()=>void;
  openMap: ()=>void;
  controls: ()=>void;
  loadout: ()=>void;
  replay: ()=>void;
  review: ()=>void;
  restart: (start: StartPosition)=>void;
  save: ()=>void;
  restore: ()=>void;
  leave: ()=>void;
  scenarios?: ()=>void;
  abandon?: ()=>void;
  shared?: boolean;
}) {
  const [start, setStart] = useState(setup.start);
  const s = match.state?.sortie;
  const desktop = match.scheme === "desktop";
  const keys = match.inputSettings.bindings;
  const saved = match.checkpointTime;
  const active = s?.scenario?.def;
  const info = active ? active.name : s && progress(s);
  return <>
    <button className="primary menu-resume" onClick={resume} data-initial-focus>
      Resume {desktop && <kbd>Esc</kbd>}
    </button>
    <div className="menu-summary">
      <div className="menu-flight">
        <span>{MODES.find(m=>m.value === setup.mode)?.label}</span>
        <strong>{aircraft}</strong>
        {info && <span>{info}</span>}
        <time>{clockTime(match.state?.time ?? 0)}</time>
      </div>
      {setup.mode === "airquake" && <SeriesLine score={series}/>}
      {s && <LandingLog log={s.log}/>}
    </div>
    <div className="menu-commands">
      {s ? <>
        <button onClick={openMap}>Flight map
          {desktop && <kbd>{keyLabel(keys.map)}</kbd>}
        </button>
        {match.track && <button onClick={review}>Flight log</button>}
      </> : <button onClick={replay} disabled={(match.state?.time ?? 0) < 1}>Instant replay</button>}
      <button onClick={loadout}>Loadout</button>
      {scenarios && <button onClick={scenarios}>Scenarios</button>}
      {abandon && <button onClick={abandon}>Abandon scenario</button>}
      {s?.freeFlight && !shared && <>
        <button onClick={save} disabled={saved === match.state?.time}>
          {saved === undefined ? "Save checkpoint" : saved === match.state?.time ? "Saved" : "Replace save"}
        </button>
        <button onClick={restore} disabled={saved === undefined} aria-live="polite">
          {saved === undefined ? "Restore" : "Restore " + clockTime(saved)}
        </button>
      </>}
    </div>
    <div className="menu-utilities">
      <DisplayControls display={display} hudKey={desktop ? keys.hud : undefined}/>
      <button onClick={controls}>Controls</button>
      <Volume {...audio}/>
    </div>
    <div className="menu-exit">
      {s && <select aria-label="Restart from" value={start}
        onChange={e=>setStart(e.target.value as StartPosition)}>
        {startChoices(s.homeBase).map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
      </select>}
      <button onClick={()=>restart(start)}>Restart</button>
      <button onClick={leave}>{shared ? "Lobby" : "Hangar"}</button>
    </div>
  </>;
}
