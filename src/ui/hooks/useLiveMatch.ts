import { missileTypes } from "../../sim/weapons/inventory";
import { carriesMissiles, encodeLoad, type MissionLoadout } from "../../sim/loadout";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { SCRIPTED_INFO, type AgentAdapter, type AgentInfo } from "../../agents/agent";
import { BasicPursuitAgent, EnergyFighterAgent } from "../../agents/baselines";
import { HttpAgent } from "../../agents/http-agent";
import { ReplayRecorder, type ReplayFile } from "../../sim/replay";
import { SORTIE_HZ } from "../../sim/runway";
import { cloneFlight } from "../../sim/flight-log";
import { recordStep, startTrack, type FlightTrack } from "../../sim/flight-track";
import type { StartPosition } from "../../sim/flight-start";
import { createFreeFlight, createSortie, editFreeFlight, stepSortie, type SortieState } from "../../sim/sortie";
import { scenarioById } from "../../sim/scenarios";
import { abandonScenario, loadScenario } from "../../sim/scenarios/runner";
import type { Placement } from "../../sim/practice";
import { loadPracticeLayout, savePracticeLayout } from "../practiceLayout";
import { neutralMerge } from "../../sim/scenario";
import { localDuel } from "../flightSession";
import { DogfightSimulation, type DecisionRecord } from "../../sim/simulation";
import type { Loadout, MatchState } from "../../sim/types";
import { COMBAT_AIRFRAME_IDS, type AirframeId } from "../../sim/airframes";
import { snapshotFromMatch, type ViewerSnapshot } from "../../viewer";
import { api } from "../api";
import { keyHeaders } from "../keys";
import { usePilotInput, type PilotControls } from "./usePilotInput";
import type { ControlScheme } from "../input/pilot-input";
import type { SharedFlight } from "../../net/shared/session";

export type PilotChoice = string;

export const HUMAN: PilotChoice = "human";

export interface RecordingState {
  status: "idle" | "ranked" | "unranked" | "saving" | "saved" | "failed";
  message?: string;
}

const UI_REFRESH_MS = 100;

export interface LiveMatch extends PilotControls {
  /** Whether the world keeps moving after the result. The page clears it for the debrief. */
  coastRef: RefObject<boolean>;
  snapshotRef: RefObject<ViewerSnapshot | undefined>;
  state: MatchState | undefined;
  simTimeRef: RefObject<number>;
  liveStateRef: RefObject<MatchState | undefined>;
  decisions: Record<string, DecisionRecord | undefined>;
  recording: RecordingState;
  paused: boolean;
  timeScale: number;
  followRed: boolean;
  bluePilot: PilotChoice;
  redPilot: PilotChoice;
  weapons: Loadout;
  setPaused: (paused: boolean) => void;
  setTimeScale: (scale: number) => void;
  setFollowRed: (follow: boolean) => void;
  setBluePilot: (pilot: PilotChoice) => void;
  setRedPilot: (pilot: PilotChoice) => void;
  setWeapons: (weapons: Loadout) => void;
  restart: () => void;
  checkpointTime?: number;
  track?: FlightTrack;
  saveCheckpoint: () => void;
  restoreCheckpoint: () => void;
  editMap: (layout: readonly Placement[], reset: boolean, home: boolean) => void;
  /** Starts a scenario where the pilot is, or at its own start. */
  startScenario: (id: string, here: boolean) => void;
  abandonScenario: () => void;
  downloadReplay: () => void;
  /** The match so far as a replay, frozen at this moment, or nothing before the first frame. */
  replaySoFar: () => ReplayFile | undefined;
}

function infoFor(pilot: PilotChoice): AgentInfo {
  if (pilot === HUMAN) return SCRIPTED_INFO("human", "raw");
  if (pilot === "basic") return SCRIPTED_INFO("energy-fighter");
  if (pilot === "basic-pursuit") return SCRIPTED_INFO("basic-pursuit");
  return {
    name: pilot,
    provider: pilot,
    model: "server-configured",
    policyVersion: "1",
    schema: "tactical",
  };
}

function buildAgent(
  pilot: PilotChoice,
  aircraftId: string,
  matchId: () => string | undefined,
): AgentAdapter | undefined {
  if (pilot === HUMAN) return undefined;
  if (pilot === "basic") return new EnergyFighterAgent(aircraftId);
  if (pilot === "basic-pursuit") return new BasicPursuitAgent(aircraftId);
  return new HttpAgent(aircraftId, infoFor(pilot), "/api/decide", pilot, () => {
    const id = matchId();
    return { ...keyHeaders(pilot), ...(id ? { "x-match-id": id } : {}) };
  });
}

export interface MatchSetup {
  sortie?: boolean;
  freeFlight?: boolean;
  /** A scenario to load as the free flight starts. */
  scenario?: string;
  start?: StartPosition;
  base?: string;
  airQuake?: boolean;
  mission?: MissionLoadout;
  opponent?: PilotChoice;
  weapons?: Loadout;
  scheme?: ControlScheme;
  /** Your aeroplane; an F-16 when not said. */
  aircraft?: AirframeId;
  livery?: string;
  /** The enemy's: one of them, the same as yours, or a fresh pick at every restart. */
  enemyAircraft?: AirframeId | "same" | "random";
}

export function useLiveMatch(setup: MatchSetup = {}, shared?: SharedFlight): LiveMatch {
  const sharedRef = useRef(shared);
  sharedRef.current = shared;
  const simulation = useRef<DogfightSimulation>(undefined);
  const solo = useRef<SortieState>(undefined);
  const track = useRef<FlightTrack>(undefined);
  const checkpoint = useRef<{flight:SortieState; track:FlightTrack}>(undefined);
  const scenarioRef = useRef(setup.scenario);
  const [checkpointTime, setCheckpointTime] = useState<number>();
  const recorder = useRef<ReplayRecorder>(undefined);
  const accumulator = useRef(0);
  const coastRef = useRef(true);
  const lastFrame = useRef(performance.now());
  const controls = usePilotInput(setup.scheme);
  const input = controls.inputRef;

  const snapshotRef = useRef<ViewerSnapshot>(undefined);
  const simTimeRef = useRef(0);
  const liveStateRef = useRef<MatchState>(undefined);
  const lastEventIndex = useRef(0);
  const lastUiUpdate = useRef(0);
  const [state, setState] = useState<MatchState>();
  const [decisions, setDecisions] = useState<Record<string, DecisionRecord | undefined>>({});
  const [paused, changePaused] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [followRed, setFollowRed] = useState(false);
  const [bluePilot, setBluePilot] = useState<PilotChoice>(HUMAN);
  const [redPilot, setRedPilot] = useState<PilotChoice>(setup.opponent ?? "basic");
  const [weapons, setWeapons] = useState<Loadout>(setup.weapons ?? "guns");
  const [recording, setRecording] = useState<RecordingState>({ status: "idle" });
  const matchTicket = useRef<{ id: string; ranked: boolean } | undefined>(undefined);
  const reported = useRef(false);

  const pausedRef = useRef(paused);
  const scaleRef = useRef(timeScale);
  const bluePilotRef = useRef(bluePilot);
  const redPilotRef = useRef(redPilot);
  const weaponsRef = useRef(weapons);
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    if (value && liveStateRef.current) setState({...liveStateRef.current});
    if (!value) lastFrame.current = performance.now();
    changePaused(value);
  }, []);
  scaleRef.current = timeScale;
  bluePilotRef.current = bluePilot;
  redPilotRef.current = redPilot;
  weaponsRef.current = weapons;

  const editMap = useCallback((layout: readonly Placement[], reset: boolean, home: boolean) => {
    const flight = solo.current;
    if (!flight || !editFreeFlight(flight, layout, reset, home)) return;
    savePracticeLayout(layout);
    snapshotRef.current = snapshotFromMatch(flight, lastEventIndex.current);
    setState({...flight});
  }, []);

  const publishFlight = useCallback((flight: SortieState) => {
    snapshotRef.current = snapshotFromMatch(flight, lastEventIndex.current);
    liveStateRef.current = flight;
    setState({...flight});
  }, []);

  const abandon = useCallback(() => {
    const flight = solo.current;
    scenarioRef.current = undefined;
    if (!flight?.sortie.scenario) return;
    abandonScenario(flight);
    publishFlight(flight);
  }, [publishFlight]);

  const publishStart = useCallback((initial: MatchState) => {
    accumulator.current = 0;
    lastEventIndex.current = initial.events.length;
    simTimeRef.current = initial.time;
    snapshotRef.current = snapshotFromMatch(initial, lastEventIndex.current);
    liveStateRef.current = initial;
    setState({...initial});
    setPaused(false);
  }, [setPaused]);

  const saveCheckpoint = useCallback(() => {
    const flight = solo.current;
    if (!flight?.sortie.freeFlight || flight.finished || !track.current) return;
    checkpoint.current = {flight:cloneFlight(flight),track:structuredClone(track.current)};
    setCheckpointTime(flight.time);
  }, []);

  const restoreCheckpoint = useCallback(() => {
    if (!checkpoint.current || !solo.current?.sortie.freeFlight) return;
    const restored = cloneFlight(checkpoint.current.flight);
    track.current = structuredClone(checkpoint.current.track);
    solo.current = restored;
    input.current.reset(restored.aircraft[0]!.commandedControls.throttle);
    input.current.driving = !!restored.sortie.drive;
    publishStart(restored);
  }, [input, publishStart]);

  const restart = useCallback(() => {
    const blue = bluePilotRef.current;
    const red = redPilotRef.current;

    const usesModel = [blue, red].some(
      (pilot) => pilot !== HUMAN && pilot !== "basic" && pilot !== "basic-pursuit",
    );
    const mine = setupRef.current.aircraft ?? "f16c";
    const { livery } = setupRef.current;
    matchTicket.current = undefined;
    reported.current = false;
    setDecisions({});
    setRecording({ status: "idle" });
    if (setupRef.current.sortie) {
      simulation.current = undefined;
      recorder.current = undefined;
      const layout = loadPracticeLayout();
      const scenario = setupRef.current.freeFlight ? scenarioById(scenarioRef.current) : undefined;
      solo.current = setupRef.current.freeFlight
        ? createFreeFlight(mine, layout, setupRef.current.mission,
          scenario?.start.position ?? setupRef.current.start, scenario?.start.base ?? setupRef.current.base)
        : createSortie(mine, setupRef.current.mission, setupRef.current.start, setupRef.current.base);
      if (scenario) loadScenario(solo.current, scenario, layout);
      if (livery) solo.current.aircraft[0]!.livery = livery;
      sharedRef.current?.spawn(solo.current, performance.now());
      input.current.reset(solo.current.aircraft[0]!.controls.throttle);
      input.current.driving = false;
      track.current = startTrack(solo.current);
      publishStart(solo.current);
      return;
    }
    solo.current = undefined;
    track.current = undefined;
    const wanted = setupRef.current.enemyAircraft ?? "same";
    const theirs =
      wanted === "same"
        ? mine
        : wanted === "random"
          ? COMBAT_AIRFRAME_IDS[Math.floor(Math.random() * COMBAT_AIRFRAME_IDS.length)]!
          : wanted;
    const casual = !!setupRef.current.airQuake;
    const scenario = localDuel(weaponsRef.current,mine,theirs,casual,livery);
    const sim = new DogfightSimulation(scenario, { decisionIntervalS: usesModel ? 1 : 0.25 });

    const ticketId = () => matchTicket.current?.id;
    const blueAgent = buildAgent(blue, "blue-1", ticketId);
    if (blueAgent) sim.attachAgent("blue-1", blueAgent);
    const redAgent = buildAgent(red, "red-1", ticketId);
    if (redAgent) sim.attachAgent("red-1", redAgent);

    simulation.current = sim;
    publishStart(sim.state);
    recorder.current = new ReplayRecorder(scenario, {
      "blue-1": infoFor(blue),
      "red-1": infoFor(red),
    });
    input.current.reset();

    if (casual) {
      setRecording({ status:"unranked" });
    } else if (carriesMissiles(scenario.weapons)) {
      // The ladder is a guns-only ladder; a missile fight is not the same contest.
      if (blue === HUMAN) setRecording({ status: "unranked", message: "Missiles · unranked" });
    } else if (blue === HUMAN && red !== HUMAN) {
      void api.startLiveMatch(red)
        .then((ticket) => {
          if (simulation.current !== sim) return;
          matchTicket.current = { id: ticket.matchId, ranked: ticket.ranked };
          setRecording({
            status: ticket.ranked ? "ranked" : "unranked",
            message: ticket.ranked ? undefined : "Not counted · sign in to rank",
          });
        })
        .catch(() => {
          if (simulation.current !== sim) return;
          setRecording({ status: "unranked", message: "Not recorded" });
        });
    }
  }, [input, publishStart]);

  const startScenario = useCallback((id: string, here: boolean) => {
    const flight = solo.current;
    const scenario = scenarioById(id);
    if (!flight?.sortie.freeFlight || !scenario) return;
    scenarioRef.current = id;
    checkpoint.current = undefined;
    setCheckpointTime(undefined);
    if (!here || flight.finished) return restart();
    loadScenario(flight, scenario, loadPracticeLayout());
    publishFlight(flight);
  }, [restart, publishFlight]);

  const ended = state?.sortie?.scenarioResult;
  useEffect(() => {
    if (ended) scenarioRef.current = undefined;
  }, [ended]);

  // The server reads the account when it issues the ticket. Resolving the
  // header's account request must never start a second match under the pilot.
  const own = setup.mission?.loads?.[setup.aircraft ?? "f16c"];
  const customLoad = own && encodeLoad(own);
  useEffect(() => {
    checkpoint.current = undefined;
    setCheckpointTime(undefined);
    restart();
  }, [restart, bluePilot, redPilot, weapons, setup.sortie, setup.freeFlight, setup.start, setup.base, setup.airQuake, setup.aircraft, setup.livery, setup.enemyAircraft,
    setup.mission?.preset, setup.mission?.fuel, customLoad]);

  useEffect(() => {
    let frame = 0;
    let terminal: MatchState | undefined;
    const tick = (now: number) => {
      const wallDt = Math.max(0, Math.min((now - lastFrame.current) / 1000, 0.1));
      lastFrame.current = now;
      const sim = simulation.current;
      let coasted = false;

      const mission = solo.current;
      if (mission && !pausedRef.current && !mission.finished) {
        accumulator.current += wallDt;
        const dt = 1 / SORTIE_HZ;
        while (accumulator.current + 1e-12 >= dt && !mission.finished) {
          sharedRef.current?.beforeTick(mission);
          const pilot = input.current;
          const controls = pilot.sample(dt);
          const ground = pilot.groundControls();
          stepSortie(mission, controls, sharedRef.current ? { ...ground, drive: false } : ground);
          if (pilot.driving !== !!mission.sortie.drive) {
            pilot.driving = !!mission.sortie.drive;
            pilot.centreStick();
            if (pilot.driving) pilot.touchThrottle = 0;
          }
          sharedRef.current?.afterTick(mission);
          if (track.current) recordStep(track.current,mission);
          accumulator.current -= dt;
        }
      }
      if (sim && !pausedRef.current && !sim.state.finished) {
        accumulator.current += wallDt * scaleRef.current;

        let safety = 0;
        while (!sim.state.finished && accumulator.current >= neutralMerge.fixedDt && safety++ < 500) {
          if (bluePilotRef.current === HUMAN) {
            sim.setHumanControls("blue-1", input.current.sample(neutralMerge.fixedDt, sim.state.aircraft[0]!.stores.missiles, missileTypes(sim.state.aircraft[0]!.stores.inventory ?? []).length));
          }
          sim.step();
          recorder.current?.capture(sim.state);
          accumulator.current -= neutralMerge.fixedDt;
        }
        if (sim.state.finished) {
          recorder.current?.finish(sim.decisions, sim.summary());
          void reportResult(sim);
        }
      } else if (sim && !pausedRef.current && coastRef.current && bluePilotRef.current === HUMAN && sim.state.aircraft[0]!.alive) {
        accumulator.current += wallDt * scaleRef.current;
        let safety = 0;
        while (accumulator.current >= neutralMerge.fixedDt && safety++ < 500) {
          sim.setHumanControls("blue-1", input.current.sample(neutralMerge.fixedDt, sim.state.aircraft[0]!.stores.missiles, missileTypes(sim.state.aircraft[0]!.stores.inventory ?? []).length));
          sim.coast();
          accumulator.current -= neutralMerge.fixedDt;
        }
        coasted = true;
      }

      const current = mission ?? sim?.state;
      if (current && !pausedRef.current && (terminal !== current || coasted)) {
        terminal = current.finished ? current : undefined;
        snapshotRef.current = snapshotFromMatch(current, lastEventIndex.current);
        if (coasted) snapshotRef.current.coasting = true;
        liveStateRef.current = current;
        lastEventIndex.current = current.events.length;
        simTimeRef.current = current.time;
        if ((current.finished && !coasted) || now - lastUiUpdate.current >= UI_REFRESH_MS) {
          lastUiUpdate.current = now;
          setState({ ...current });
          if (sim) setDecisions({
            "blue-1": sim.latestDecision("blue-1"),
            "red-1": sim.latestDecision("red-1"),
          });
        }
      }
      const together = sharedRef.current;
      if (together) {
        together.frame(now, mission, accumulator.current, pausedRef.current);
        if (snapshotRef.current && !pausedRef.current) together.decorate(snapshotRef.current, now);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const reportResult = useCallback(async (sim: DogfightSimulation) => {
    const ticket = matchTicket.current;
    if (!ticket || reported.current) return;
    reported.current = true;

    if (!ticket.ranked) {
      setRecording({ status: "unranked", message: "Not counted · sign in to rank" });
      return;
    }

    setRecording({ status: "saving" });
    try {
      recorder.current?.finish(sim.decisions, sim.summary());
      const outcome = await api.reportLiveMatch(
        ticket.id,
        {
          summary: sim.summary(),
          humanAircraftId: "blue-1",
          ...(recorder.current ? { replay: recorder.current.toJSON() } : {}),
        },
      );
      if (simulation.current !== sim) return;
      setRecording({
        status: "saved",
        message: outcome.provisional ? "Recorded · attach an account to rank" : "Recorded",
      });
    } catch (cause: unknown) {
      if (simulation.current !== sim) return;
      setRecording({ status: "failed", message: cause instanceof Error ? cause.message : String(cause) });
    }
  }, []);

  const downloadReplay = useCallback(() => {
    const sim = simulation.current;
    if (!recorder.current || !sim) return;
    recorder.current.finish(sim.decisions, sim.summary());
    const url = URL.createObjectURL(recorder.current.toBlob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `dogfight-${Date.now()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }, []);

  const replaySoFar = useCallback((): ReplayFile | undefined => {
    const sim = simulation.current;
    const recording = recorder.current;
    if (!sim || !recording) return undefined;
    // The recorder keeps only every few ticks; the present moment goes in too,
    // so the replay runs right up to where the pause or the kill happened.
    recording.captureNow(sim.state);
    const replay = recording.replay;
    return {
      ...replay,
      frames: [...replay.frames],
      events: [...replay.events],
      decisions: [...sim.decisions],
      summary: sim.state.finished ? sim.summary() : undefined,
    };
  }, []);

  return {
    snapshotRef,
    coastRef,
    simTimeRef,
    liveStateRef,
    state,
    decisions,
    recording,
    paused,
    timeScale,
    followRed,
    bluePilot,
    redPilot,
    weapons,
    ...controls,
    setPaused,
    setTimeScale,
    setFollowRed,
    setBluePilot,
    setRedPilot,
    setWeapons,
    restart,
    checkpointTime,
    track:track.current,
    saveCheckpoint,
    restoreCheckpoint,
    editMap,
    startScenario,
    abandonScenario: abandon,
    downloadReplay,
    replaySoFar,
  };
}
