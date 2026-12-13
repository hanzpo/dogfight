import { useEffect, useState, type RefObject } from "react";
import { FlightPrompt } from "./FlightPrompt";
import { lossKind } from "../../sim/damage";
import type { AircraftState, MatchState } from "../../sim/types";
import type { DogfightViewer } from "../../viewer";
import type { ControlScheme, PilotInput } from "../input/pilot-input";

export function endView(state: MatchState | undefined, _seat: string, revealed: boolean) {
  if (!state?.finished) return "flying";
  return revealed ? "results" : "aftermath";
}

function lost(state: MatchState | undefined, seat: string) {
  const own = state?.finished ? state.aircraft.find(jet => jet.id === seat) : undefined;
  return !!own && !!lossKind(own);
}

// Only an explicit action reveals the result, in every mode and for every ending.
export function useFlightEnd(
  state: MatchState | undefined, seat: string, input: RefObject<PilotInput>,
  viewer: RefObject<DogfightViewer | undefined>,
) {
  const [revealed, setRevealed] = useState(false);
  const physical = lost(state,seat);
  const view = endView(state,seat,revealed);
  useEffect(() => {
    if (view === "flying") setRevealed(false);
    if (view !== "aftermath") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || (event.code !== "Escape" && event.key !== "Escape")) return;
      event.preventDefault();
      setRevealed(true);
    };
    window.addEventListener("keydown", onKey);
    const first = input.current.inspectionControls();
    let held = first.start;
    // Releasing controls held during the loss should never whip the
    // camera around or dismiss the view on the first frame.
    let ready = !(first.horizontal || first.vertical || first.zoom);
    let last = performance.now();
    let frame: number;
    const inspect = (now: number) => {
      const {horizontal,vertical,zoom,start} = input.current.inspectionControls();
      if (start && !held) {
        setRevealed(true);
        return;
      }
      held = start;
      const dt = Math.max(0,Math.min(.1,(now-last)*.001));
      last = now;
      if (!horizontal && !vertical && !zoom) ready = true;
      if (ready && physical && viewer.current) {
        if (horizontal || vertical) viewer.current.orbitBy(horizontal*dt*330,vertical*dt*330);
        if (zoom) viewer.current.zoomBy(Math.exp(zoom*dt*1.6));
      }
      frame = requestAnimationFrame(inspect);
    };
    frame = requestAnimationFrame(inspect);
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame);
    };
  }, [view, input, viewer, physical]);

  return {
    watching: view === "aftermath",
    inspection: physical ? (revealed ? "hold" as const : "watch" as const) : undefined,
    results: view === "results",
    reveal: () => setRevealed(true),
  };
}

export function EndFlight({scheme, onEnd, next}: { scheme: ControlScheme; onEnd: () => void; next?: () => void }) {
  const touch = scheme === "touch";
  return <div className="end-options">
    <FlightPrompt className="end-flight" touch={touch} action={onEnd}>
      {!touch && <kbd>{scheme === "gamepad" ? "Start" : "Esc"}</kbd>} {next ? "Debrief" : "End flight"}
    </FlightPrompt>
    {next && <FlightPrompt className="end-flight" touch={touch} enter action={next}>
      {!touch && <kbd>Enter</kbd>} Next round
    </FlightPrompt>}
  </div>;
}

export function damageMessage(jet: AircraftState | undefined) {
  if (!jet?.alive || !jet.damage.hitsTaken) return;
  const {subsystems: s, fire, fuelLeakKgS, radar, hudFailedAt} = jet.damage;
  const items: string[] = [];
  if (fire > .05) items.push("Engine fire");
  else if (!s.engine) items.push("Engine out");
  else if (s.engine < .85) items.push("Engine damaged");
  if (radar <= 0) items.push("Radar out");
  if (s.tail < .75) items.push(!s.tail ? "Tail lost" : "Tail damaged");
  for (const side of ["left-wing","right-wing"] as const) {
    const wing = side === "left-wing" ? "Left wing" : "Right wing";
    if (s[side] < .85) items.push(wing + (s[side] ? " damaged" : " lost"));
  }
  if (fuelLeakKgS > .01 && jet.engine.fuelKg > 0) items.push("Fuel leak");
  if (radar > 0 && radar < 1) items.push("Radar damaged");
  if (hudFailedAt !== undefined) items.push("HUD degraded");
  if (s["forward-fuselage"] < .85) items.push("Fuselage damaged");
  if (s.cockpit < .9) items.push("Canopy damaged");
  return items.slice(0, 2).join(" · ");
}

export function AirframeStatus({jet}: {jet?: AircraftState}) {
  const message = damageMessage(jet);
  if (!message) return null;
  return <div className="airframe-status" role="status">{message}</div>;
}
