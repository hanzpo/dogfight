import { missileTypes } from "../../sim/weapons/inventory";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { OnlineClient, type LobbyMessage } from "../../net/client";
import type { Seat } from "../../net/protocol";
import { isCombatAirframeId, type AirframeId } from "../../sim/airframes";
import type { Loadout, MatchState } from "../../sim/types";
import { snapshotFromMatch, type ViewerSnapshot } from "../../viewer";
import { usePilotInput, type PilotControls } from "./usePilotInput";
import type { ControlScheme } from "../input/pilot-input";
import { tabSession } from "../session";

const UI_REFRESH_MS = 100;

export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "closed";

/** Close codes the room uses for "not you": a full or started room, and a newer connection from the same tab. */
const ROOM_UNAVAILABLE = 4000;
const REPLACED = 4001;
/** Tries to get back after a drop, spread over about the twenty seconds the room holds a seat. */
const MAX_RECONNECTS = 6;

export interface OnlineMatch extends PilotControls {
  snapshotRef: RefObject<ViewerSnapshot | undefined>;
  liveStateRef: RefObject<MatchState | undefined>;
  /** The match as drawn, refreshed for the page a few times a second. */
  state: MatchState | undefined;
  lobby: LobbyMessage | undefined;
  seat: Seat | undefined;
  status: ConnectionStatus;
  error: string | undefined;
  pingMs: number | undefined;
  setReady: (ready: boolean) => void;
  setWeapons: (weapons: Loadout) => void;
  chooseAircraft: (airframe: AirframeId) => void;
}

export interface OnlineSetup {
  code: string;
  quick: boolean;
  name: string;
  aircraft: AirframeId;
  liveries?: Partial<Record<AirframeId, string>>;
  scheme: ControlScheme;
}

function socketUrl({ code, quick, name, aircraft, liveries }: OnlineSetup): string {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  const query = new URLSearchParams({ name, airframe: aircraft, session: tabSession(), ...(quick ? { quick: "1" } : {}) });
  if (liveries?.[aircraft]) query.set("livery", liveries[aircraft]);
  return `${protocol}://${location.host}/api/online/rooms/${encodeURIComponent(code)}/socket?${query}`;
}

/**
 * An online match from this player's seat: the connection to the room, the
 * prediction that keeps the jet answering the stick, and what the viewer and
 * the HUD read, in the same shape the offline game gives them.
 */
export function useOnlineMatch(setup: OnlineSetup): OnlineMatch {
  const controls = usePilotInput(setup.scheme);
  const input = controls.inputRef;
  const client = useRef<OnlineClient>(undefined);
  const socket = useRef<WebSocket>(undefined);
  const snapshotRef = useRef<ViewerSnapshot>(undefined);
  const liveStateRef = useRef<MatchState>(undefined);
  const effectsFrom = useRef(0);
  const startedScenario = useRef<unknown>(undefined);

  const [state, setState] = useState<MatchState>();
  const [lobby, setLobby] = useState<LobbyMessage>();
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string>();
  const [pingMs, setPingMs] = useState<number>();

  // One connection per room; the name and jet it opens with are only its first word.
  const opening = useRef(setup);
  opening.current = setup;
  useEffect(() => {
    let ws: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let done = false;
    const online = new OnlineClient((message) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    });
    client.current = online;
    setError(undefined);

    const connect = () => {
      const opened = new WebSocket(socketUrl(opening.current));
      ws = opened;
      socket.current = opened;
      setStatus(attempts ? "reconnecting" : "connecting");
      opened.addEventListener("open", () => {
        attempts = 0;
        setStatus("open");
      });
      opened.addEventListener("message", (event) => {
        let message;
        try {
          message = JSON.parse(String(event.data));
        } catch {
          return;
        }
        online.receive(message, performance.now());
        if (message.type === "lobby") setLobby(message);
        if (message.type === "error") setError(message.message);
      });
      opened.addEventListener("close", (event) => {
        if (done || opened !== ws) return;
        // Turned away, or the seat taken over by this tab's newer connection: nothing to come back to.
        if (event.code === ROOM_UNAVAILABLE || event.code === REPLACED || attempts >= MAX_RECONNECTS) {
          setStatus("closed");
          return;
        }
        // Anything else is a drop the room holds the seat through; come back to it.
        attempts += 1;
        setStatus("reconnecting");
        retry = setTimeout(connect, Math.min(8_000, 500 * 2 ** attempts));
      });
    };
    connect();
    // On a timer as well as every frame: a hidden tab draws no frames but must still be heard from.
    const heartbeat = setInterval(() => online.heartbeat(performance.now()), 1_000);
    return () => {
      done = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      // Leaving the page within the site is giving up the seat; a reload never gets here and keeps it.
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "leave" }));
      ws?.close();
      socket.current = undefined;
      client.current = undefined;
    };
  }, [setup.code, setup.quick]);

  useEffect(() => {
    const poll = setInterval(() => {
      const online = client.current;
      if (online && online.rttMs) setPingMs(Math.round(online.rttMs));
    }, 250);
    return () => {
      clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    let lastUi = 0;
    let finalSnapshot: OnlineClient["latest"];
    const tick = (now: number) => {
      const online = client.current;
      if (online) {
        if (online.scenario !== startedScenario.current) {
          startedScenario.current = online.scenario;
          effectsFrom.current = 0;
          input.current.reset();
        }
        online.frame(now, dt => {
          const own = online.state?.aircraft.find(jet => jet.id === online.seat);
          return input.current.sample(dt, own?.stores.missiles ?? 0, missileTypes(own?.stores.inventory ?? []).length);
        });
        const shown = online.displayState();
        if (shown && (!online.finished || finalSnapshot !== online.latest)) {
          if (online.finished) finalSnapshot = online.latest;
          // Sparks and bursts only once the room has said they happened.
          snapshotRef.current = snapshotFromMatch(shown, effectsFrom.current, online.events);
          effectsFrom.current = online.events.length;
          liveStateRef.current = shown;
          if (online.finished || now - lastUi >= UI_REFRESH_MS) {
            lastUi = now;
            setState({ ...shown, finished: online.finished, winnerId: online.latest?.winnerId, finishReason: online.latest?.finishReason });
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const send = useCallback((message: Parameters<OnlineClient["choose"]>[0]) => client.current?.choose(message), []);

  return {
    snapshotRef,
    liveStateRef,
    state,
    lobby,
    seat: lobby?.you,
    status,
    error,
    pingMs,
    ...controls,
    setReady: useCallback((ready: boolean) => send({ type: "ready", ready }), [send]),
    setWeapons: useCallback((weapons: Loadout) => send({ type: "weapons", weapons }), [send]),
    chooseAircraft: useCallback((airframe: AirframeId) => {
      if (isCombatAirframeId(airframe)) send({ type: "choose", airframe, livery: opening.current.liveries?.[airframe] });
    }, [send]),
  };
}
