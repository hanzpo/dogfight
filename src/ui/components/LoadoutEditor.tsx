import { Check } from "@phosphor-icons/react";
import { useState } from "react";
import { airframe, isCombatAirframeId, type AirframeId } from "../../sim/airframes";
import { DEFAULT_MISSION, missionLoad, type MissionLoadout } from "../../sim/loadout";
import { STORES, type StoreId } from "../../sim/weapons/catalog";
import { hardpoint, hardpointPosition, hardpoints } from "../../sim/weapons/hardpoints";
import { preset, presets, type StationLoad, type StationLoads } from "../../sim/weapons/loadouts";
import { LOADOUTS, MODES, runwayMode, type Setup } from "../setup";
import { fuelPercent } from "../loadoutSummary";

export function LoadoutEditor({initial, apply, cancel, actionText}: {
  initial: Setup;
  apply: (next: Setup) => void;
  cancel: () => void;
  actionText?: string;
}) {
  const [setup, setSetup] = useState(initial);
  const {mode, aircraft, mission} = setup;
  const frame = airframe(aircraft);
  const solo = runwayMode(mode);
  const combat = isCombatAirframeId(aircraft);
  const fuel = fuelPercent(setup);
  const update = (patch: Partial<MissionLoadout>) => setSetup({ ...setup, mission: {...mission, ...patch} });
  const groundPresets = presets(aircraft, "ground");
  const chosen = preset(aircraft, mission.preset, "ground");
  const custom = !!mission.loads?.[aircraft];
  const load = missionLoad(aircraft, mission);
  const setLoad = (next: StationLoads) => update({ loads: { ...mission.loads, [aircraft]: next } });
  const choosePreset = (id: string) => {
    const { [aircraft]: _, ...others } = mission.loads ?? {};
    setSetup({ ...setup, mission: { ...mission, preset: id, loads: others } });
  };
  return <>
    <div className="loadout-heading">
      <b>{frame.name}</b>
      {combat && <span>Gun · {frame.gun.ammunition}</span>}
    </div>
    {solo ? <>
      {combat && <>
        <label className="flight-setting preset-setting">
          Start from
          <select value={custom ? "custom" : chosen.id} onChange={event => choosePreset(event.currentTarget.value)}>
            {custom && <option value="custom">Custom</option>}
            {groundPresets.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
          </select>
        </label>
        <StationPicker aircraft={aircraft} load={load} change={setLoad} />
      </>}
      <div className="station-editor">
        <label className="flight-setting fuel-setting">
          Fuel
          <input type="range" aria-label="Starting fuel" min={20} max={100} step={1} value={fuel}
            onChange={event => update({ fuel: event.currentTarget.valueAsNumber })} />
          <output>{fuel}% · {Math.round(frame.mass.internalFuelKg * fuel / 100)} kg</output>
        </label>
      </div>
      <button className="quiet reset-stores" type="button" onClick={() => setSetup({...setup, mission: combat ? DEFAULT_MISSION : {...mission, fuel: undefined}})}>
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
        {mode !== initial.mode ? "Switch to " + MODES.find(m => m.value === mode)?.label : mode === "quick" ? "Done" : actionText ?? (combat ? "Apply loadout" : "Apply fuel")}
      </button>
      {mode !== "quick" && <button type="button" className="quiet" onClick={cancel}>Cancel</button>}
    </div>
  </>;
}

function storeName(entry: StationLoad | undefined) {
  if (!entry) return "Empty";
  const name = STORES[entry.store].name;
  return entry.count > 1 ? `${entry.count}× ${name}` : name;
}

function shortName(entry: StationLoad | undefined) {
  if (!entry) return "";
  const item = STORES[entry.store];
  const name = item.kind === "tank" ? "Tank" : item.name.replace(/ \(.*\)$/, "");
  return entry.count > 1 ? `${entry.count}× ${name}` : name;
}

function StationPicker({aircraft, load, change}: {
  aircraft: AirframeId;
  load: StationLoads;
  change: (next: StationLoads) => void;
}) {
  const stations = [...hardpoints(aircraft)].sort((a, b) => hardpointPosition(aircraft, a.id)[0] - hardpointPosition(aircraft, b.id)[0]);
  const [picked, setPicked] = useState(stations[0]!.id);
  const [paired, setPaired] = useState(true);
  const station = hardpoint(aircraft, picked) ?? stations[0]!;
  const choices: (StationLoad | undefined)[] = [undefined];
  for (const [store, most] of Object.entries(station.accepts) as [StoreId, number][]) {
    for (let count = 1; count <= most; count++) choices.push({ store, count });
  }
  const same = (a?: StationLoad, b?: StationLoad) => a?.store === b?.store && a?.count === b?.count;
  const choose = (entry: StationLoad | undefined) => {
    const next: Record<string, StationLoad> = { ...load };
    const targets = paired && station.mirror ? [station.id, station.mirror] : [station.id];
    for (const id of targets) {
      if (entry && (hardpoint(aircraft, id)?.accepts[entry.store] ?? 0) >= entry.count) next[id] = entry;
      else delete next[id];
    }
    change(next);
  };
  return <div className="station-picker">
    <div className="station-row" role="radiogroup" aria-label="Stations">
      {stations.map(entry => <button key={entry.id} type="button" role="radio" aria-checked={entry.id === station.id}
        aria-label={`Station ${entry.label}, ${storeName(load[entry.id])}`}
        className={load[entry.id] ? "loaded" : undefined} onClick={() => setPicked(entry.id)}>
        <b>{entry.label}</b>
        <span>{shortName(load[entry.id]) || "–"}</span>
      </button>)}
    </div>
    <fieldset className="duel-load station-stores">
      <legend className="visually-hidden">Station {station.label}</legend>
      {choices.map(entry => <label key={entry ? `${entry.store}-${entry.count}` : "empty"}>
        <input type="radio" name="station-store" checked={same(entry, load[station.id])} onChange={() => choose(entry)} />
        <span>{storeName(entry)}<Check size={15} weight="bold" /></span>
      </label>)}
    </fieldset>
    {station.mirror && <label className="pair-toggle">
      <input type="checkbox" checked={paired} onChange={event => setPaired(event.currentTarget.checked)} />
      Same on both sides
    </label>}
  </div>;
}
