import { ControlOptions } from "../components/ControlOptions";
import { loadSettings, PilotInput, saveSettings } from "../input/pilot-input";
import { useFlightDialog } from "../hooks/useFlightDialog";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CaretDown, CaretLeft, CaretRight, Info } from "@phosphor-icons/react";
import { FlightPlan } from "../components/FlightPlan";
import { AircraftPicker, AircraftDetails } from "../components/AircraftPicker";
import { unavailable } from "../ScreenUnavailable";
import { LoadoutEditor } from "../components/LoadoutEditor";
import { Dialog } from "../components/Dialog";
import { savePracticeLayout } from "../practiceLayout";
import { useAccount } from "../hooks/useAccount";
import { loadCallsign, saveCallsign } from "../callsign";
import { LIVERIES, liveryFor } from "../../sim/liveries";
import { AIRFRAMES, AIRFRAME_IDS, type AirframeId } from "../../sim/airframes";
import { decodeLoad, encodeLoad, missionLoad } from "../../sim/loadout";
import { NAME_MAX, isRoomCode } from "../../net/lobby";
import { PUBLIC_ROOM } from "../../net/shared/protocol";
import {
  forAircraft,
  freeMode,
  loadSetup,
  runwayMode,
  saveSetup,
  setupToSearch,
  type Setup,
} from "../setup";

const HangarScene = lazy(() => import("../components/HangarScene")
  .then(scene => ({default:scene.HangarScene}))
  .catch(() => ({default:({jet}:{jet:AirframeId}) =>
    <img className="hangar-still" src={"/previews/" + jet + ".webp"} alt=""/>})));
const FlightMap = lazy(() => import("../components/FlightMap").then(m => ({default:m.FlightMap})).catch(unavailable));

const ROSTER: Record<AirframeId, [string, string]> = {
  j10a: ["J-10A", "Vigorous Dragon"],
  f16c: ["F-16C", "Fighting Falcon"],
  mig29a: ["MiG-29A", "Fulcrum"],
  fa18c: ["F/A-18C", "Hornet"],
  f15c: ["F-15C", "Eagle"],
  su27s: ["Su-27S", "Flanker"],
  m2000c: ["2000C", "Mirage"],
  f5e: ["F-5E", "Tiger II"],
  jas39c: ["JAS 39C", "Gripen"],
};

/** Whether someone is in the quick-match queue now, asked every little while. */
function useSomeoneWaiting(active: boolean): boolean | undefined {
  const [waiting, setWaiting] = useState<boolean>();
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const ask = () =>
      fetch("/api/online/quick/status")
        .then((response) => (response.ok ? (response.json() as Promise<{ waiting: boolean }>) : undefined))
        .then((status) => !cancelled && setWaiting(status?.waiting))
        .catch(() => !cancelled && setWaiting(undefined));
    void ask();
    const timer = setInterval(ask, 8_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);
  return waiting;
}

export function HomePage() {
  const navigate = useNavigate();
  const account = useAccount();
  const [setup, writeSetup] = useState<Setup>(() => forAircraft(loadSetup()));
  const setSetup = (next:Setup) => writeSetup(forAircraft(next));
  const loadKey = encodeLoad(missionLoad(setup.aircraft, setup.mission));
  const groundLoad = useMemo(() => decodeLoad(setup.aircraft, loadKey), [setup.aircraft, loadKey]);
  const [callsign, setCallsign] = useState(() => loadCallsign());
  const [joinCode, setJoinCode] = useState("");
  const online = setup.mode === "quick" || setup.mode === "friend" || setup.mode === "together";
  const someoneWaiting = useSomeoneWaiting(setup.mode === "quick");

  useEffect(() => saveSetup(setup), [setup]);
  // A signed-in pilot goes by their account's name until they choose another.
  useEffect(() => {
    if (account.user && /^Pilot \d+$/.test(callsign)) setCallsign(account.displayName.slice(0, NAME_MAX));
  }, [account.user, account.displayName, callsign]);

  const update = <K extends keyof Setup>(key: K) => (value: Setup[K]) => writeSetup(current => forAircraft({...current, [key]:value}));
  const stage = useRef<HTMLDivElement>(null);
  const [inputSettings, setInputSettings] = useState(loadSettings);
  const menuInput = useMemo(()=>{
    const pilot = new PilotInput(inputSettings);
    pilot.scheme = setup.scheme;
    return pilot;
  },[setup.scheme,inputSettings]);
  const [dialog, setDialog] = useState<"aircraft" | "settings" | "join" | "loadout" | "map">();
  const close = () => setDialog(undefined);
  const index = AIRFRAME_IDS.indexOf(setup.aircraft);
  const cycle = (step: number) => update("aircraft")(AIRFRAME_IDS[(index + step + AIRFRAME_IDS.length) % AIRFRAME_IDS.length]!);
  const [designation, nickname] = ROSTER[setup.aircraft];
  const choices = LIVERIES[setup.aircraft];
  const paint = liveryFor(setup.aircraft, setup.liveries?.[setup.aircraft]);
  const code = joinCode.trim().toUpperCase();
  const aircraftName = AIRFRAMES[setup.aircraft].name;
  const mission = setup.mode === "sortie";

  const go = () => {
    if (online) saveCallsign(callsign.trim() || loadCallsign());
    if (setup.mode === "quick") navigate("/online?quick=1");
    else if (setup.mode === "friend") navigate(`/online?weapons=${setup.weapons}`);
    else if (setup.mode === "together") navigate(`/together/${setup.room === "new" ? "new" : PUBLIC_ROOM}`);
    else navigate(`/fly${setupToSearch(setup)}`);
  };
  useFlightDialog(dialog === "map" ? "map" : dialog ? "preflight" : "hangar", menuInput,
    dialog ? close : go, close, freeMode(setup.mode) || mission ? ()=>setDialog("map") : undefined, cycle);

  return (
      <main className="home" data-controller={setup.scheme === "gamepad"}>
        <section className="showroom" aria-label="Aircraft preview">
          <Suspense fallback={null}>
            <HangarScene jet={setup.aircraft} livery={paint.id} stage={stage} paused={!!dialog}
              weapons={setup.mode === "airquake" || setup.mode === "training" || setup.mode === "friend" ? setup.weapons : "guns"}
              load={runwayMode(setup.mode) ? groundLoad : undefined} />
          </Suspense>
          <div className="aircraft-title" aria-live="polite">
            <button className="plane-step" aria-label="Previous aircraft" aria-keyshortcuts="ArrowLeft"
              onClick={() => cycle(-1)}><CaretLeft size={20}/></button>
            <h1>
              <span className="designation">{designation}<CaretDown size={15} aria-hidden/></span>
              <span className="nickname">{nickname}</span>
              <select className="plane-select" aria-label="Aircraft" value={setup.aircraft}
                onChange={event => update("aircraft")(event.target.value as AirframeId)}>
                {AIRFRAME_IDS.map(id => <option value={id} key={id}>{AIRFRAMES[id].name}</option>)}
              </select>
            </h1>
            <button className="plane-step" aria-label="Next aircraft" aria-keyshortcuts="ArrowRight"
              onClick={() => cycle(1)}><CaretRight size={20}/></button>
            {choices.length > 1 && <label className="livery-picker">
              <span className="livery-sample" aria-hidden>
                {paint.colors.map((color, i) => <i key={i} style={{ backgroundColor: color }} />)}
              </span>
              <span>{paint.name}</span>
              <CaretDown size={13} aria-hidden/>
              <select aria-label="Livery" value={paint.id}
                onChange={event => update("liveries")({ ...setup.liveries, [setup.aircraft]: event.target.value })}>
                {choices.map(({id, name}) => <option value={id} key={id}>{name}</option>)}
              </select>
            </label>}
            <button className="spec-link" aria-label="Aircraft specs" onClick={() => setDialog("aircraft")}>
              <Info size={20} aria-hidden/><span>Aircraft specs</span>
            </button>
          </div>
          <div className="model-stage" ref={stage} tabIndex={0} role="group"
            aria-label="Aircraft view. Arrows rotate, plus and minus zoom, Shift and arrows pan, Home resets."
            title="Drag to rotate · Pinch or scroll to zoom · Shift-drag to pan · Double-click to reset" />
        </section>
        <section className="fleet" aria-label="Choose aircraft">
          <AircraftPicker strip value={setup.aircraft} onChange={update("aircraft")} />
        </section>
        <FlightPlan setup={setup} update={setSetup} waiting={someoneWaiting} open={setDialog} go={go} />
        <Dialog open={dialog === "settings"} onClose={close} title="Controls" className="flight-controls">
          {online ? (
            <label className="home-callsign">
              <span>Callsign</span>
              <input
                value={callsign}
                maxLength={NAME_MAX}
                autoComplete="nickname"
                onChange={(changed) => setCallsign(changed.target.value)}
                onBlur={() => callsign.trim() && saveCallsign(callsign.trim())}
              />
            </label>
          ) : null}

            <ControlOptions scheme={setup.scheme} setScheme={update("scheme")} inputSettings={inputSettings}
              setInputSettings={value => {
                setInputSettings(value);
                saveSettings(value);
              }} />
          <div className="dialog-actions"><button className="primary large" onClick={close}>Done</button></div>
        </Dialog>
        <Dialog open={dialog === "map"} onClose={close} title={mission ? "Mission briefing" : "Flight map"} className="flight-map">
          {dialog === "map" && <Suspense fallback={<span role="status">Loading map…</span>}>
            <FlightMap brief={setup} input={menuInput} save={layout=>{ if (!mission) savePracticeLayout(layout); close(); }} cancel={close} />
          </Suspense>}
        </Dialog>
        <Dialog open={dialog === "loadout"} onClose={close} title="Loadout" className="loadout-editor">
          {dialog === "loadout" && <LoadoutEditor initial={setup} apply={next => { setSetup(next); close(); }} cancel={close} />}
        </Dialog>
        <Dialog open={dialog === "aircraft"} onClose={close} title={aircraftName}>
          <AircraftDetails value={setup.aircraft} />
          <div className="dialog-actions"><button className="primary large" onClick={close}>Done</button></div>
        </Dialog>
        <Dialog open={dialog === "join"} onClose={close} title="Join room">
        <form
          className="home-join"
          aria-label="Join a room by code"
          onSubmit={(event) => {
            event.preventDefault();
            if (!isRoomCode(code)) return;
            saveCallsign(callsign.trim() || loadCallsign());
            navigate(setup.mode === "together" ? `/together/${code}` : `/online/${code}`);
          }}
        >
          <label htmlFor="join-code">Room code</label>
          <input
            id="join-code"
            value={joinCode}
            onChange={(changed) => setJoinCode(changed.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
            placeholder="K7QMX"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            aria-describedby="join-hint"
          />
          <button type="submit" disabled={!isRoomCode(code)}>
            Join
          </button>
          <span id="join-hint" className="visually-hidden">
            Five letters and numbers, from a friend's room
          </span>
        </form>
          <button className="quiet" onClick={close}>Cancel</button>
        </Dialog>
      </main>
  );
}
