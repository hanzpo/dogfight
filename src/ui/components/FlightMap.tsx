import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { AirplaneTilt, ArrowUUpLeft, Balloon, Check, CircleDashed, Flag, Target, Trash, X } from "@phosphor-icons/react";
import { bodyAxes } from "../../sim/flight-model";
import { CARRIER_ID, CARRIER_NAME } from "../../sim/carrier-layout";
import { shipTrack } from "../../sim/carrier-motion";
import { coastalBriefing, type Setup } from "../setup";
import { progress } from "../flightSession";
import type { TrackPoint } from "../../sim/flight-track";
import { chooseDestination, createFreeFlight, createSortie, mapChanged, placedObjects, type Sortie } from "../../sim/sortie";
import { COMBAT_AIRFRAME_IDS, airframe, type AirframeId } from "../../sim/airframes";
import { DEFAULT_OPPONENT } from "../../sim/opponents";
import type { AircraftState } from "../../sim/types";
import {
  MAX_HEIGHT, MAX_MARKERS, MIN_HEIGHT, PRACTICE_KINDS, samePlacement, type Placement, type PracticeKind,
} from "../../sim/practice";
import { apronAt, BASE, runwayAt } from "../../sim/airfield";
import { baseById, MAIN_BASE, ownSides } from "../../sim/world";
import { SCENARIOS } from "../../sim/scenarios";
import { objectiveProgress, offerPoint, type ActiveScenario } from "../../sim/scenarios/runner";
import { opponentAircraft } from "../../sim/opponents";
import type { SortieState } from "../../sim/sortie";
import { AIRPORT_VIEW, frameAll, frameChart } from "../flightChart";
import { mapEdit, startDraft } from "../mapDraft";
import { loadPracticeLayout } from "../practiceLayout";
import { FlightChart, type OtherMark, type RoutePoint } from "./FlightChart";
import { loadRecords } from "../scenarioRecords";
import type { PilotInput } from "../input/pilot-input";

const ICONS = {Bullseye:Target, Balloon, Ring:CircleDashed, Opponent:AirplaneTilt};

interface Props {
  brief?: Setup;
  track?: readonly TrackPoint[];
  flight?: Sortie;
  /** Every marker of the live flight, opponents included; a shot-down opponent counts as cleared. */
  placed?: ReadonlyArray<Placement & {cleared?: number}>;
  jet?: AircraftState;
  input?: PilotInput;
  save: (layout:Placement[],reset:boolean,home:boolean)=>void;
  cancel: ()=>void;
  /** The live flight, for a running scenario's units. */
  state?: SortieState;
  scenarios?: ()=>void;
  abandon?: ()=>void;
  /** Other pilots in a shared flight. */
  others?: readonly OtherMark[];
}

/** What is left to do in a scenario, as points on the chart. */
function scenarioRoute(state: SortieState, active: ActiveScenario): RoutePoint[] {
  const s = state.sortie;
  return active.def.objectives.slice(active.stage).flatMap((objective, i): RoutePoint[] => {
    const stage = active.stage + i;
    switch (objective.kind) {
      case "destroy": return [
        ...s.vehicles.filter(v => !("id" in v) && v.unit && objective.units.includes(v.unit)),
        ...s.opponents.filter(o => objective.units.includes(o.id)).flatMap(o => {
          const jet = opponentAircraft(state, o);
          return jet ? [{x:jet.position.x, z:jet.position.z, ...(jet.alive ? {} : {cleared:0})}] : [];
        }),
      ];
      case "gates": return s.vehicles.filter(v => "id" in v && (active.gates[stage] ?? []).includes(v.id));
      case "reach": return [{x:objective.x, z:objective.z}];
      case "land": return [baseById(objective.base)];
      default: return [];
    }
  });
}

export function FlightMap({flight,placed,jet,save,cancel,input,brief,track,state,scenarios,abandon,others}:Props) {
  // Use the launch state itself so the aircraft marker and its heading match
  // the selected start. A planning map never writes to the active simulation.
  const [planned] = useState(()=>brief && (brief.mode === "free" || brief.mode === "together" ?
    createFreeFlight(brief.aircraft,[],brief.mission,brief.start,brief.base) :
    createSortie(brief.aircraft,brief.mission,brief.start,brief.base)));
  const mission = flight ?? planned?.sortie;
  const carrierTime = mission?.carrier?.time;
  const active = mission?.scenario;
  const route = state && active ? scenarioRoute(state, active) : mission && !mission.freeFlight ? mission.vehicles : undefined;
  const [offers] = useState(()=>{
    const records = loadRecords();
    return SCENARIOS.map(scenario => ({...offerPoint(scenario), done:!!records[scenario.id]}));
  });
  const sides = ownSides(mission?.sides, mission?.side);
  const [original] = useState(()=>placed ?? (flight ? placedObjects(flight) : []));
  const [draft,dispatch] = useReducer(mapEdit,undefined,()=>startDraft(flight || route ? original : loadPracticeLayout()));
  const [brush,setTool] = useState<PracticeKind>("Bullseye");
  const [height,setHeight] = useState(500);
  const [flown,setFlown] = useState<AirframeId>(DEFAULT_OPPONENT);
  const heightDrag = useRef<symbol>(undefined);
  const endHeight = () => { heightDrag.current = undefined; };
  const [reset,setReset] = useState(false);
  const [home,setHome] = useState(!!flight?.freeFlight?.home);
  const [plane] = useState(()=>{
    const aircraft = jet ?? planned?.aircraft[0];
    if (!aircraft) return;
    const {x,z}=aircraft.position;
    const nose=bodyAxes(aircraft.orientation).nose;
    return {x,z,onGround:!!mission?.weightOnWheels,heading:Math.atan2(nose.x,-nose.z)*180/Math.PI};
  });
  const parked = plane?.onGround && !draft.points.length ? apronAt(plane.x,plane.z) ?? runwayAt(plane.x,plane.z) : undefined;
  const [view,setView] = useState(()=>route ? frameAll([
      ...route, ...(plane ? [plane] : []),
      ...(mission?.homeBase === CARRIER_ID && carrierTime !== undefined ? [shipTrack(carrierTime)] : []),
    ]) :
    mission?.carrier?.onDeck && !draft.points.length ? frameChart(shipTrack(mission.carrier.time),480) :
    plane?.onGround && !draft.points.length && plane.x>BASE.x+65 && plane.x<BASE.x+265 &&
      Math.abs(plane.z-BASE.z)<1500 ? AIRPORT_VIEW :
    parked && parked !== MAIN_BASE ? frameChart(parked,2*parked.halfLength+900) :
    plane && flight?.phase === "flight" ? frameChart(plane,12000) :
      frameAll(plane ? [...draft.points,plane] : draft.points));
  const [openBase,setOpenBase] = useState<string>();
  const [chosen,setChosen] = useState(flight?.destination);
  const bases = flight && jet ? {
    open:openBase, chosen, pick:setOpenBase,
    choose:(id:string|undefined)=>{ chooseDestination(flight,id); setChosen(flight.destination); },
  } : undefined;
  const steering = bases?.chosen && <div className="map-destination">
    <span>Destination</span><strong>{bases.chosen === CARRIER_ID ? CARRIER_NAME : baseById(bases.chosen).name}</strong>
    <button type="button" className="quiet" aria-label="Clear destination" title="Clear destination"
      onClick={()=>bases.choose(undefined)}><X/></button>
  </div>;
  const selected = draft.points.find(p=>p.id===draft.selected);
  const tool = selected?.kind ?? brush;
  const spent = new Set<number>();
  if (!reset) for (const v of original) {
    if (v.cleared !== undefined && draft.points.some(p=>samePlacement(p,v))) spent.add(v.id);
  }

  const chart = {view,changeView:setView,plane,carrierTime,spent,track,sides,bases,others};
  const select = (id?:number, locate=false) => {
    dispatch({type:"select",id});
    const point=draft.points.find(p=>p.id===id);
    if (!point) return;
    setTool(point.kind);
    if (point.height) setHeight(point.height);
    if (point.airframe) setFlown(point.airframe);
    if (locate) setView(frameChart(point,Math.min(view.span,10000)));
  };
  const count=draft.points.length;
  const add = (point:{x:number;z:number}) => dispatch({
    type:"add",kind:tool,height:selected?.height ?? height,point:{x:Math.round(point.x),z:Math.round(point.z)},
    ...(tool === "Opponent" ? {airframe:selected?.airframe ?? flown} : {}),
  });
  const pad = input?.scheme === "gamepad" ? input : undefined;
  const changed = flight && mapChanged(flight,draft.points,reset,home);
  const accept = () => save(draft.points,reset,home);
  const shortcut = useEffectEvent((event:KeyboardEvent) => {
    if (!input || event.code !== input.settings.bindings.map || event.repeat ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    // Arrow keys, Space and numbers can be rebound. Leave text, range,
    // chart and button interactions alone when those keys already have a job.
    if (event.defaultPrevented || !event.code.startsWith("Key") ||
        event.target instanceof HTMLElement && event.target.closest("select, textarea, [contenteditable=true]")) return;
    event.preventDefault();
    accept();
  });
  useEffect(()=>{
    if (!input) return;
    const key = (event:KeyboardEvent) => shortcut(event);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  },[input]);
  type Pad = ReturnType<PilotInput["mapControls"]>;
  const handlePad = useEffectEvent((now:Pad, last:Pad, dt:number) => {
    if (now.cancel && !last.cancel) return cancel();
    if (now.apply && !last.apply) return accept();
    if (!route && now.cycle && !last.cycle) {
      select();
      setTool(PRACTICE_KINDS[(PRACTICE_KINDS.indexOf(tool)+1)%PRACTICE_KINDS.length]!);
    }
    if (!route && now.place && !last.place) add(view);
    if (!route && now.undo && !last.undo) dispatch({type:"undo"});
    if (now.x || now.z || now.zoom) {
      const metres = .65*view.span*dt;
      setView(frameChart({x:view.x+now.x*metres,z:view.z+now.z*metres},view.span*Math.exp(now.zoom*dt*1.5)));
    }
  });
  useEffect(()=>{
    if (!pad) return;
    let previous=pad.mapControls(), stamp=performance.now(), frame=0;
    const read=(now:number)=>{
      frame=requestAnimationFrame(read);
      const current=pad.mapControls();
      handlePad(current,previous,Math.max(0,Math.min(.05,(now-stamp)/1000)));
      stamp=now;
      previous=current;
    };
    frame=requestAnimationFrame(read);
    return ()=>cancelAnimationFrame(frame);
  },[pad]);
  if (route && active && state) {
    const scenario = active.def;
    const objective = scenario.objectives[active.stage];
    const {done,total} = objectiveProgress(state,scenario,active);
    return <div className="map-workspace mission-chart">
      <div className="map-sheet">
        <FlightChart {...chart} points={[]} route={route}/>
      </div>
      <div className="map-sidebar">
        <h3>{scenario.name}</h3>
        <p className="map-instruction">{objective?.label ?? scenario.end}</p>
        {total > 1 && <div className="mission-count">{done} / {total}</div>}
        {scenario.objectives.length > 1 && <div className="mission-legs" aria-hidden
          style={{gridTemplateColumns:`repeat(${scenario.objectives.length},1fr)`}}>
          {scenario.objectives.map((_,i)=><i data-done={i < active.stage} key={i} />)}
        </div>}
        {steering}
      </div>
      <div className="map-actions">
        {abandon && <button type="button" className="quiet" onClick={abandon}><X/>Abandon</button>}
        <button type="button" className="primary" onClick={accept}>Resume flight</button>
      </div>
    </div>;
  }
  if (route) {
    const complete = route.filter(v => v.cleared !== undefined).length;
    return <div className="map-workspace mission-chart">
      <div className="map-sheet">
        <FlightChart {...chart} points={[]} route={route}/>
      </div>
      <div className="map-sidebar">
        <h3>Coastal run</h3>
        <p className="map-instruction">{mission && complete === route.length
          ? progress(mission) + "."
          : coastalBriefing(jet?.airframe ?? brief?.aircraft)}</p>
        <div className="mission-count">{complete} / {route.length} cleared</div>
        <div className="mission-legs" aria-hidden>{route.map((v,i)=>
          <i data-done={v.cleared !== undefined} key={i} />)}</div>
        {steering}
      </div>
      <div className="map-actions">
        <button type="button" className="primary" onClick={accept}>{jet ? "Resume flight" : "Back to hangar"}</button>
      </div>
    </div>;
  }
  return <div className="map-workspace map-editor" onKeyDown={event=>{
    if ((event.ctrlKey || event.metaKey) && event.code==="KeyZ") {
      event.preventDefault();
      dispatch({type:"undo"});
    }
  }}>
    <div className="map-sheet">
      <FlightChart {...chart} points={draft.points} offers={mission?.freeFlight && !others ? offers : undefined}
        gamepad={!!pad} selected={draft.selected} select={select}
        add={add}
        move={(id,point)=>{ select(id); dispatch({type:"move",id,point}); }}
        remove={()=>dispatch({type:"remove"})} />
      <div className="map-edit-bar">
        <span aria-live="polite" aria-label="Markers">{count} / {MAX_MARKERS}</span>
        <button type="button" aria-label="Undo" title="Undo" onClick={()=>dispatch({type:"undo"})} disabled={!draft.history.length}>
          <ArrowUUpLeft aria-hidden/><span>Undo</span>
        </button>
        <button type="button" aria-label="Clear all" title="Clear all" onClick={()=>dispatch({type:"clear"})} disabled={!count}>
          <Trash aria-hidden/><span>Clear all</span>
        </button>
      </div>
    </div>
    <div className="map-sidebar">
      <div className="map-tools" role="group" aria-label="Place on map">
        {PRACTICE_KINDS.map(kind=>{
          const Icon=ICONS[kind];
          return <button type="button" key={kind} aria-pressed={tool===kind} data-tool={kind}
            onClick={()=>{ select(); setTool(kind); }}>
            <Icon weight="bold" />{kind}
          </button>;
        })}
      </div>
      <p className="map-instruction" role="status" data-error={!!draft.message}>
        {draft.message ?? (pad ? "Left stick pans · Triggers zoom · A places · Y switches · X undoes · B cancels · Start saves" :
          input?.scheme==="desktop" ? "Click to place · Drag to move" : "Tap to place · Drag to move")}
      </p>
      <div className="map-selection">
        <select aria-label="Selected marker" value={selected?.id ?? ""} onChange={event=>select(Number(event.target.value)||undefined,true)}>
          <option value="">New marker</option>
          {draft.points.map((p,i)=><option key={p.id} value={p.id}>
            {String(i+1).padStart(2,"0")} · {p.kind === "Opponent" ? airframe(p.airframe ?? DEFAULT_OPPONENT).name : p.kind}{spent.has(p.id) ? " ✓":""}
          </option>)}
        </select>
        <button type="button" title="Remove selected marker" aria-label="Remove selected marker" disabled={!selected}
          onClick={()=>dispatch({type:"remove"})}><Trash/></button>
      </div>
      {tool==="Opponent" && <label className="map-aircraft">
        <span>Aircraft</span>
        <select value={selected?.airframe ?? flown} onChange={event=>{
          const id=event.currentTarget.value as AirframeId;
          setFlown(id);
          if (selected) dispatch({type:"airframe",airframe:id});
        }}>
          {COMBAT_AIRFRAME_IDS.map(id=><option key={id} value={id}>{airframe(id).name}</option>)}
        </select>
      </label>}
      {tool!=="Bullseye" && <label className="map-height">
        <span>Above ground</span><output>{selected?.height ?? height} m</output>
        <input type="range" min={MIN_HEIGHT} max={MAX_HEIGHT} step={50} aria-label="Height above ground"
          onPointerDown={()=>{ heightDrag.current = Symbol(); }}
          onPointerUp={endHeight} onPointerCancel={endHeight} onBlur={endHeight} onKeyDown={endHeight}
          value={selected?.height ?? height} onChange={event=>{
            const value=event.currentTarget.valueAsNumber;
            setHeight(value);
            if (selected) dispatch({type:"height",height:value,drag:heightDrag.current});
          }} />
      </label>}
      {flight && <div className="map-switches">
        <label><input type="checkbox" checked={home} onChange={e=>setHome(e.target.checked)}/>{flight?.homeBase===CARRIER_ID ? "Guide to "+CARRIER_NAME : "Guide to runway"}</label>
        <label><input type="checkbox" checked={reset} onChange={e=>setReset(e.target.checked)}/>Reset targets &amp; refill</label>
      </div>}
      {steering}
      {scenarios && <button type="button" className="map-scenarios" onClick={scenarios}><Flag aria-hidden/>Scenarios</button>}
    </div>
    <div className="map-actions">
      <button className="quiet" type="button" onClick={cancel}><X/>Cancel</button>
      <button type="button" className="primary" onClick={accept}>
        <Check weight="bold"/>{flight ? changed ? "Apply & resume" : "Resume flight" : "Save layout"}
      </button>
    </div>
  </div>;
}
