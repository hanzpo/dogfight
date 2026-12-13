import { carriesMissiles, jettisonable, selectionLabel } from "../../sim/loadout";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AirframeStatus, EndFlight, useFlightEnd } from "../components/FlightEnd";
import { FlightTools } from "../components/FlightTools";
import { FlightMenu, LandingLog, SeriesLine } from "../components/FlightMenu";
import { SortiePanel } from "../components/SortiePanel";
import { CarrierControls } from "../components/CarrierControls";
import { TouchControls } from "../components/TouchControls";
import { ControlOptions } from "../components/ControlOptions";
import { StickIndicator } from "../components/StickIndicator";
import { LoadoutEditor } from "../components/LoadoutEditor";
import { Dialog, KeyList } from "../components/Dialog";
import { FlightDisplay } from "../components/FlightDisplay";
import { PilotVision } from "../components/PilotVision";
import { InstantReplay } from "../components/InstantReplay";
import { flightBindings, IntroModal } from "../components/IntroModal";
import { TacticalOverlay } from "../components/TacticalOverlay";
import { ViewerCanvas } from "../components/ViewerCanvas";
import { useCockpitAudio } from "../hooks/useCockpitAudio";
import { useLiveMatch } from "../hooks/useLiveMatch";
import { VIEWS, useFlightView } from "../hooks/useFlightView";
import { useFlightDialog, type Panel } from "../hooks/useFlightDialog";
import { EMPTY_SERIES, clockTime, emptyPractice, includeResult } from "../flightSession";
import { freeMode, introSeen, markIntroSeen, runwayMode, saveSetup, setupFromSearch, setupToSearch, toMatchSetup, type Setup } from "../setup";
import { RESPAWN_MS, type SharedFlight } from "../../net/shared/session";
import { Respawning, SharedOverlay } from "../components/shared/SharedOverlay";
import type { StartPosition } from "../../sim/flight-start";
import { trackPoints } from "../../sim/flight-track";
import { canDrive, placedMarkers, type SortieState } from "../../sim/sortie";
import { VEHICLES } from "../../sim/ground-vehicle";
import { DriveControls } from "../components/DriveControls";
import type { DogfightViewer } from "../../viewer";
import type { ReplayFile } from "../../sim/replay";
import { airframe } from "../../sim/airframes";
import { outcomeOf } from "../outcome";
import { FlightMap } from "../components/FlightMap";
import { FlightReview } from "../components/FlightReview";
import { ScenarioList, ScenarioOffer, ScenarioPanel, ScenarioResultNotice } from "../components/Scenarios";
import { loadRecords, recordResult, saveRecords } from "../scenarioRecords";

// Enter the flight with every in-flight panel loaded. Opening a map or
// log later must not depend on an older build still being on the server.
const PLAYER = "blue-1";
const REPLAY_WINDOW_S = 15;

interface Watching {
  file: ReplayFile;
  startAt: number;
}

type HeldInput = { x: number; y: number };

export function GamePage() {
  const location = useLocation();
  return <FlightSession key={location.key} search={location.search} />;
}

/** A flight shared with others in a room: the room's side of it, and the way back to the lobby. */
export interface SharedSession {
  flight: SharedFlight;
  leave: () => void;
  change: (setup: Setup) => void;
}

export function FlightSession({ search, shared }: {search: string; shared?: SharedSession}) {
  const navigate = useNavigate();
  const setup = useMemo(() => setupFromSearch(search), [search]);
  const match = useLiveMatch(toMatchSetup(setup), shared?.flight);
  const {inputRef, setPaused, paused, state, scheme} = match;
  const input = inputRef.current;
  const sortie = runwayMode(setup.mode);
  const free = freeMode(setup.mode);
  const solo = setup.mode === "free";
  const quick = setup.mode === "airquake";
  const viewer = useRef<DogfightViewer>(undefined);
  const [series, setSeries] = useState(EMPTY_SERIES);
  const [panel, setPanel] = useState<Exclude<Panel,"results"> | undefined>(
    () => introSeen() || setup.scheme === "touch" ? undefined : "intro",
  );
  const [watching, setWatching] = useState<Watching>();
  const [records, setRecords] = useState(loadRecords);
  const held = useRef<HeldInput>(undefined);
  const savedInput = useRef<HeldInput>(undefined);
  const finished = state?.finished === true;
  const end = useFlightEnd(state, PLAYER, inputRef, viewer);
  const holding = panel !== undefined || !!watching;
  const coasting = end.watching && !end.inspection && !sortie;
  const flying = !holding && (!finished || coasting);
  useEffect(() => {
    match.coastRef.current = !end.results;
  }, [end.results, match.coastRef]);
  const pointerFlying = scheme === "desktop";

  const hold = useCallback((next:"pause"|"map")=>{
    held.current = inputRef.current.saveMapStick();
    setPaused(true);
    setPanel(next);
  },[inputRef,setPaused]);
  const openMenu = useCallback(()=>hold("pause"),[hold]);
  const openMap = useCallback(()=>hold("map"),[hold]);
  const menuMap = useCallback(()=>setPanel("pause-map"),[]);
  const display = useFlightView({
    viewerRef: viewer, inputRef, enabled:flying, menu:!finished, onMenu:openMenu, onMap:sortie ? openMap : undefined,
  });
  const {view, setView, instruments} = display;
  const audio = useCockpitAudio(match.liveStateRef, PLAYER, flying, end.watching ? viewer : undefined);

  useEffect(() => {
    if (paused !== holding) setPaused(holding);
  }, [holding, paused, setPaused]);

  useEffect(() => {
    if (!flying) return;
    const hide = () => { if (document.hidden) openMenu(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [flying, openMenu]);

  useEffect(() => {
    viewer.current?.setMouseSteering(pointerFlying);
  }, [pointerFlying]);

  const resume = useCallback(() => {
    const previous = held.current;
    held.current = undefined;
    setPanel(undefined);
    if (!finished) setPaused(false);
    (document.activeElement as HTMLElement | null)?.blur();
    if (pointerFlying) inputRef.current.restoreMapStick(previous);
  }, [pointerFlying, inputRef, setPaused, finished]);

  const closeIntro = () => {
    markIntroSeen();
    resume();
  };
  const cancelMap = () => panel === "pause-map" ? setPanel("pause") : resume();
  const leave = () => shared ? shared.leave() : navigate("/");
  const back = () => setPanel("pause");
  const switchSetup = (next:typeof setup) => {
    saveSetup(next);
    if (shared) return shared.change(next);
    navigate("/fly" + setupToSearch(next), { replace:true });
  };
  const restart = (start:StartPosition) => {
    if (runwayMode(setup.mode) && start !== setup.start) {
      switchSetup({...setup, start, scheme, scenario:undefined});
      return;
    }
    if (quick && finished) setSeries(previous => includeResult(previous,state));
    held.current = undefined;
    match.restart();
    viewer.current?.beginFlight(0);
    resume();
  };
  const refly = () => restart(setup.start);
  const restore = () => {
    held.current = savedInput.current;
    match.restoreCheckpoint();
    viewer.current?.beginFlight(match.liveStateRef.current?.time ?? 0);
    resume();
  };
  const save = () => {
    savedInput.current = held.current;
    match.saveCheckpoint();
  };

  useEffect(() => {
    if (!finished) return;
    held.current = undefined;
    setPanel(undefined);
  }, [finished]);

  const watch = () => {
    const file = match.replaySoFar();
    if (!file) return;
    const last = file.frames.at(-1)?.t ?? 0;
    viewer.current = undefined;
    setWatching({ file, startAt: Math.max(0, last - REPLAY_WINDOW_S) });
  };

  const result = state?.sortie?.scenarioResult;
  useEffect(() => {
    if (!result?.success) return;
    setRecords(previous => {
      const next = recordResult(previous, result);
      saveRecords(next);
      return next;
    });
  }, [result]);
  const activeScenario = state?.sortie?.scenario?.id;
  useEffect(() => {
    if (!solo || !state) return;
    const url = new URL(window.location.href);
    if (activeScenario) url.searchParams.set("scenario", activeScenario);
    else url.searchParams.delete("scenario");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [solo, activeScenario, state]);
  const startScenario = (id:string) => {
    held.current = undefined;
    match.startScenario(id, false);
    viewer.current?.beginFlight(0);
    resume();
  };
  const acceptOffer = (id:string, here:boolean) => {
    match.startScenario(id, here);
    if (!here) viewer.current?.beginFlight(0);
  };
  const abandonScenario = () => {
    match.abandonScenario();
    resume();
  };
  const openScenarios = () => setPanel("scenarios");

  const outcome = end.results && state && !shared ? outcomeOf(state, PLAYER) : undefined;
  const respawn = useRef(refly);
  respawn.current = refly;
  useEffect(() => {
    if (!shared || !finished) return;
    const timer = setTimeout(() => respawn.current(), RESPAWN_MS);
    return () => clearTimeout(timer);
  }, [shared, finished]);
  const jets = state?.aircraft.map(aircraft => airframe(aircraft.airframe).name) ?? [];
  const matchup = jets.join(" vs ");
  const dialog = watching ? undefined : panel ?? (outcome ? "results" : undefined);
  const close = dialog === "intro" ? closeIntro : dialog === "controls" || dialog === "scenarios" ? back :
    dialog === "loadout" || dialog === "review" ? () => setPanel(finished ? undefined : "pause") :
    dialog === "results" ? leave : resume;
  useFlightDialog(dialog, input, dialog === "results" ? refly : close, close, sortie ? menuMap : undefined);

  if (watching) return <div className="game">
    <InstantReplay replay={watching.file} startAt={watching.startAt} views={VIEWS} initialView={view}
      onExit={()=>setWatching(undefined)} exitLabel={finished ? "Back to debrief" : "Back to menu"}/>
  </div>;

  const briefing = {aircraft:setup.aircraft,sortie,freeFlight:free,drive:solo && !shared,scheme,settings:match.inputSettings,weapons:setup.weapons};
  const mission = state?.sortie;
  const opponents = !!mission && (mission.opponents.length > 0 || mission.stores.air.length > 0);
  const drives = solo && !shared && !!state && !!mission;
  const driving = drives && !!mission.drive;
  const drive = drives && (driving || canDrive(state as SortieState))
    ? { vehicle: mission.drive && VEHICLES[mission.drive.kind].name } : undefined;
  return <div className="game">
    <ViewerCanvas sortie={sortie} paused={!!dialog} aftermath={end.inspection} snapshotRef={match.snapshotRef} followId={PLAYER}
      onReady={instance => {
        viewer.current = instance;
        instance.setView(view);
        instance.setMouseSteering(pointerFlying);
      }}/>
    {shared && finished && <Respawning base={setup.base} reason={state?.finishReason}/>}
    {end.watching && !shared && <EndFlight scheme={scheme} onEnd={end.reveal} next={quick ? refly : undefined}/>}
    {shared && !dialog && <SharedOverlay flight={shared.flight} viewer={viewer} roster={flying && instruments}/>}
    {flying && <>
      {instruments && <>
        <AirframeStatus jet={state?.aircraft[0]}/>
        <FlightDisplay pilot={input} stateRef={match.liveStateRef} viewerRef={viewer} followId={PLAYER} detailsOpen={false} />
        <PilotVision pilot={input} stateRef={match.liveStateRef} followId={PLAYER} />
        {scheme !== "touch" && sortie && !driving && <CarrierControls state={state} input={input}/>}
        {drives && <DriveControls state={state as SortieState} input={input}/>}
        {sortie && state && mission && <SortiePanel state={state} viewer={viewer}/>}
        {solo && state && mission && <ScenarioPanel state={state as SortieState}/>}
        {(!sortie || opponents || shared?.flight.combat) && !driving &&
          <TacticalOverlay pilot={input} stateRef={match.liveStateRef} viewerRef={viewer} followId={PLAYER}/>}
        {pointerFlying && !driving && <StickIndicator input={input}/>}
      </>}
      {scheme === "touch" && <TouchControls state={state} viewer={viewer} sortie={sortie}
        selected={mission && selectionLabel(mission.stores)} gearDown={mission?.gearDown}
        canCycle={mission?.stores.inventory.some(entry => entry.remaining > 0)} canJettison={!!mission && jettisonable(mission.stores)}
        input={input} extra={sortie ? opponents : carriesMissiles(match.weapons)}
        view={view} setView={setView} drive={drive} />}
      <FlightTools input={input} open={openMenu} map={sortie ? openMap : undefined}
        empty={emptyPractice(mission) && !mission?.scenario}/>
      {solo && mission && state && <>
        <ScenarioOffer sortie={mission} scheme={scheme} input={input} accept={acceptOffer}/>
        <ScenarioResultNotice sortie={mission} time={state.time} records={records}/>
      </>}
    </>}

    {dialog === "intro" && <IntroModal {...briefing} open onClose={closeIntro}/>}
    {(dialog === "map" || dialog === "pause-map") && <Dialog open onClose={cancelMap} title="Flight map" className="flight-map">
      {mission && <FlightMap flight={mission} placed={free && state ? placedMarkers(state as SortieState) : undefined}
        jet={state?.aircraft[0]} input={input} cancel={cancelMap}
        track={state && match.track && trackPoints(match.track,state)}
        save={(layout,reset,home)=>{
          if (free) match.editMap(layout,reset,home);
          resume();
        }}
        state={free ? state as SortieState : undefined}
        scenarios={solo ? openScenarios : undefined} abandon={abandonScenario}
        others={shared && state ? shared.flight.marks(state.aircraft[0]) : undefined}
      />}
    </Dialog>}

    {dialog === "review" && state && match.track && <Dialog open onClose={close} title="Flight log" className="flight-map">
      <FlightReview state={state} track={match.track} back={close}
        returnToFlight={finished ? undefined : resume}/>
    </Dialog>}

    {dialog === "loadout" && <Dialog open onClose={close} title="Loadout" className="loadout-editor">
      <LoadoutEditor initial={{...setup, scheme, weapons:sortie ? setup.weapons : match.weapons, scenario:activeScenario}}
        actionText={finished ? "Fly again" : "Apply and restart"} cancel={close} apply={switchSetup} />
    </Dialog>}

    {dialog === "controls" && <Dialog open onClose={back} title="Controls" className="flight-controls">
      <details className="brief-keys">
        <summary>Flight shortcuts</summary>
        <KeyList bindings={flightBindings(briefing)} />
      </details>
      <ControlOptions scheme={scheme} setScheme={match.setScheme}
        inputSettings={match.inputSettings} setInputSettings={match.setInputSettings} />
      <div className="dialog-actions"><button className="primary large" onClick={back}>Done</button></div>
    </Dialog>}

    {dialog === "scenarios" && <Dialog open onClose={back} title="Scenarios" className="scenarios">
      <ScenarioList jet={state?.aircraft[0]} records={records} active={activeScenario}
        start={startScenario} abandon={abandonScenario} back={back}/>
    </Dialog>}

    {dialog === "pause" && <Dialog open onClose={resume} title="Paused" className="flight-pause">
      <FlightMenu match={match} setup={setup} display={display} audio={audio} aircraft={matchup} series={series}
        scenarios={solo ? openScenarios : undefined} abandon={activeScenario ? abandonScenario : undefined} shared={!!shared}
        resume={resume} openMap={menuMap} controls={()=>setPanel("controls")} loadout={()=>setPanel("loadout")}
        replay={watch} review={()=>setPanel("review")} restart={restart} save={save} restore={restore} leave={leave}/>
    </Dialog>}

    {dialog === "results" && outcome && <Dialog open onClose={leave} title={outcome.headline} description={outcome.reason}
      className={"results results-" + outcome.verdict} dismissible={false}>
      <p className="results-matchup">{matchup}</p>
      {quick && <SeriesLine score={includeResult(series,state)}/>}
      {mission && <LandingLog log={mission.log}/>}
      <dl className="results-stats">
        {outcome.stats.map(stat => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}
      </dl>
      <div className="dialog-actions">
        <button className="primary large" onClick={refly} data-initial-focus>
          {quick ? "Next round" : free && setup.start === "final" ? "Retry approach" : "Fly again"}
        </button>
        {free && match.checkpointTime !== undefined && <button className="large" onClick={restore}>
          Restore {clockTime(match.checkpointTime)}
        </button>}
        <button className="large" onClick={()=>setPanel("loadout")}>Loadout</button>
        {mission && match.track && <button className="large" onClick={()=>setPanel("review")}>Flight log</button>}
        {!sortie && <button className="large" onClick={watch}>Watch replay</button>}
        <button className="quiet" onClick={leave}>Hangar</button>
      </div>
    </Dialog>}
  </div>;
}
