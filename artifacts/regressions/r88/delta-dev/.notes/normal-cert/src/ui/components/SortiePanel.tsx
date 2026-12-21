import type { RefObject } from "react";
import type { MatchState } from "../../sim/types";
import type { DogfightViewer } from "../../viewer";
import { GroundCue } from "./GroundCue";

export function SortiePanel({state, viewer}: {
  state: MatchState;
  viewer: RefObject<DogfightViewer | undefined>;
}) {
  const s = state.sortie!;
  const navigate = s.phase === "flight" && (!s.freeFlight || s.focus >= 0 || s.freeFlight.home);
  const hit = state.time - s.hitAt < .4;
  if (!navigate && !hit) return null;
  return <div className="sortie">
    {navigate && <GroundCue jet={state.aircraft[0]!} sortie={s} viewer={viewer} />}
    {hit && <div className="sortie-damage" />}
  </div>;
}
