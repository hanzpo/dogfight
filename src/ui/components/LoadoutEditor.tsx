import { ArrowsLeftRight, Check } from "@phosphor-icons/react";
import { useState } from "react";
import { airframe } from "../../sim/airframes";
import { DEFAULT_MISSION, PAYLOADS, type MissionLoadout, type Payload } from "../../sim/loadout";
import { LOADOUTS, MODES, runwayMode, type Setup } from "../setup";
import { fuelPercent } from "../loadoutSummary";

const PAYLOAD_CHOICES: Payload[] = ["rockets", "bomb", "beacon", "empty"];
const sides = ["left", "right"] as const;

export function LoadoutEditor({initial, apply, cancel, actionText = "Apply loadout"}: {
  initial: Setup;
  apply: (next: Setup) => void;
  cancel: () => void;
  actionText?: string;
}) {
  const [setup, setSetup] = useState(initial);
  const {mode, aircraft, mission} = setup;
  const frame = airframe(aircraft);
  const solo = runwayMode(mode);
  const fuel = fuelPercent(setup);
  const update = (patch: Partial<MissionLoadout>) => setSetup({ ...setup, mission: {...mission, ...patch} });
  return <>
    <div className="loadout-heading">
      <b>{frame.name}</b>
      <span>Gun · {frame.gun.ammunition}</span>
    </div>
    {solo ? <>
      <div className="station-editor">
        <div className="station-pair">
          {sides.map(side => <label key={side}>
            <span>{side === "left" ? "Left" : "Right"} station</span>
            <select value={mission[side]} onChange={event => update({[side]:event.target.value})}>
              {PAYLOAD_CHOICES.map(value => {
                const {name, quantity} = PAYLOADS[value];
                return <option value={value} key={value}>{name}{quantity ? " ×" + quantity : ""}</option>;
              })}
            </select>
          </label>)}
          <button type="button" className="swap" aria-label="Swap stations" disabled={mission.left === mission.right}
            onClick={() => update({left:mission.right, right:mission.left})}><ArrowsLeftRight size={18} /></button>
        </div>
        <label className="flight-setting fuel-setting">
          Fuel
          <input type="range" aria-label="Starting fuel" min={20} max={100} step={1} value={fuel}
            onChange={event => update({ fuel: event.currentTarget.valueAsNumber })} />
          <output>{fuel}% · {Math.round(frame.mass.internalFuelKg * fuel / 100)} kg</output>
        </label>
      </div>
      <button className="quiet reset-stores" type="button" onClick={() => setSetup({...setup, mission: DEFAULT_MISSION})}>
        Reset to standard
      </button>
    </> : mode === "quick" ? <div className="fixed-rules">
      <p>Quick match is guns only. Choose another mode to edit.</p>
      <button type="button" onClick={() => setSetup({...setup, mode:"airquake"})}>Air Quake</button>
      <button type="button" onClick={() => setSetup({...setup, mode:"sortie"})}>Mission</button>
      <button type="button" onClick={() => setSetup({...setup, mode:"free"})}>Free flight</button>
    </div> : <>
      <fieldset className="duel-load">
        <legend className="visually-hidden">Air loadout</legend>
        {LOADOUTS.map(choice => <label key={choice.value}>
          <input type="radio" name="weapons" value={choice.value} checked={setup.weapons === choice.value}
            onChange={() => setSetup({...setup, weapons:choice.value})}/>
          <span>{choice.label}<Check size={15} weight="bold" /></span>
        </label>)}
      </fieldset>
      <p>{mode === "friend" ? "Both pilots use this loadout. You can change it in the lobby." :
        mode === "airquake" ? "Quick rounds are unranked. Both aircraft use this loadout." :
        "Guns-only training counts toward the leaderboard when signed in. Missile flights are unranked."}</p>
    </>}
    <div className="dialog-actions">
      <button type="button" className="primary large" onClick={() => apply(setup)}>
        {mode !== initial.mode ? "Switch to " + MODES.find(m => m.value === mode)?.label : mode === "quick" ? "Done" : actionText}
      </button>
      {mode !== "quick" && <button type="button" className="quiet" onClick={cancel}>Cancel</button>}
    </div>
  </>;
}
