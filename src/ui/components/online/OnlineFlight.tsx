import { carriesMissiles } from "../../../sim/loadout";
import { AirframeStatus, EndFlight, useFlightEnd } from "../FlightEnd";
import { Volume } from "../Volume";
import { TouchControls } from "../TouchControls";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlightTools } from "../FlightTools";
import { DisplayControls } from "../FlightMenu";
import { useFlightDialog } from "../../hooks/useFlightDialog";
import { ControlOptions } from "../ControlOptions";
import { StickIndicator } from "../StickIndicator";
import { Dialog } from "../Dialog";
import { FlightDisplay } from "../FlightDisplay";
import { PilotVision } from "../PilotVision";
import { TacticalOverlay } from "../TacticalOverlay";
import { ViewerCanvas } from "../ViewerCanvas";
import { useCockpitAudio } from "../../hooks/useCockpitAudio";
import type { OnlineMatch } from "../../hooks/useOnlineMatch";
import { outcomeOf } from "../../outcome";
import { useFlightView } from "../../hooks/useFlightView";
import { airframe } from "../../../sim/airframes";
import type { DogfightViewer } from "../../../viewer";

/**
 * The fight itself, and its result: the offline game's view, HUD and menus,
 * except that nothing pauses -- the other pilot is still flying.
 */
export function OnlineFlight({
  match,
  seat,
  onLeave,
}: {
  match: OnlineMatch;
  seat: string;
  onLeave: () => void;
}) {
  const viewer = useRef<DogfightViewer>(undefined);
  const [menuOpen, setMenuOpen] = useState(false);
  const finished = match.lobby?.phase === "finished";
  const end = useFlightEnd(finished ? match.state : undefined, seat, match.inputRef, viewer);
  const you = match.lobby?.players.find((player) => player.seat === seat);
  const other = match.lobby?.players.find((player) => player.seat !== seat);
  // Who it was, for the result, even after they have gone.
  const opponentName = useRef<string>(undefined);
  if (other) opponentName.current = other.name;

  const audio = useCockpitAudio(match.liveStateRef, seat, !finished, end.watching ? viewer : undefined);

  const openMenu = useCallback(() => setMenuOpen(true), []);
  const display = useFlightView({ viewerRef: viewer, inputRef: match.inputRef, enabled: !finished && !menuOpen, menu: !finished, onMenu: openMenu });
  const { view, setView, instruments } = display;
  const pointerFlying = match.scheme === "desktop";
  useEffect(() => viewer.current?.setMouseSteering(pointerFlying), [pointerFlying]);

  // The fight goes on while the menu is open: there is no pausing someone else's match.

  useEffect(() => {
    if (finished) setMenuOpen(false);
    if (finished || menuOpen) {
      match.inputRef.current.releaseControls();
    }
  }, [finished, menuOpen, match.inputRef]);

  const resume = useCallback(() => {
    setMenuOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
  }, []);

  const outcome = useMemo(
    () => (end.results && match.state ? outcomeOf(match.state, seat) : undefined),
    [end.results, match.state, seat],
  );
  const jets = match.state?.aircraft.map((aircraft) => airframe(aircraft.airframe).name) ?? [];
  useFlightDialog(outcome ? "results" : menuOpen ? "pause" : undefined, match.inputRef.current,
    outcome ? other ? () => match.setReady(!you?.ready) : onLeave : resume, outcome ? onLeave : resume);

  return (
    <div className="game">
      <ViewerCanvas
        aftermath={end.inspection}
        snapshotRef={match.snapshotRef}
        followId={seat}
        onReady={(instance) => {
          viewer.current = instance;
          instance.setView(view);
          instance.setMouseSteering(pointerFlying);
        }}
      />
      {end.watching && <EndFlight scheme={match.scheme} onEnd={end.reveal} />}
      {!finished && (
        <>
          {!menuOpen && instruments && <>
            <AirframeStatus jet={match.state?.aircraft.find(jet => jet.id === seat)} />
            <FlightDisplay pilot={match.inputRef.current} stateRef={match.liveStateRef} viewerRef={viewer} followId={seat} detailsOpen={false} />
            <PilotVision pilot={match.inputRef.current} stateRef={match.liveStateRef} followId={seat} />
            <TacticalOverlay pilot={match.inputRef.current} stateRef={match.liveStateRef} viewerRef={viewer} followId={seat} />
            {pointerFlying && <StickIndicator input={match.inputRef.current} />}
          </>}
          {match.scheme === "touch" && !menuOpen && (
            <TouchControls viewer={viewer} input={match.inputRef.current} extra={carriesMissiles(match.lobby?.weapons)} view={view} setView={setView} />
          )}

          {!menuOpen && <FlightTools open={openMenu} input={match.inputRef.current}/>}
          {(match.status === "closed" || match.status === "reconnecting") ? (
            <p className="online-lost" role="alert">
              {match.status === "reconnecting" ? "Connection dropped. Reconnecting…" : "Connection lost"}
            </p>
          ) : null}

        </>
      )}
      <Dialog open={menuOpen && !finished} onClose={resume} title="Online" description={"Match in progress" +
        (match.pingMs !== undefined ? " · " + match.pingMs + " ms" : "")} className="menu">
        <div className="menu-primary">
          <button className="primary large" onClick={resume} data-initial-focus>
            Resume
          </button>
          <button className="large" onClick={onLeave}>
            Leave match
          </button>
        </div>
        <div className="menu-utilities">
          <DisplayControls display={display} hudKey={pointerFlying ? match.inputSettings.bindings.hud : undefined}/>
          <Volume {...audio}/>
        </div>
        <details className="brief-keys">
          <summary>Controls</summary>
          <ControlOptions scheme={match.scheme} setScheme={match.setScheme}
            inputSettings={match.inputSettings} setInputSettings={match.setInputSettings} />
        </details>
      </Dialog>

      <Dialog
        open={outcome !== undefined}
        onClose={onLeave}
        title={outcome?.headline ?? ""}
        description={outcome?.reason}
        className={`results results-${outcome?.verdict ?? "draw"}`}
        dismissible={false}
      >
        <p className="results-matchup">
          {you?.name ?? "You"} vs {opponentName.current ?? "—"} · {jets.join(" vs ")}
        </p>
        <dl className="results-stats">
          {outcome?.stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
        <div className="dialog-actions">
          {other ? (
            <>
              <button className={`large ${you?.ready ? "" : "primary"}`} onClick={() => match.setReady(!you?.ready)} data-initial-focus>
                {you?.ready ? `Waiting for ${other.name}…` : other.ready ? `${other.name} wants a rematch` : "Rematch"}
              </button>
              <button className="quiet" onClick={onLeave}>
                Leave
              </button>
            </>
          ) : (
            <button className="primary large" onClick={onLeave} data-initial-focus>
              Back to the menu
            </button>
          )}
        </div>
      </Dialog>
    </div>
  );
}
