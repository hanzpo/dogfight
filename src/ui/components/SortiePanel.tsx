import type { RefObject } from "react";
import type { MatchState } from "../../sim/types";
import type { DogfightViewer } from "../../viewer";
import { GroundCue } from "./GroundCue";
import { baseById } from "../../sim/world";

export function SortiePanel({state, viewer}: {
  state: MatchState;
  viewer: RefObject<DogfightViewer | undefined>;
}) {
  const s = state.sortie!;
  const navigate = s.phase === "flight" && (!s.freeFlight || s.focus >= 0 || s.freeFlight.home || !!s.scenario?.cue);
  const hit = state.time - s.hitAt < .4;
  const service = s.service && state.time - s.service.time < 5 ? s.service : undefined;
  if (!navigate && !hit && !service) return null;
  return <div className="sortie">
    {navigate && <GroundCue jet={state.aircraft[0]!} sortie={s} viewer={viewer} />}
    {hit && <div className="sortie-damage" />}
    {service && <p className="service-notice" role="status">Refuelled and rearmed at {baseById(service.base).name}</p>}
  </div>;
}
