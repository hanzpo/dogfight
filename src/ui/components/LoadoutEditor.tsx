import { Check } from "@phosphor-icons/react";
import { useState } from "react";
import { airframe } from "../../sim/airframes";
import { DEFAULT_MISSION, type MissionLoadout } from "../../sim/loadout";
import { describeLoad, preset, presets } from "../../sim/weapons/loadouts";
import { LOADOUTS, MODES, runwayMode, type Setup } from "../setup";
import { fuelPercent } from "../loadoutSummary";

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
  const groundPresets = presets(aircraft, "ground");
  const chosen = preset(aircraft, mission.preset, "ground");
  return <>
    <div className="loadout-heading">
      <b>{frame.name}</b>
      <span>Gun · {frame.gun.ammunition}</span>
    </div>
    {solo ? <>
      <fieldset className="duel-load">
        <legend className="visually-hidden">Ground loadout</legend>
        {groundPresets.map(choice => <label key={choice.id}>
          <input type="radio" name="preset" value={choice.id} checked={chosen.id === choice.id}
            onChange={() => update({preset:choice.id})}/>
          <span>{choice.name}<small>{describeLoad(choice.load)}</small><Check size={15} weight="bold" /></span>
        </label>)}
      </fieldset>
      <div className="station-editor">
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
