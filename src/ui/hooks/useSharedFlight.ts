import { useCallback, useEffect, useRef, useState } from "react";
import { SharedFlight } from "../../net/shared/session";
import { REPLACED, ROOM_FULL } from "../../net/shared/room";
import type { Profile, RosterEntry } from "../../net/shared/protocol";
import { tabSession } from "../session";
import type { ConnectionStatus } from "./useOnlineMatch";

const MAX_RECONNECTS = 6;

export interface SharedRoom {
  flight: SharedFlight;
  status: ConnectionStatus;
  error?: string;
  you?: string;
  host?: string;
  combat: boolean;
  open: boolean;
  roster: RosterEntry[];
  pingMs?: number;
  setCombat: (on: boolean) => void;
}

function socketUrl(code: string, profile: Profile): string {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  const query = new URLSearchParams({
    name: profile.name, airframe: profile.airframe, base: profile.base, session: tabSession(),
    ...(profile.livery ? { livery: profile.livery } : {}),
  });
  return `${protocol}://${location.host}/api/online/shared/rooms/${encodeURIComponent(code)}/socket?${query}`;
}

/**
 * The connection to a shared free-flight room: the socket and its
 * reconnection, the heartbeat while the tab is in view, and the roster for
 * the page. The flight itself reads and writes `flight` directly.
 */
export function useSharedFlight(code: string, profile: Profile): SharedRoom {
  const flight = useRef<SharedFlight>(undefined);
  const socket = useRef<WebSocket>(undefined);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string>();
  const [, setVersion] = useState(0);
  const [pingMs, setPingMs] = useState<number>();
  const opening = useRef(profile);
  opening.current = profile;

  if (!flight.current) {
    flight.current = new SharedFlight((message) => {
      if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message));
    });
  }
  const shared = flight.current;

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let done = false;
    let version = -1;

    const connect = () => {
      const opened = new WebSocket(socketUrl(code, opening.current));
      socket.current = opened;
      setStatus(attempts ? "reconnecting" : "connecting");
      opened.addEventListener("open", () => {
        attempts = 0;
        setStatus("open");
      });
      opened.addEventListener("message", (event) => {
        if (typeof event.data !== "string" || event.data.length > 65_536) return;
        let message: unknown;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        shared.receive(message, performance.now());
        if (shared.error) setError(shared.error);
        if (shared.rosterVersion !== version) {
          version = shared.rosterVersion;
          setVersion(version);
        }
      });
      opened.addEventListener("close", (event) => {
        if (done || opened !== socket.current) return;
        if (event.code === ROOM_FULL || event.code === REPLACED || attempts >= MAX_RECONNECTS) {
          setStatus("closed");
          return;
        }
        attempts += 1;
        setStatus("reconnecting");
        const wait = () => {
          if (document.visibilityState === "visible") connect();
          else retry = setTimeout(wait, 1_000);
        };
        retry = setTimeout(wait, Math.min(8_000, 500 * 2 ** attempts));
      });
    };
    connect();
    const heartbeat = setInterval(() => {
      if (document.visibilityState === "visible") shared.heartbeat(performance.now());
      setPingMs(Math.round(shared.clock.rttMs));
    }, 1_000);
    return () => {
      done = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      const open = socket.current;
      if (open?.readyState === WebSocket.OPEN) open.send(JSON.stringify({ type: "leave" }));
      open?.close();
      socket.current = undefined;
    };
  }, [code, shared]);

  const { name, airframe, livery, base, flying } = profile;
  useEffect(() => {
    if (status !== "open") return;
    if (socket.current?.readyState !== WebSocket.OPEN) return;
    socket.current.send(JSON.stringify({ type: "profile", name, airframe, ...(livery ? { livery } : {}), base, flying }));
  }, [status, name, airframe, livery, base, flying]);

  return {
    flight: shared,
    status,
    error,
    you: shared.you,
    host: shared.host,
    combat: shared.combat,
    open: shared.open,
    roster: shared.roster,
    pingMs,
    setCombat: useCallback((on: boolean) => shared.setCombat(on), [shared]),
  };
}
