import { GearSix } from "@phosphor-icons/react";
import { loadoutSummary } from "../loadoutSummary";
import { SCENARIOS, scenarioById } from "../../sim/scenarios";
import { AIRFRAMES } from "../../sim/airframes";
import { preset } from "../../sim/weapons/loadouts";
import { CARRIER_ID } from "../../sim/carrier-layout";
import { BASES, ENEMY_AIRCRAFT, OPPONENTS, startChoices, withBase, type Choice, type EnemyAircraft, type Mode, type Setup } from "../setup";

const ACTIVITIES = [
  {value:"free", label:"Free flight"},
  {value:"sortie", label:"Coastal run"},
  {value:"airquake", label:"Air Quake"},
  {value:"quick", label:"Online"},
] as const;

export function activity(mode:Mode) {
  return mode === "friend" || mode === "together" ? "quick" : mode === "training" ? "airquake" : mode;
}

export function launchLabel({mode,start,scenario,base,room}: Pick<Setup,"mode"|"start"|"scenario"|"base"> & {room?: Setup["room"]}) {
  if (mode === "together") return room === "new" ? "Create room" : "Join public room";
  switch (mode) {
    case "free":
      if (!scenario && base === CARRIER_ID && start === "runway") return "Start on catapult";
      return scenario ? "Fly scenario" : {ramp:"Taxi out", runway:"Take off", airborne:"Fly now", final:"Fly approach"}[start];
    case "sortie": return "Fly mission";
    case "training": return "Train";
    case "airquake": return "Fight AI";
    case "quick": return "Find match";
    case "friend": return "Create room";
  }
}

export function FlightSelector<T extends string>({name, legend, choices, value, change}: {
  name:string;
  legend:string;
  choices:readonly Choice<T>[];
  value:T;
  change:(next:T) => void;
}) {
  return <fieldset className="flight-selector">
    <legend className="visually-hidden">{legend}</legend>
    {choices.map(choice => <label key={choice.value}>
      <input type="radio" name={name} value={choice.value} checked={choice.value === value}
        onChange={() => change(choice.value)} />
      <span>{choice.label}</span>
    </label>)}
  </fieldset>;
}

interface Props {
  setup: Setup;
  update: (setup:Setup)=>void;
  waiting?: boolean;
  open: (dialog:"settings" | "join" | "map" | "loadout")=>void;
  go: ()=>void;
}

export function FlightPlan({setup, update, waiting, open, go}:Props) {
  const current = activity(setup.mode);
  const select = (mode:Mode) => update({...setup,mode});
  const quick = setup.mode === "quick";
  const scenario = current === "free" ? scenarioById(setup.scenario) : undefined;
  const suggested = scenario?.suggested;
  const asSuggested = !suggested || (setup.aircraft === suggested.aircraft &&
    setup.mission.preset === suggested.preset && !setup.mission.loads?.[suggested.aircraft]);
  return <section className="flight-plan" data-activity={current} aria-label="Flight setup">
    <div className="plan-head">
      <fieldset className="plan-modes">
        <legend className="visually-hidden">Flight mode</legend>
        {ACTIVITIES.map(({value,label}) => <label key={value}>
          <input type="radio" name="mode" value={value} aria-label={label} checked={current === value}
            onChange={() => select(value)} />
          <span>{label}</span>
        </label>)}
      </fieldset>
      <select className="plan-compact-mode" aria-label="Flight mode" value={current}
        onChange={event=>select(event.target.value as Mode)}>
        {ACTIVITIES.map(({value,label})=><option value={value} key={value}>{label}</option>)}
      </select>
      <button type="button" className="plan-controls" aria-label="Controls and settings"
        title="Controls and settings" onClick={() => open("settings")}>
        <GearSix size={20} aria-hidden/><span>Controls</span>
      </button>
    </div>
    <div className="plan-row">
      <div className="plan-options">
        {current === "free" && <select aria-label="Scenario" value={setup.scenario ?? ""}
          onChange={e => update({...setup, scenario:e.target.value || undefined})}>
          <option value="">Free roam</option>
          {SCENARIOS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
        {(current === "free" && !scenario || current === "sortie") && <>
          <FlightSelector name="start" legend="Starting position" choices={startChoices(setup.base)}
            value={setup.start} change={start => update({...setup,start})}/>
          <select aria-label="Home base" value={setup.base} onChange={e => update(withBase(setup,e.target.value))}>
            {BASES.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
          </select>
        </>}
        {scenario && suggested && <p className="plan-task">{scenario.summary}
          {!asSuggested && <> <button type="button" className="plan-link plan-suggest" onClick={() => update({
            ...setup, aircraft:suggested.aircraft,
            mission:{...setup.mission, preset:suggested.preset, loads:{...setup.mission.loads, [suggested.aircraft]:undefined}},
          })}>Use {AIRFRAMES[suggested.aircraft].name}, {preset(suggested.aircraft, suggested.preset, "ground").name}</button></>}
        </p>}
        {current === "sortie" && <p className="plan-task">Clear five objectives along the coast road and land at any base.</p>}
        {current === "airquake" && <>
          <FlightSelector name="format" legend="AI duel format"
            choices={[{value:"airquake",label:"Rounds"},{value:"training",label:"Training"}]}
            value={setup.mode} change={select}/>
          <select aria-label="AI difficulty" value={setup.opponent}
            onChange={e => update({...setup, opponent:e.target.value as Setup["opponent"]})}>
            {OPPONENTS.map(choice => <option key={choice.value} value={choice.value}>{choice.label} AI</option>)}
          </select>
          <select aria-label="Opponent aircraft" value={setup.enemyAircraft}
            onChange={e => update({...setup, enemyAircraft:e.target.value as EnemyAircraft})}>
            {ENEMY_AIRCRAFT.map(choice => <option key={choice.value} value={choice.value}>
              {choice.value === "same" ? "Same jet" : choice.label}
            </option>)}
          </select>
        </>}
        {current === "quick" && <>
          <FlightSelector name="online" legend="Multiplayer"
            choices={[{value:"quick",label:"Quick match"}, {value:"friend",label:"Private room"}, {value:"together",label:"Free flight"}]}
            value={setup.mode} change={select}/>
          {setup.mode === "together" && <>
            <FlightSelector name="room" legend="Room"
              choices={[{value:"public",label:"Public room"}, {value:"new",label:"New room"}]}
              value={setup.room ?? "public"} change={room => update({...setup, room})}/>
            <FlightSelector name="start" legend="Starting position" choices={startChoices(setup.base)}
              value={setup.start} change={start => update({...setup,start})}/>
            <select aria-label="Home base" value={setup.base} onChange={e => update(withBase(setup,e.target.value))}>
              {BASES.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
            </select>
          </>}
          {quick && waiting && <span className="plan-live" role="status"><i className="live-dot"/> Pilot waiting</span>}
        </>}
      </div>
      <div className="plan-actions">
        {current === "quick" && <button type="button" className="plan-link" onClick={()=>open("join")}>
          Join room
        </button>}
        {(current === "free" || current === "sortie" || setup.mode === "together") && <button type="button" className="plan-link" onClick={()=>open("map")}>
          {current === "sortie" ? "Briefing" : "Flight map"}
        </button>}
        <button type="button" className="plan-link plan-loadout" aria-haspopup="dialog"
          onClick={()=>open("loadout")}>
          Loadout
          <span>{loadoutSummary(setup)}</span>
        </button>
        <button className="primary home-fly" id="fly" aria-keyshortcuts="Enter"
          title={setup.scheme === "gamepad" ? "Press Start to fly" : "Press Enter to fly"} onClick={go}>
          {launchLabel(setup)}
        </button>
      </div>
    </div>
  </section>;
}
