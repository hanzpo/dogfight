import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, LinkSimple } from "@phosphor-icons/react";
import { AircraftPicker } from "../components/AircraftPicker";
import { AttractBackdrop } from "../components/AttractBackdrop";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { Dialog } from "../components/Dialog";
import { Silhouette } from "../components/Silhouette";
import { FlightSession } from "./GamePage";
import { useSharedFlight, type SharedRoom } from "../hooks/useSharedFlight";
import { useFlightDialog } from "../hooks/useFlightDialog";
import { loadSettings, PilotInput } from "../input/pilot-input";
import { loadCallsign } from "../callsign";
import { loadoutSummary } from "../loadoutSummary";
import { BASES, forAircraft, loadSetup, saveSetup, setupToSearch, startChoices, withBase, type Setup } from "../setup";
import { isRoomCode } from "../../net/lobby";
import { PUBLIC_ROOM } from "../../net/shared/protocol";
import { AIRFRAMES, type AirframeId } from "../../sim/airframes";

let creating: Promise<string> | undefined;

/** One request for a new room however often the page mounts. */
function createRoom(): Promise<string> {
  creating ??= fetch("/api/online/shared/rooms", { method: "POST" }).then(async (response) => {
    if (!response.ok) throw new Error(`The server said ${response.status}.`);
    return ((await response.json()) as { code: string }).code;
  }).finally(() => setTimeout(() => (creating = undefined), 1_000));
  return creating;
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  const navigate = useNavigate();
  return <main className="online-page">
    <section className="online-panel" aria-live="polite">
      <h1 className="online-title">{title}</h1>
      {children}
      <button type="button" onClick={() => navigate("/")}>Back to the menu</button>
    </section>
  </main>;
}

/** `/together/:code`: a shared free-flight room, its lobby and the flight. `new` makes a room, `public` is the open one. */
export function SharedFlightPage() {
  const { code: raw = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const code = raw === PUBLIC_ROOM || raw === "new" ? raw : raw.toUpperCase();
  useEffect(() => {
    if (code !== "new") return;
    let cancelled = false;
    createRoom()
      .then((made) => !cancelled && navigate(`/together/${made}`, { replace: true }))
      .catch((cause: unknown) => !cancelled && setError(cause instanceof Error ? cause.message : String(cause)));
    return () => {
      cancelled = true;
    };
  }, [code, navigate]);
  if (error) return <Notice title="Couldn't reach the server"><p className="online-note">{error}</p></Notice>;
  if (code === "new") return <Notice title="Making a room…" />;
  if (code !== PUBLIC_ROOM && !isRoomCode(code)) {
    return <Notice title="No such room"><p className="online-note">Room codes are five letters and numbers, like K7QMX.</p></Notice>;
  }
  return <SharedRoomView key={code} code={code} />;
}

function SharedRoomView({ code }: { code: string }) {
  const navigate = useNavigate();
  const [setup, setSetup] = useState<Setup>(() => forAircraft({ ...loadSetup(), mode: "together", scenario: undefined }));
  const [name] = useState(loadCallsign);
  const [flying, setFlying] = useState(false);
  const change = (next: Setup) => {
    const fixed = forAircraft({ ...next, mode: "together", scenario: undefined });
    setSetup(fixed);
    saveSetup(fixed);
  };
  const room = useSharedFlight(code, {
    name, airframe: setup.aircraft, livery: setup.liveries?.[setup.aircraft], base: setup.base, flying,
  });
  const search = useMemo(() => setupToSearch(setup), [setup]);
  const session = useMemo(() => ({
    flight: room.flight,
    leave: () => setFlying(false),
    change,
  }), [room.flight]);

  if (room.status === "closed" && !room.you) {
    return <Notice title="Couldn't join"><p className="online-note">{room.error ?? "The connection closed."}</p></Notice>;
  }
  if (room.status === "closed") {
    return <Notice title="Lost the connection">
      <button type="button" className="primary" onClick={() => location.reload()}>Try again</button>
    </Notice>;
  }
  if (flying) {
    return <>
      <FlightSession search={search} shared={session} />
      {room.status === "reconnecting" && <p className="online-lost" role="status">Reconnecting…</p>}
    </>;
  }
  return <>
    <AttractBackdrop blue={setup.aircraft} red="random" />
    <div className="home-shade" aria-hidden />
    <Lobby code={code} room={room} setup={setup} change={change} fly={() => setFlying(true)} leave={() => navigate("/")} />
  </>;
}

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [copied, (text) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1_500);
    });
  }];
}

function Lobby({ code, room, setup, change, fly, leave }: {
  code: string;
  room: SharedRoom;
  setup: Setup;
  change: (setup: Setup) => void;
  fly: () => void;
  leave: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [copied, copy] = useCopied();
  const pilot = useMemo(() => {
    const input = new PilotInput(loadSettings());
    input.scheme = setup.scheme;
    return input;
  }, [setup.scheme]);
  const ready = room.status === "open" && room.you !== undefined;
  useFlightDialog("preflight", pilot, () => ready && fly(), leave);
  const isHost = room.you !== undefined && room.host === room.you;
  const title = room.open ? "Public room" : "Free flight together";

  return <Dialog open onClose={leave} title={title} className="shared-lobby" dismissible={false}>
    {!room.open && <div className="shared-code">
      <span>Room <strong>{code}</strong></span>
      <button type="button" onClick={() => copy(`${location.origin}/together/${code}`)}>
        {copied ? <Check aria-hidden /> : <LinkSimple aria-hidden />}{copied ? "Copied" : "Copy link"}
      </button>
    </div>}

    <ul className="shared-players" aria-label="Pilots">
      {room.roster.map((player) => <li key={player.id} data-away={!player.connected}>
        <Silhouette id={player.airframe} className="shared-player-jet" />
        <span className="shared-player-name">
          {player.name}
          {player.id === room.you && <small>You</small>}
          {player.id === room.host && player.id !== room.you && <small>Host</small>}
        </span>
        <span className="shared-player-jet-name">{AIRFRAMES[player.airframe].name}</span>
        <span className="shared-player-state">{!player.connected ? "Away" : player.flying ? "Flying" : "In lobby"}</span>
      </li>)}
      {!room.roster.length && <li className="shared-players-wait">{room.status === "reconnecting" ? "Reconnecting…" : "Connecting…"}</li>}
    </ul>

    {isHost && !room.open ? <label className="shared-combat">
      <input type="checkbox" role="switch" checked={room.combat} onChange={(event) => room.setCombat(event.currentTarget.checked)} />
      <span>Combat</span>
      <small>{room.combat ? "Weapons hit other jets" : "Weapons only hit targets"}</small>
    </label> : <p className="shared-rules">{room.combat ? "Combat on: weapons hit other jets" : "Peaceful: weapons only hit targets"}</p>}

    <ChoiceGroup legend="Start" name="start" variant="segmented" choices={startChoices(setup.base)} value={setup.start}
      onChange={(start) => change({ ...setup, start })} />
    <label className="shared-field">
      <span>Base</span>
      <select value={setup.base} onChange={(event) => change(withBase(setup, event.currentTarget.value))}>
        {BASES.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </label>
    <div className="shared-field">
      <span>Jet</span>
      <strong>{AIRFRAMES[setup.aircraft].name} · {loadoutSummary(setup)}</strong>
      <button type="button" className="quiet" aria-expanded={picking} onClick={() => setPicking((open) => !open)}>
        {picking ? "Done" : "Change"}
      </button>
    </div>
    {picking && <AircraftPicker value={setup.aircraft} onChange={(aircraft: AirframeId) => change({ ...setup, aircraft })} />}

    <div className="dialog-actions">
      <button type="button" className="primary large" data-initial-focus disabled={!ready} onClick={fly}>Fly</button>
      <button type="button" className="quiet" onClick={leave}>Leave room</button>
      {room.pingMs !== undefined && room.status === "open" && <span className="online-ping">{room.pingMs} ms</span>}
    </div>
  </Dialog>;
}
